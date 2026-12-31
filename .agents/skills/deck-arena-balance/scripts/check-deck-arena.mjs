import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "../../../..");
const migrationsDir = path.join(repoRoot, "supabase", "migrations");
const srcDir = path.join(repoRoot, "src");
const cardBattlePath = path.join(srcDir, "lib", "card-battle.ts");
const deckArenaPath = path.join(srcDir, "lib", "deck-arena.ts");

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

function splitSqlTuples(valuesBlock) {
  const rows = [];
  let i = 0;
  while (i < valuesBlock.length) {
    if (valuesBlock[i] !== "(") {
      i += 1;
      continue;
    }
    i += 1;
    const fields = [];
    let current = "";
    let inString = false;
    let parenDepth = 0;
    let bracketDepth = 0;
    while (i < valuesBlock.length) {
      const ch = valuesBlock[i];
      if (inString) {
        if (ch === "'" && valuesBlock[i + 1] === "'") {
          current += "'";
          i += 2;
          continue;
        }
        if (ch === "'") {
          inString = false;
          current += ch;
          i += 1;
          continue;
        }
        current += ch;
        i += 1;
        continue;
      }
      if (ch === "'") {
        inString = true;
        current += ch;
        i += 1;
        continue;
      }
      if (ch === "[") {
        bracketDepth += 1;
        current += ch;
        i += 1;
        continue;
      }
      if (ch === "]") {
        if (bracketDepth > 0) bracketDepth -= 1;
        current += ch;
        i += 1;
        continue;
      }
      if (ch === "(") {
        parenDepth += 1;
        current += ch;
        i += 1;
        continue;
      }
      if (ch === ")") {
        if (parenDepth === 0 && bracketDepth === 0) {
          fields.push(current.trim());
          i += 1;
          break;
        }
        parenDepth -= 1;
        current += ch;
        i += 1;
        continue;
      }
      if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
        fields.push(current.trim());
        current = "";
        i += 1;
        continue;
      }
      current += ch;
      i += 1;
    }
    rows.push(fields);
  }
  return rows;
}

function unquoteSql(field) {
  if (!field) return "";
  const trimmed = field.trim();
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replaceAll("''", "'");
  }
  return trimmed;
}

// 1. Load all deck arena migrations (sorted so later migrations win)
const deckSqlFiles = fs
  .readdirSync(migrationsDir)
  .filter((name) => name.endsWith(".sql") && (/^20261231.*\.sql$/i.test(name) || /(allstar|deck|375|1050|missions_attendance)/i.test(name)))
  .sort();

const seriesMap = new Map();
const seriesSynergyKeyMap = new Map();
const cardsMap = new Map();
const sqlPublicFunctions = new Set();

for (const name of deckSqlFiles) {
  const sql = fs.readFileSync(path.join(migrationsDir, name), "utf8");

  for (const m of sql.matchAll(/\bcreate\s+(?:or\s+replace\s+)?function\s+public\.([a-z0-9_]+)\s*\(/gi)) {
    sqlPublicFunctions.add(m[1]);
  }

  for (const m of sql.matchAll(/insert\s+into\s+public\.deck_series\s*\(([^)]*)\)\s*values([\s\S]*?)on\s+conflict/gi)) {
    const cols = m[1].split(",").map((c) => c.trim().toLowerCase());
    const idIdx = cols.indexOf("id");
    const nameIdx = cols.indexOf("name");
    const synIdx = cols.indexOf("synergy_key");
    for (const row of splitSqlTuples(m[2])) {
      if (idIdx >= 0 && nameIdx >= 0 && row.length > Math.max(idIdx, nameIdx)) {
        const id = unquoteSql(row[idIdx]);
        const title = unquoteSql(row[nameIdx]);
        if (id && title) {
          seriesMap.set(id, title);
          if (synIdx >= 0 && row[synIdx]) {
            const sk = unquoteSql(row[synIdx]);
            if (sk) seriesSynergyKeyMap.set(id, sk);
          }
        }
      }
    }
  }

  for (const m of sql.matchAll(/update\s+public\.deck_series\s+set\s+synergy_key\s*=\s*'([a-z0-9_]+)'\s+where\s+id\s*=\s*'([a-z0-9_]+)'/gi)) {
    seriesSynergyKeyMap.set(m[2], m[1]);
  }

  for (const m of sql.matchAll(/insert\s+into\s+public\.deck_cards\s*\(([^)]*)\)\s*values([\s\S]*?)on\s+conflict/gi)) {
    const cols = m[1].split(",").map((c) => c.trim().toLowerCase());
    const idx = (col) => cols.indexOf(col);
    const idIdx = idx("id");
    const seriesIdx = idx("series_id");
    const rarityIdx = idx("rarity");
    const costIdx = idx("cost");
    const skillKeyIdx = idx("skill_key");
    if (idIdx < 0 || seriesIdx < 0 || rarityIdx < 0 || costIdx < 0 || skillKeyIdx < 0) continue;
    for (const row of splitSqlTuples(m[2])) {
      if (row.length >= cols.length) {
        const id = unquoteSql(row[idIdx]);
        const seriesId = unquoteSql(row[seriesIdx]);
        const rarity = unquoteSql(row[rarityIdx]);
        const cost = Number(row[costIdx]);
        const skillKey = unquoteSql(row[skillKeyIdx]);
        if (id) cardsMap.set(id, { seriesId, rarity, cost, skillKey });
      }
    }
  }
}

