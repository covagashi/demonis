/**
 * check-itemstats [--sql <ruta>] [--lang <carpeta es>]  (sprint 25, T3)
 *
 * Compara `lang.itemstats.ISTA` (lang `es`) con `item_template.statsTemplate` del volcado SQL de
 * Demonis (`Demonis/00-kit/db-1.43.7/demonis_game.sql`). Informa de: modelos con referencia en
 * el volcado y sin `ISTA`, modelos con `ISTA` y sin referencia en el volcado, diferencias de
 * contenido (ambos lados con la misma clave) y el recuento por tipo (`I.u[id].t`). Sale con
 * código 1 si hay diferencias de contenido. Solo lectura. Se ejecuta con tsx:
 * `pnpm exec tsx tools/bot/scripts/check-itemstats.ts`.
 *
 * Rutas por defecto: `assets-out/lang/es` desde `client/` (en un worktree sin él, pásalo con
 * `--lang`) y el volcado en `../Demonis/...`.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CLIENT = resolve(HERE, "../../..");

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

const SQL = resolve(
  arg("--sql") ??
    resolve(CLIENT, "../Demonis/00-kit/db-1.43.7/demonis_game.sql"),
);
const LANG_DIR = resolve(
  arg("--lang") ?? resolve(CLIENT, "assets-out/lang/es"),
);

interface SqlRow {
  id: number;
  type: number;
  level: number;
  stats: string;
  panoplie: number;
  conditions: string;
}

/** Trocea una tupla `(a,'b',...)` respetando comillas y `\'`. */
function splitTuple(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  let wasQuoted = false;
  for (let i = line.indexOf("(") + 1; i < line.length; i++) {
    const c = line[i] as string;
    if (quoted) {
      if (c === "\\") cur += line[++i] ?? "";
      else if (c === "'") quoted = false;
      else cur += c;
    } else if (c === "'") {
      quoted = true;
      wasQuoted = true;
    } else if (c === "," || c === ")") {
      out.push(wasQuoted ? cur : cur.trim());
      cur = "";
      wasQuoted = false;
      if (c === ")") break;
    } else cur += c;
  }
  return out;
}

export function readItemTemplates(sqlPath: string): Map<number, SqlRow> {
  const text = readFileSync(sqlPath, "latin1");
  const rows = new Map<number, SqlRow>();
  let inBlock = false;
  let seen = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("INSERT INTO `item_template` VALUES")) {
      inBlock = true;
      seen = true;
      continue;
    }
    if (!inBlock) continue;
    if (!line.startsWith("(")) {
      // Continuación de una cadena con salto de línea, o fin del bloque.
      if (line.startsWith("INSERT") || line.startsWith("UNLOCK"))
        inBlock = false;
      continue;
    }
    const f = splitTuple(line);
    const id = Number(f[0]);
    rows.set(id, {
      id,
      type: Number(f[1]),
      level: Number(f[3]),
      stats: f[4] ?? "",
      panoplie: Number(f[6]),
      conditions: f[8] ?? "",
    });
    if (line.endsWith(";")) inBlock = false;
  }
  if (!seen) throw new Error("no hay INSERT de item_template");
  return rows;
}

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(resolve(LANG_DIR, name), "utf8")) as T;
}

if (!existsSync(SQL)) throw new Error(`no existe el volcado ${SQL}`);
if (!existsSync(LANG_DIR)) throw new Error(`no existe el lang ${LANG_DIR}`);

const rows = readItemTemplates(SQL);
const ista = readJson<{ ISTA: Record<string, string> }>("itemstats.json").ISTA;
const items = readJson<{
  I: { u: Record<string, { t: number; l: number; s?: number; c?: string }> };
}>("items.json").I.u;

const hexOf = (x: string | undefined): number => Number.parseInt(x || "0", 16);

/** (id, min, max) de cada efecto, sin p3 ni dados y sin orden: lo que ve el filtro. */
function canon(stats: string): string {
  return stats
    .split(",")
    .filter((c) => c !== "")
    .map((c) => {
      const p = c.split("#");
      return `${hexOf(p[0])}:${hexOf(p[1])}:${hexOf(p[2])}`;
    })
    .sort()
    .join(",");
}

/** Máximo natural por efecto (regla de ItemRarity.java:58-63): el mayor de `max>0 ? max : min`. */
function natural(stats: string): string {
  const m = new Map<number, number>();
  for (const c of stats.split(",").filter((x) => x !== "")) {
    const p = c.split("#");
    const id = hexOf(p[0]);
    const v = hexOf(p[2]) > 0 ? hexOf(p[2]) : hexOf(p[1]);
    m.set(id, Math.max(m.get(id) ?? 0, v));
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]).join(";");
}

