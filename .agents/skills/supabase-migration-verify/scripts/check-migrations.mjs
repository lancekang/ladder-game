import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../../../..");
const migrationsDir = path.join(repoRoot, "supabase", "migrations");
const readmePath = path.join(repoRoot, "README.md");

const errors = [];
const warnings = [];

function stripSqlComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/--.*$/gm, "");
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

if (!fs.existsSync(migrationsDir)) {
  console.error("[supabase-migration-verify] ERROR: supabase/migrations/ directory not found.");
  process.exit(1);
}

const files = fs
  .readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql"))
  .sort();

const readmeText = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, "utf8") : "";
const allCleanSqlParts = [];
const tableDecls = [];
const filenamePattern = /^\d{14}_[a-z0-9_]+\.sql$/;

for (const name of files) {
  if (!filenamePattern.test(name)) {
    warnings.push(`${name}: filename does not match YYYYMMDDHHMMSS_name.sql`);
  }

  const raw = fs.readFileSync(path.join(migrationsDir, name), "utf8");
  const clean = stripSqlComments(raw);
  allCleanSqlParts.push({ name, clean });

  // Track tables created
  const tableRegex = /\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?([a-z0-9_."]+)/gi;
  let tm;
  while ((tm = tableRegex.exec(clean)) !== null) {
    tableDecls.push({ file: name, table: tm[1].replaceAll('"', "").toLowerCase(), line: lineNumberAt(clean, tm.index) });
  }

  // Check SECURITY DEFINER functions declare set search_path
  const fnRegex = /\bcreate\s+(?:or\s+replace\s+)?function\s+([a-z0-9_."]+)\s*\(/gi;
  let fm;
  while ((fm = fnRegex.exec(clean)) !== null) {
    const fnName = fm[1].replaceAll('"', "");
    const start = fm.index;
    const line = lineNumberAt(clean, start);
    // Find end of function statement via $$ ... $$ or $tag$ ... $tag$
    const rest = clean.slice(start);
    const bodyMatch = /\$([a-z0-9_]*)\$/i.exec(rest);
    if (!bodyMatch) continue;
    const tag = bodyMatch[0];
    const bodyStart = start + bodyMatch.index + tag.length;
    const bodyClose = clean.indexOf(tag, bodyStart);
    if (bodyClose === -1) continue;
    const header = clean.slice(start, bodyStart);
    const afterBodyEnd = clean.indexOf(";", bodyClose + tag.length);
    const footer = afterBodyEnd === -1 ? "" : clean.slice(bodyClose + tag.length, afterBodyEnd);
    const fullDef = `${header}\n${footer}`;

    if (/\bsecurity\s+definer\b/i.test(fullDef) && !/\bset\s+search_path\b/i.test(fullDef)) {
      errors.push(`${name}:${line}: SECURITY DEFINER function ${fnName} is missing "set search_path"`);
    }
  }

  // Check policies for obvious public exposure
  const policyRegex = /\bcreate\s+policy\b[\s\S]*?;/gi;
  let pm;
  while ((pm = policyRegex.exec(clean)) !== null) {
    const stmt = pm[0];
    const line = lineNumberAt(clean, pm.index);
    const compact = stmt.replace(/\s+/g, " ").trim();
    if (/\bto\s+anon\b/i.test(stmt) && !/\bto\s+authenticated\b/i.test(stmt)) {
      warnings.push(`${name}:${line}: policy targets anon role — verify intentional public access (${compact.slice(0, 72)}...)`);
    }
    if (/\busing\s*\(\s*true\s*\)/i.test(stmt) || /\bwith\s+check\s*\(\s*true\s*\)/i.test(stmt)) {
      warnings.push(`${name}:${line}: policy uses literal (true) predicate (${compact.slice(0, 72)}...)`);
    }
  }

  if (readmeText && !readmeText.includes(name)) {
    warnings.push(`${name}: not listed in README.md migration setup section`);
  }
}

const combinedSql = allCleanSqlParts.map((p) => p.clean).join("\n");

// Verify every created table has RLS enabled somewhere in the migration chain
for (const { file, table, line } of tableDecls) {
  const shortName = table.includes(".") ? table.split(".").pop() : table;
  const escapedFull = table.replaceAll(".", "\\.");
  const escapedShort = shortName.replaceAll(".", "\\.");
  const rlsPattern = new RegExp(
    `\\balter\\s+table\\s+(?:only\\s+)?(?:if\\s+exists\\s+)?(?:${escapedFull}|${escapedShort})\\s+enable\\s+row\\s+level\\s+security\\b`,
    "i",
  );
  if (!rlsPattern.test(combinedSql)) {
    errors.push(`${file}:${line}: table ${table} has no "enable row level security" statement`);
  }
}

// Check if any migration calls private.* helpers in RLS and confirm grant execute exists
const usesPrivateHelpers = /private\.(is_authenticated_dfluid|is_master|can_manage_squad)\s*\(/i.test(combinedSql);
if (usesPrivateHelpers) {
  if (!/\bgrant\s+usage\s+on\s+schema\s+private\s+to\s+authenticated\b/i.test(combinedSql)) {
    errors.push("Missing: grant usage on schema private to authenticated;");
  }
  for (const helper of ["is_authenticated_dfluid", "is_master", "can_manage_squad"]) {
    const grantPattern = new RegExp(`\\bgrant\\s+execute\\s+on\\s+function\\s+private\\.${helper}\\b`, "i");
    if (!grantPattern.test(combinedSql)) {
      errors.push(`Missing: grant execute on function private.${helper} to authenticated;`);
    }
  }
}

console.log(
  `[supabase-migration-verify] Checked ${files.length} migration file(s), ${tableDecls.length} table(s).`,
);
for (const w of warnings) console.warn(`  WARN: ${w}`);
for (const e of errors) console.error(`  ERROR: ${e}`);
console.log(`[supabase-migration-verify] Result: ${errors.length} error(s), ${warnings.length} warning(s).`);

if (errors.length > 0) process.exit(1);