const deckDir = path.join(srcDir, "lib", "deck");
const deckModuleFiles = fs.existsSync(deckDir) ? walkFiles(deckDir, [".ts"]) : [];
const cardBattleRaw = [cardBattlePath, ...deckModuleFiles]
  .filter((f) => fs.existsSync(f))
  .map((f) => fs.readFileSync(f, "utf8"))
  .join("\n");
const deckArenaRaw = fs.readFileSync(deckArenaPath, "utf8");

// 2. Verify series effective synergy_key coverage in card-battle.ts / src/lib/deck/*.ts
for (const [seriesId] of seriesMap) {
  const effectiveKey = seriesSynergyKeyMap.get(seriesId) || seriesId;
  if (!cardBattleRaw.includes(`"${effectiveKey}"`) && !cardBattleRaw.includes(`'${effectiveKey}'`)) {
    errors.push(`series_id "${seriesId}" (synergy_key "${effectiveKey}") from SQL is not referenced in card-battle engine`);
  }
}

// 3. Verify skill_key handling coverage in card-battle.ts
const skillKeys = new Set([...cardsMap.values()].map((c) => c.skillKey).filter(Boolean));
for (const skillKey of [...skillKeys].sort()) {
  if (!cardBattleRaw.includes(`"${skillKey}"`) && !cardBattleRaw.includes(`'${skillKey}'`)) {
    warnings.push(`skill_key "${skillKey}" from SQL is not referenced directly in src/lib/card-battle.ts`);
  }
}

// 4. Verify rarity & cost ranges vs TypeScript definitions
const sqlRarities = new Set([...cardsMap.values()].map((c) => c.rarity));
const tsRarityMatch = /export\s+type\s+CardRarity\s*=\s*([^;]+);/.exec(cardBattleRaw);
const tsRarities = new Set(
  tsRarityMatch ? [...tsRarityMatch[1].matchAll(/["']([A-Z]+)["']/g)].map((m) => m[1]) : [],
);
for (const rarity of sqlRarities) {
  if (!tsRarities.has(rarity)) {
    errors.push(`SQL card rarity "${rarity}" is missing from CardRarity in src/lib/card-battle.ts`);
  }
}
const maxSqlCost = Math.max(0, ...[...cardsMap.values()].map((c) => (Number.isFinite(c.cost) ? c.cost : 0)));
const maxDeckCostMatch = /export\s+const\s+MAX_DECK_COST\s*=\s*(\d+)/.exec(cardBattleRaw);
if (maxDeckCostMatch && maxSqlCost > Number(maxDeckCostMatch[1])) {
  errors.push(`SQL card cost ${maxSqlCost} exceeds MAX_DECK_COST (${maxDeckCostMatch[1]})`);
}

// 5. Verify deck-arena.ts .rpc(...) calls exist in SQL migrations
const rpcCalls = new Set([...deckArenaRaw.matchAll(/\.rpc\(\s*["']([a-z0-9_]+)["']/g)].map((m) => m[1]));
for (const rpc of [...rpcCalls].sort()) {
  if (!sqlPublicFunctions.has(rpc)) {
    errors.push(`src/lib/deck-arena.ts calls .rpc("${rpc}") but no public.${rpc} definition was found in deck migrations`);
  }
}

// 6. Copyright boundary check: deck_series.name must not be hardcoded in src/
const srcFiles = walkFiles(srcDir, [".ts", ".tsx"]);
const seriesNames = [...new Set([...seriesMap.values()].filter((n) => n.length >= 2))];
for (const file of srcFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const name of seriesNames) {
    if (content.includes(name)) {
      errors.push(`${rel(file)}: contains hardcoded series name "${name}" (copyright bundle boundary violation)`);
    }
  }
}

console.log(
  `[deck-arena-balance] Parsed ${deckSqlFiles.length} SQL file(s): ${seriesMap.size} series, ${cardsMap.size} cards, ${skillKeys.size} skill keys, ${rpcCalls.size} RPC(s).`,
);
for (const w of warnings) console.warn(`  WARN: ${w}`);
for (const e of errors) console.error(`  ERROR: ${e}`);
console.log(`[deck-arena-balance] Result: ${errors.length} error(s), ${warnings.length} warning(s).`);

if (errors.length > 0) process.exit(1);
