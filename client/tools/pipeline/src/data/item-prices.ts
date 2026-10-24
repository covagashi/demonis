import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

import { type PipelinePaths, ROOT } from "../config";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";
import { ItemTemplateReader } from "./item-template-reader";

/**
 * Etapa `item-prices` (sprint 22, pregunta 5): precio de los objetos que cobra y paga el servidor,
 * leído del dump SQL que importa `server/docker` (`Demonis/00-kit/db-1.43.7/demonis_game.sql`),
 * columna `item_template.prix` (`GameClient.java:3519`: `template.getPrice() * qua`). El `p` del lang
 * difiere de `prix` en 1.272 de 5.765 plantillas. Salida: `assets-out/data/item-prices.json`, un
 * objeto `{ "<plantilla>": prix }` con las claves ordenadas. Sin red ni base de datos.
 * La lectura del dump la hace `ItemTemplateReader` (compartida con `itemstats-extra`).
 */

const DEFAULT_DUMP = "../Demonis/00-kit/db-1.43.7/demonis_game.sql";

/** Lee `id` y `prix` de `item_template`. */
export class ItemPriceReader {
  private readonly reader = new ItemTemplateReader(["prix"]);

  get rows(): number {
    return this.reader.rows;
  }

  get prices(): Map<number, number> {
    const out = new Map<number, number>();
    for (const [id, [prix]] of this.reader.values) {
      const value = Number(prix);
      if (!Number.isFinite(value)) {
        throw new Error(
          `item-prices: plantilla ${id} con prix no numérico (${prix})`,
        );
      }
      out.set(id, Math.trunc(value));
    }
    return out;
  }

  pushLine(line: string): void {
    this.reader.pushLine(line);
  }
}

/** Para pruebas y trozos pequeños de SQL. */
export function parseItemPrices(sql: string): Record<string, number> {
  const reader = new ItemPriceReader();
  for (const line of sql.split(/\r?\n/)) reader.pushLine(line);
  return pricesObject(reader.prices);
}

export function pricesObject(
  prices: Map<number, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of [...prices.keys()].sort((a, b) => a - b)) {
    out[String(id)] = prices.get(id) as number;
  }
  return out;
}

export interface ItemPricesResult {
  entries: number;
  bytes: number;
  code: number;
}

export async function stageItemPrices(
  paths: PipelinePaths,
  opts: { dump?: string } = {},
): Promise<ItemPricesResult> {
  const dumpPath = path.resolve(
    ROOT,
    opts.dump ?? process.env.DC_DUMP ?? DEFAULT_DUMP,
  );
  if (!fs.existsSync(dumpPath)) {
    console.error(`item-prices: no existe el dump ${dumpPath}`);
    return { entries: 0, bytes: 0, code: 1 };
  }
  const reader = new ItemPriceReader();
  const rl = readline.createInterface({
    input: fs.createReadStream(dumpPath, { encoding: "utf8" }),
    crlfDelay: Number.POSITIVE_INFINITY,
  });
  for await (const line of rl) reader.pushLine(line);
  if (reader.rows === 0) {
    console.error(`item-prices: ${dumpPath} no tiene filas de item_template`);
    return { entries: 0, bytes: 0, code: 1 };
  }
  const prices = reader.prices;
  const text = stableStringify(pricesObject(prices));
  const dir = path.join(paths.out, "data");
  ensureDir(dir);
  fs.writeFileSync(path.join(dir, "item-prices.json"), text);
  const bytes = Buffer.byteLength(text);
  console.log(
    `item-prices: ${prices.size} plantillas (${reader.rows} filas), ${bytes} bytes`,
  );
  return { entries: prices.size, bytes, code: 0 };
}
