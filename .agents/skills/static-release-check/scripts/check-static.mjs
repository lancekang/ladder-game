import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../../../..");
const srcDir = path.join(repoRoot, "src");
const checkOut = process.argv.includes("--check-out");

const errors = [];
const warnings = [];

function walkFiles(dir, exts) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function rel(filePath) {
  return path.relative(repoRoot, filePath).replaceAll("\\", "/");
}

function stripCommentsAndStrings(code) {
  let out = "";
  let i = 0;
  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (ch === "/" && next === "/") {
      while (i < code.length && code[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < code.length && !(code[i] === "*" && code[i + 1] === "/")) {
        if (code[i] === "\n") out += "\n";
        i += 1;
      }
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += " ";
      i += 1;
      while (i < code.length) {
        if (code[i] === "\\") {
          i += 2;
          continue;
        }
        if (code[i] === "\n") out += "\n";
        if (code[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      out += " ";
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function stripCommentsOnly(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\/.*$/gm, "");
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

// 1. Forbidden server-only routes/files for static export
for (const forbidden of [
  "src/app/api",
  "src/middleware.ts",
  "src/proxy.ts",
  "middleware.ts",
  "proxy.ts",
]) {
  if (fs.existsSync(path.join(repoRoot, forbidden))) {
    errors.push(`Forbidden server-only path for static export exists: ${forbidden}`);
  }
}

// 2. Scan src/ files
const tsxFiles = walkFiles(srcDir, [".tsx"]);
const codeFiles = walkFiles(srcDir, [".ts", ".tsx"]);

for (const file of tsxFiles) {
  const raw = fs.readFileSync(file, "utf8");
  const uncommented = stripCommentsOnly(raw);
  const linkRegex = /<Link\b[^>]*>/g;
  let match;
  while ((match = linkRegex.exec(uncommented)) !== null) {
    const tag = match[0];
    // Ignore prose references like `<Link>` in design guide strings/objects
    const hasProps = /\s/.test(tag) || tag.endsWith("/>");
    if (!hasProps) continue;
    if (!/prefetch\s*=\s*\{\s*false\s*\}/.test(tag)) {
      const line = lineNumberAt(uncommented, match.index);
      errors.push(`${rel(file)}:${line}: <Link> is missing prefetch={false}`);
    }
  }
}

for (const file of codeFiles) {
  const raw = fs.readFileSync(file, "utf8");
  const stripped = stripCommentsAndStrings(raw);
  const dialogRegex = /\b(?:window\.)?(confirm|alert)\s*\(/g;
  let match;
  while ((match = dialogRegex.exec(stripped)) !== null) {
    const before = stripped.slice(Math.max(0, match.index - 20), match.index);
    if (/\bfunction\s*$/.test(before) || /\.\s*$/.test(before.replace(/window\.\s*$/, ""))) {
      continue;
    }
    const line = lineNumberAt(stripped, match.index);
    errors.push(`${rel(file)}:${line}: Avoid native ${match[0]}) — use askConfirm() / toast`);
  }

  const rawUncommented = stripCommentsOnly(raw);
  if (/from\s+["']next\/headers["']/.test(rawUncommented)) {
    errors.push(`${rel(file)}: Forbidden import from "next/headers" in static export`);
  }
  if (/["']use server["']/.test(rawUncommented)) {
    errors.push(`${rel(file)}: Forbidden "use server" directive in static export`);
  }
}

// 3. Root temporary files check
const tempPatterns = [/\.dat$/i, /\.tmp$/i, /\.bak$/i];
for (const entry of fs.readdirSync(repoRoot, { withFileTypes: true })) {
  if (!entry.isFile()) continue;
  if (tempPatterns.some((re) => re.test(entry.name))) {
    warnings.push(`Root temporary/suspicious file found: ${entry.name}`);
  }
}

// 4. Optional out/ route verification
if (checkOut) {
  const outDir = path.join(repoRoot, "out");
  if (!fs.existsSync(outDir)) {
    errors.push("out/ directory does not exist — run NEXT_PUBLIC_BASE_PATH=/ladder-game npm run build first");
  } else {
    const contentPath = path.join(srcDir, "lib", "content.ts");
    const contentRaw = fs.readFileSync(contentPath, "utf8");
    const hrefs = new Set(["/", "/cup", "/design"]);
    for (const m of contentRaw.matchAll(/href:\s*["']([^"']+)["']/g)) {
      hrefs.add(m[1]);
    }
    for (const href of [...hrefs].sort()) {
      const normalized = href.replace(/^\/+|\/+$/g, "");
      const indexFile = normalized
        ? path.join(outDir, normalized, "index.html")
        : path.join(outDir, "index.html");
      if (!fs.existsSync(indexFile)) {
        errors.push(`Missing static export output for route ${href}: expected ${rel(indexFile)}`);
      }
    }
  }
}

// 5. Report
console.log(
  `[static-release-check] Scanned ${codeFiles.length} source files (${tsxFiles.length} .tsx)${checkOut ? " + out/" : ""}.`,
);
for (const w of warnings) console.warn(`  WARN: ${w}`);
for (const e of errors) console.error(`  ERROR: ${e}`);
console.log(`[static-release-check] Result: ${errors.length} error(s), ${warnings.length} warning(s).`);

if (errors.length > 0) process.exit(1);
