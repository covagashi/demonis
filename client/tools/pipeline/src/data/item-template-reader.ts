/**
 * Lector por líneas de `INSERT INTO item_template VALUES` del dump SQL de Demonis. Toma las
 * columnas de `CREATE TABLE item_template` (o la lista de columnas del `INSERT`, si la lleva) y
 * de cada tupla extrae `id` y las columnas pedidas, como texto (las cadenas ya sin comillas ni
 * escapes). Entiende cadenas con `''` y escapes con barra invertida (también con saltos de línea
 * dentro) y paréntesis o comas dentro de las cadenas. Lo usan `item-prices` (sprint 22) e
 * `itemstats-extra` (sprint 25).
 */

const TABLE = "item_template";

type Mode = "outside" | "create" | "values";

export class ItemTemplateReader {
  /** `id` de la plantilla a los valores de las columnas pedidas, en el orden de `wanted`. */
  readonly values = new Map<number, string[]>();
  rows = 0;
  private mode: Mode = "outside";
  private columns: string[] = [];
  private idIdx = -1;
  private wantedIdx: number[] = [];
  // Estado del analizador de tuplas (se conserva entre líneas).
  private inTuple = false;
  private inString = false;
  private escaped = false;
  private quotePending = false;
  private field = 0;
  private token = "";
  private current: string[] = [];

  constructor(private readonly wanted: readonly string[]) {}

  pushLine(line: string): void {
    if (this.mode === "values") {
      this.scan(line);
      // Un salto de línea dentro de una cadena forma parte de ella.
      if (this.inString && this.isKept(this.field)) this.token += "\n";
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
      if (this.idIdx < 0 || this.wantedIdx.some((i) => i < 0)) {
        throw new Error(
          `${TABLE}: faltan las columnas id/${this.wanted.join("/")} antes del INSERT`,
        );
      }
      this.mode = "values";
      this.scan(line.slice(ins[0].length));
    }
  }

  private resolveColumns(): void {
    this.idIdx = this.columns.indexOf("id");
    this.wantedIdx = this.wanted.map((w) => this.columns.indexOf(w));
  }

  private isKept(field: number): boolean {
    return field === this.idIdx || this.wantedIdx.includes(field);
  }

  private endField(): void {
    if (this.field === this.idIdx) this.current[0] = this.token.trim();
    const at = this.wantedIdx.indexOf(this.field);
    if (at >= 0) this.current[at + 1] = this.token.trim();
    this.field++;
    this.token = "";
  }

  private endTuple(): void {
    this.endField();
    const id = Number(this.current[0]);
    if (!Number.isInteger(id)) {
      throw new Error(
        `${TABLE}: fila ${this.rows + 1} con id no numérico (${this.current[0]})`,
      );
    }
    this.values.set(id, this.current.slice(1));
    this.rows++;
    this.inTuple = false;
  }

  private scan(text: string): void {
    for (let i = 0; i < text.length; i++) {
      const c = text[i] as string;
      if (this.inString) {
        if (this.escaped) {
          this.escaped = false;
          if (this.isKept(this.field)) this.token += c;
        } else if (c === "\\") {
          this.escaped = true;
        } else if (c === "'") {
          this.inString = false;
          this.quotePending = true;
        } else if (this.isKept(this.field)) {
          this.token += c;
        }
        continue;
      }
      if (this.quotePending) {
        this.quotePending = false;
        if (c === "'") {
          this.inString = true; // '' dentro de una cadena
          if (this.isKept(this.field)) this.token += "'";
          continue;
        }
      }
      if (!this.inTuple) {
        if (c === "(") {
          this.inTuple = true;
          this.field = 0;
          this.token = "";
          this.current = [];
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
      } else if (this.isKept(this.field)) {
        this.token += c;
      }
    }
  }
}