const idSet = (stats: string): Set<number> =>
  new Set(
    stats
      .split(",")
      .filter((c) => c !== "")
      .map((c) => hexOf(c.split("#")[0])),
  );
const kinds = { langAdds: 0, sqlAdds: 0, sameIds: 0, mixed: 0, sqlEmpty: 0 };
function classify(sql: string, lang: string): void {
  if (sql === "") {
    kinds.sqlEmpty++;
    return;
  }
  const a = idSet(sql);
  const b = idSet(lang);
  const sqlOnly = [...a].some((x) => !b.has(x));
  const langOnly = [...b].some((x) => !a.has(x));
  if (!sqlOnly && langOnly) kinds.langAdds++;
  else if (sqlOnly && !langOnly) kinds.sqlAdds++;
  else if (!sqlOnly && !langOnly) kinds.sameIds++;
  else kinds.mixed++;
}

const missing: SqlRow[] = [];
const different: { id: number; sql: string; lang: string }[] = [];
let equal = 0;
let equivalent = 0;
let sameNatural = 0;
for (const row of rows.values()) {
  const lang = ista[String(row.id)];
  if (lang === undefined) {
    if (row.stats !== "") missing.push(row);
    continue;
  }
  if (lang === row.stats) equal++;
  else if (canon(lang) === canon(row.stats)) equivalent++;
  else {
    different.push({ id: row.id, sql: row.stats, lang });
    classify(row.stats, lang);
    if (natural(lang) === natural(row.stats)) sameNatural++;
  }
}
const onlyLang = Object.keys(ista).filter((k) => !rows.has(Number(k)));

// Contraste del resto de campos que usa `buildModelIndex` (I.u frente a la tabla).
let levelDiff = 0;
let typeDiff = 0;
let setDiff = 0;
let condDiff = 0;
let compared = 0;
for (const row of rows.values()) {
  const it = items[String(row.id)];
  if (!it) continue;
  compared++;
  if (it.l !== row.level) levelDiff++;
  if (it.t !== row.type) typeDiff++;
  if ((it.s ?? -1) !== row.panoplie) setDiff++;
  if ((it.c ?? "") !== row.conditions) condDiff++;
}

const byType = new Map<number, { sql: number; withIsta: number }>();
for (const row of rows.values()) {
  if (row.stats === "") continue;
  const t = byType.get(row.type) ?? { sql: 0, withIsta: 0 };
  t.sql++;
  if (ista[String(row.id)] !== undefined) t.withIsta++;
  byType.set(row.type, t);
}

const withStats = [...rows.values()].filter((r) => r.stats !== "").length;
const lines: string[] = [];
lines.push(`item_template: ${rows.size} filas, ${withStats} con statsTemplate`);
lines.push(`ISTA (lang es): ${Object.keys(ista).length} modelos`);
lines.push(`iguales (cadena idéntica): ${equal}`);
lines.push(
  `equivalentes (mismos id, mínimo y máximo; cambian p3, dados u orden): ${equivalent}`,
);
lines.push(`con referencia en el volcado y sin ISTA: ${missing.length}`);
lines.push(
  `diferencias de contenido (id, mínimo o máximo): ${different.length}, de ellas con el mismo máximo natural por efecto: ${sameNatural}`,
);
lines.push(
  `  reparto de las diferencias: ISTA añade efectos ${kinds.langAdds}, el volcado añade efectos ${kinds.sqlAdds}, mismos efectos con otro rango ${kinds.sameIds}, mezcla ${kinds.mixed}, volcado vacío ${kinds.sqlEmpty}`,
);
lines.push(`ISTA sin fila en el volcado: ${onlyLang.length}`);
lines.push(
  `I.u frente a la tabla (${compared} modelos comunes): nivel ${levelDiff}, tipo ${typeDiff}, panoplia ${setDiff}, condiciones ${condDiff} diferencias`,
);
lines.push("por tipo (tipo: con referencia en el volcado, con ISTA):");
for (const [t, v] of [...byType.entries()].sort((a, b) => a[0] - b[0])) {
  lines.push(`  ${t}: ${v.sql}, ${v.withIsta}`);
}
if (missing.length > 0) {
  lines.push("faltan (primeros 20):");
  for (const r of missing.slice(0, 20))
    lines.push(`  ${r.id} tipo ${r.type}: ${r.stats}`);
}
if (different.length > 0) {
  lines.push("diferencias (primeras 20):");
  for (const d of different.slice(0, 20))
    lines.push(`  ${d.id}: sql=${d.sql} lang=${d.lang}`);
}
console.log(lines.join("\n"));
process.exit(different.length > 0 ? 1 : 0);
