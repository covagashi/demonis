/**
 * gen-fm-runes [--sql <ruta>] [--out <ruta>]  (sprint 26, T3)
 *
 * Genera `packages/game-core/src/fm/runeTable.ts` desde el volcado SQL de Demonis: las filas de la
 * tabla `runes` (`id`, `name`, `bonus`, `weight`) y, de `item_template`, el nombre y el
 * `statsTemplate` de cada id. El efecto de una runa es el primer campo hexadecimal de su
 * `statsTemplate` (`job/maging/Rune.java:49-55`). El escalón (`tier`) es el índice por `bonus`
 * creciente dentro de un mismo efecto (0 Runa, 1 Pa, 2 Ra).
 *
 * Lee el volcado por líneas (no lo carga entero) y solo interpreta esas dos tablas. Salida
 * determinista: runas ordenadas por id y sin fechas. Se ejecuta con tsx:
 * `pnpm exec tsx tools/bot/scripts/gen-fm-runes.ts --sql <volcado>`.
 *
 * Rutas por defecto: el volcado en `../Demonis/00-kit/db-1.43.7/demonis_game.sql` desde `client/`
 * y la salida en `packages/game-core/src/fm/runeTable.ts`.
 */
import { createReadStream, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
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
const OUT = resolve(
  arg("--out") ?? resolve(CLIENT, "packages/game-core/src/fm/runeTable.ts"),
);

/** Tipo de objeto de las runas en `item_template` (VERIFICADO en el volcado). */
const RUNE_ITEM_TYPE = 78;
const EXPECTED_RUNES = 53;

interface RuneRow {
  id: number;
  name: string;
  bonus: number;
  weight: number;
}

interface TemplateRow {
  type: number;
  name: string;
  stats: string;
}

const unescapeSql = (s: string): string => s.replace(/\\(.)/g, "$1");

const TEMPLATE_RE =
  /^\((\d+),(-?\d+),'((?:[^'\\]|\\.)*)',-?\d+,'((?:[^'\\]|\\.)*)'/;
const RUNE_RE = /^\((\d+),'((?:[^'\\]|\\.)*)','(\d+)',(\d+(?:\.\d+)?)\)/;

async function readDump(): Promise<{
  runes: RuneRow[];
  templates: Map<number, TemplateRow>;
}> {
  const runes: RuneRow[] = [];
  const templates = new Map<number, TemplateRow>();
  let block: "none" | "runes" | "item_template" = "none";
  const lines = createInterface({
    input: createReadStream(SQL, { encoding: "utf8" }),
    crlfDelay: Number.POSITIVE_INFINITY,
  });
  for await (const line of lines) {
    if (line.startsWith("INSERT INTO `runes` VALUES")) {
      block = "runes";
      continue;
    }
    if (line.startsWith("INSERT INTO `item_template` VALUES")) {
      block = "item_template";
      continue;
    }
    if (block === "none") continue;
    if (!line.startsWith("(")) {
      // Fin del bloque (`INSERT` de otra tabla, `UNLOCK`, comentario) o continuación de cadena.
      if (/^(INSERT|UNLOCK|\/\*|--)/.test(line)) block = "none";
      continue;
    }
    if (block === "runes") {
      const m = RUNE_RE.exec(line);
      if (!m) throw new Error(`fila de runes no reconocida: ${line}`);
      runes.push({
        id: Number(m[1]),
        name: unescapeSql(m[2] as string),
        bonus: Number(m[3]),
        weight: Number(m[4]),
      });
    } else {
      const m = TEMPLATE_RE.exec(line);
      if (!m) continue;
      templates.set(Number(m[1]), {
        type: Number(m[2]),
        name: unescapeSql(m[3] as string),
        stats: unescapeSql(m[4] as string),
      });
    }
  }
  return { runes, templates };
}

interface OutRune {
  template: number;
  name: string;
  effect: number;
  bonus: number;
  weight: number;
  tier: number;
}

function build(
  runes: RuneRow[],
  templates: Map<number, TemplateRow>,
): OutRune[] {
  const rows = runes
    .map((r) => {
      const t = templates.get(r.id);
      if (!t) throw new Error(`runa ${r.id} sin item_template`);
      if (t.type !== RUNE_ITEM_TYPE) {
        throw new Error(`runa ${r.id}: tipo ${t.type}, se esperaba 78`);
      }
      const effect = Number.parseInt(t.stats.split("#")[0] ?? "", 16);
      if (!Number.isInteger(effect)) {
        throw new Error(`runa ${r.id}: statsTemplate sin efecto (${t.stats})`);
      }
      return {
        template: r.id,
        name: t.name,
        effect,
        bonus: r.bonus,
        weight: r.weight,
        tier: -1,
      };
    })
    .sort((a, b) => a.template - b.template);
  const byEffect = new Map<number, OutRune[]>();
  for (const r of rows) {
    const list = byEffect.get(r.effect) ?? [];
    list.push(r);
    byEffect.set(r.effect, list);
  }
  for (const [effect, list] of byEffect) {
    list.sort((a, b) => a.bonus - b.bonus || a.template - b.template);
    if (list.length > 3) throw new Error(`efecto ${effect}: más de 3 runas`);
    list.forEach((r, i) => {
      r.tier = i;
    });
  }
  return rows;
}

function render(rows: OutRune[]): string {
  const body = rows
    .map(
      (r) => `  {
    template: ${r.template},
    name: ${JSON.stringify(r.name)},
    effect: ${r.effect},
    bonus: ${r.bonus},
    weight: ${r.weight},
    tier: ${r.tier},
  },`,
    )
    .join("\n");
  return `// GENERADO por tools/bot/scripts/gen-fm-runes.ts desde el volcado SQL de Demonis
// (tablas \`runes\` e \`item_template\`). No editar a mano: vuelve a ejecutar el generador.

/** Tabla estática de runas de forjamagia (sprint 26). */

export type FmRuneTier = 0 | 1 | 2;

export interface FmRune {
  template: number;
  name: string;
  /** Primer efecto del \`statsTemplate\` de la runa, en decimal. */
  effect: number;
  bonus: number;
  weight: number;
  /** Índice por \`bonus\` creciente dentro del efecto: 0 Runa, 1 Pa, 2 Ra. */
  tier: FmRuneTier;
}

/** Plantilla de la Runa de Signature (tipo 50); no es una runa de la tabla. */
export const FM_SIGNATURE_TEMPLATE = 7508;

export const FM_RUNES: readonly FmRune[] = [
${body}
];

const BY_TEMPLATE = new Map<number, FmRune>(
  FM_RUNES.map((r) => [r.template, r]),
);

/** Escalón de una runa (0 Runa, 1 Pa, 2 Ra), o \`null\` si no es una runa de la tabla. */
export function runeTier(template: number): FmRuneTier | null {
  return BY_TEMPLATE.get(template)?.tier ?? null;
}

/** Runas que modifican un efecto, ordenadas por escalón. */
export function runesForEffect(effect: number): FmRune[] {
  return FM_RUNES.filter((r) => r.effect === effect).sort(
    (a, b) => a.tier - b.tier,
  );
}
`;
}

const { runes, templates } = await readDump();
if (runes.length !== EXPECTED_RUNES) {
  throw new Error(`se esperaban ${EXPECTED_RUNES} runas y hay ${runes.length}`);
}
const rows = build(runes, templates);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, render(rows));
const effects = new Set(rows.map((r) => r.effect)).size;
console.log(
  `gen-fm-runes: ${rows.length} runas, ${effects} efectos, ${OUT} (desde ${SQL})`,
);
