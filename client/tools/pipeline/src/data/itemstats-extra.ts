import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

import { type PipelinePaths, ROOT } from "../config";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";
import { ItemTemplateReader } from "./item-template-reader";

/**
 * Etapa `itemstats-extra` (sprint 25, T3; pregunta 1): referencias naturales (`statsTemplate`)
 * de los modelos que el volcado SQL de Demonis tiene y el lang no (`lang.itemstats.ISTA` del
 * idioma `es`). El filtro del HDV las necesita para esos modelos. Salida:
 * `assets-out/demonis/itemstats-extra.json`, un objeto `{ "<idModelo>": "<statsTemplate>" }` con
 * las claves en orden numérico, solo con los modelos que faltan en `ISTA` y cuyo `statsTemplate`
 * no está vacío. `@dc/assets-runtime` (`mergeItemStatsExtra`) lo fusiona al cargar el lang sin
 * pisar nunca una entrada de `ISTA`. Debe correr después de `data-lang`. Sin red ni base de datos.
 */

const DEFAULT_DUMP = "../Demonis/00-kit/db-1.43.7/demonis_game.sql";
const LANG = "es";

/** Modelos con `statsTemplate` en el volcado y sin entrada en `ista`, por id. */
export function missingItemStats(
  dumpStats: ReadonlyMap<number, string>,
  ista: Readonly<Record<string, string>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of [...dumpStats.keys()].sort((a, b) => a - b)) {
    const stats = dumpStats.get(id) as string;
    if (stats !== "" && ista[String(id)] === undefined) out[String(id)] = stats;
  }
  return out;
}

/** Para pruebas y trozos pequeños de SQL: `{ id: statsTemplate }` de todas las filas. */
export function parseItemStats(sql: string): Map<number, string> {
  const reader = new ItemTemplateReader(["statsTemplate"]);
  for (const line of sql.split(/\r?\n/)) reader.pushLine(line);
  return new Map(
    [...reader.values].map(([id, [stats]]) => [id, stats as string]),
  );
}

export interface ItemStatsExtraResult {
  entries: number;
  bytes: number;
  code: number;
}

export async function stageItemStatsExtra(
  paths: PipelinePaths,
  opts: { dump?: string } = {},
): Promise<ItemStatsExtraResult> {
  const dumpPath = path.resolve(
    ROOT,
    opts.dump ?? process.env.DC_DUMP ?? DEFAULT_DUMP,
  );
  if (!fs.existsSync(dumpPath)) {
    console.error(`itemstats-extra: no existe el dump ${dumpPath}`);
    return { entries: 0, bytes: 0, code: 1 };
  }
  const istaPath = path.join(paths.out, "lang", LANG, "itemstats.json");
  if (!fs.existsSync(istaPath)) {
    console.error(
      `itemstats-extra: falta ${istaPath} (ejecuta antes data-lang)`,
    );
    return { entries: 0, bytes: 0, code: 1 };
  }
  const ista = (
    JSON.parse(fs.readFileSync(istaPath, "utf8")) as {
      ISTA: Record<string, string>;
    }
  ).ISTA;
  const reader = new ItemTemplateReader(["statsTemplate"]);
  const rl = readline.createInterface({
    input: fs.createReadStream(dumpPath, { encoding: "utf8" }),
    crlfDelay: Number.POSITIVE_INFINITY,
  });
  for await (const line of rl) reader.pushLine(line);
  if (reader.rows === 0) {
    console.error(
      `itemstats-extra: ${dumpPath} no tiene filas de item_template`,
    );
    return { entries: 0, bytes: 0, code: 1 };
  }
  const stats = new Map<number, string>(
    [...reader.values].map(([id, [s]]) => [id, s as string]),
  );
  const extra = missingItemStats(stats, ista);
  const text = stableStringify(extra);
  const dir = path.join(paths.out, "demonis");
  ensureDir(dir);
  fs.writeFileSync(path.join(dir, "itemstats-extra.json"), text);
  const bytes = Buffer.byteLength(text);
  const entries = Object.keys(extra).length;
  console.log(
    `itemstats-extra: ${entries} modelos sin ISTA (${reader.rows} filas), ${bytes} bytes`,
  );
  return { entries, bytes, code: 0 };
}
