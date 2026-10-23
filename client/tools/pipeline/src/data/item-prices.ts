import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

import { type PipelinePaths, ROOT } from "../config";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";

/**
 * Etapa `item-prices` (sprint 22, pregunta 5): precio de los objetos que cobra y paga el servidor,
 * leído del dump SQL que importa `server/docker` (`Demonis/00-kit/db-1.43.7/demonis_game.sql`),
 * columna `item_template.prix` (`GameClient.java:3519`: `template.getPrice() * qua`). El `p` del lang
 * difiere de `prix` en 1.272 de 5.765 plantillas. Salida: `assets-out/data/item-prices.json`, un
 * objeto `{ "<plantilla>": prix }` con las claves ordenadas. Sin red ni base de datos.
 */

const TABLE = "item_template";
const DEFAULT_DUMP = "../Demonis/00-kit/db-1.43.7/demonis_game.sql";

type Mode = "outside" | "create" | "values";

/**
 * Lector por líneas del dump: toma las columnas de `CREATE TABLE item_template` (o la lista de
 * columnas del `INSERT`, si la lleva) y de cada tupla de `INSERT INTO item_template VALUES` extrae
 * `id` y `prix`. Entiende cadenas con `''` y escapes con barra invertida (también con saltos de línea
 * dentro) y paréntesis o comas dentro de las cadenas.
 */
export class ItemPriceReader {
  readonly prices = new Map<number, number>();
  rows = 0;
  private mode: Mode = "outside";
  private columns: string[] = [];
  private idIdx = -1;
  private prixIdx = -1;
  // Estado del analizador de tuplas (se conserva entre líneas).
  private inTuple = false;
  private inString = false;
  private escaped = false;
  private quotePending = false;
  private field = 0;
  private token = "";
  private values: Array<string | undefined> = [];

  pushLine(line: string): void {
    if (this.mode === "values") {
      this.scan(line);
      return;
    }
    if (this.mode === "create") {
      const col = /^\s*`([^`]+)`\s/.exec(line);
      if (col !== null) this.columns.push(col[1] as string);
      else if (/^\s*(PRIMARY|UNIQUE|KEY|CONSTRAINT|\))/.test(line)) {
        this.mode = "outside";
        this.resolveColumns();
      }
      return;
    }
    if (line.startsWith(`CREATE TABLE \`${TABLE}\``)) {
      this.mode = "create";
      this.columns = [];
      return;
    }
    const ins = new RegExp(
      `^INSERT INTO \`${TABLE}\`\\s*(\\(([^)]*)\\))?\\s*VALUES\\s*`,
      "i",
    ).exec(line);
    if (ins !== null) {
      if (ins[2] !== undefined) {
        this.columns = ins[2].split(",").map((c) => c.trim().replace(/`/g, ""));
        this.resolveColumns();
      }
      if (this.idIdx < 0 || this.prixIdx < 0) {
        throw new Error(
          `item-prices: faltan las columnas id/prix de ${TABLE} antes del INSERT`,
        );
      }
      this.mode = "values";
      this.scan(line.slice(ins[0].length));
    }
  }

  private resolveColumns(): void {
    this.idIdx = this.columns.indexOf("id");
    this.prixIdx = this.columns.indexOf("prix");
  }

  private endField(): void {
    if (this.field === this.idIdx || this.field === this.prixIdx) {
      this.values[this.field === this.idIdx ? 0 : 1] = this.token.trim();
    }
    this.field++;
    this.token = "";
  }

  private endTuple(): void {
    this.endField();
    const id = Number(this.values[0]);
    const prix = Number(this.values[1]);
    if (!Number.isInteger(id) || !Number.isFinite(prix)) {
      throw new Error(
        `item-prices: fila ${this.rows + 1} con id/prix no numéricos (${this.values.join(", ")})`,
      );
    }
    this.prices.set(id, Math.trunc(prix));
    this.rows++;
    this.inTuple = false;
  }

  private scan(text: string): void {
    for (let i = 0; i < text.length; i++) {
      const c = text[i] as string;
      if (this.inString) {
        if (this.escaped) {
          this.escaped = false;
        } else if (c === "\\") {
          this.escaped = true;
        } else if (c === "'") {
          this.inString = false;
          this.quotePending = true;
        }
        continue;
      }
      if (this.quotePending) {
        this.quotePending = false;
        if (c === "'") {
          this.inString = true; // '' dentro de una cadena
          continue;
        }
      }
      if (!this.inTuple) {
        if (c === "(") {
          this.inTuple = true;
          this.field = 0;
          this.token = "";
          this.values = [];
        } else if (c === ";") {
          this.mode = "outside";
          return;
        }
        continue;
      }
      if (c === "'") {
        this.inString = true;
        this.token = "";
      } else if (c === ",") {
        this.endField();
      } else if (c === ")") {
        this.endTuple();
      } else if (this.field === this.idIdx || this.field === this.prixIdx) {
        this.token += c;
      }
    }
    // Salto de línea dentro de una cadena: no afecta a id ni prix.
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
    console.error(`item-prices: ${dumpPath} no tiene filas de ${TABLE}`);
    return { entries: 0, bytes: 0, code: 1 };
  }
  const text = stableStringify(pricesObject(reader.prices));
  const dir = path.join(paths.out, "data");
  ensureDir(dir);
  fs.writeFileSync(path.join(dir, "item-prices.json"), text);
  const bytes = Buffer.byteLength(text);
  console.log(
    `item-prices: ${reader.prices.size} plantillas (${reader.rows} filas), ${bytes} bytes`,
  );
  return { entries: reader.prices.size, bytes, code: 0 };
}
