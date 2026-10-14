/**
 * Conversiones de AVM1 según la versión del SWF (ADR 0001, "Conversiones de SWF 7"): `undefined` y
 * `null` valen NaN como número y `"undefined"` como texto desde SWF 7; antes valen 0 y vacío.
 * Los nombres se comparan en minúsculas en SWF 6 o anterior (`caseInsensitive`).
 */
import { AsFunc, AsObj, Clip, targetPath, type Value } from "./clip-tree";
import { numToStr } from "./math";

export class Convert {
  constructor(
    readonly swfVersion: number,
    readonly caseInsensitive: boolean,
  ) {}

  /** Clave de propiedad: en minúsculas si el SWF no distingue mayúsculas. */
  key(name: string): string {
    return this.caseInsensitive ? name.toLowerCase() : name;
  }

  toNum(v: Value): number {
    if (v === undefined || v === null)
      return this.swfVersion < 7 ? 0 : Number.NaN;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (typeof v === "number") return v;
    if (typeof v === "string") {
      if (v.trim() === "") return Number.NaN;
      return Number(v);
    }
    return Number.NaN;
  }

  toStr(v: Value): string {
    if (v === undefined) return this.swfVersion < 7 ? "" : "undefined";
    if (v === null) return "null";
    if (typeof v === "boolean") return v ? "true" : "false";
    if (typeof v === "number") return numToStr(v);
    if (typeof v === "string") return v;
    if (v instanceof Clip) return `_level0${targetPath(v).replace(/\//g, ".")}`;
    if (v instanceof AsFunc) return "[type Function]";
    return "[object Object]";
  }

  toBool(v: Value): boolean {
    if (v === undefined || v === null) return false;
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0 && !Number.isNaN(v);
    if (typeof v === "string")
      return this.swfVersion >= 7 ? v.length > 0 : this.toNum(v) !== 0;
    return true;
  }

  toInt32(v: Value): number {
    const n = this.toNum(v);
    return Number.isFinite(n) ? n | 0 : 0;
  }

  looseEq(a: Value, b: Value): boolean {
    const an = a === undefined || a === null;
    const bn = b === undefined || b === null;
    if (an || bn) return an && bn;
    if (typeof a === typeof b) return a === b;
    if (a instanceof AsObj || b instanceof AsObj) return false;
    return this.toNum(a) === this.toNum(b);
  }

  /** `a < b`; `undefined` si algún lado es NaN (como `Less2` de SWF 7). */
  less(a: Value, b: Value): Value {
    if (typeof a === "string" && typeof b === "string") return a < b;
    const x = this.toNum(a);
    const y = this.toNum(b);
    if (Number.isNaN(x) || Number.isNaN(y)) return undefined;
    return x < y;
  }

  /** Valor del anfitrión -> valor de AS (los objetos planos pasan a objetos de AS). */
  toAs(v: unknown): Value {
    if (
      v === undefined ||
      v === null ||
      typeof v === "number" ||
      typeof v === "string" ||
      typeof v === "boolean"
    )
      return v;
    if (v instanceof AsObj) return v;
    if (typeof v === "object") {
      const o = new AsObj();
      for (const [k, x] of Object.entries(v as Record<string, unknown>))
        o.props.set(this.key(k), this.toAs(x));
      return o;
    }
    return undefined;
  }

  /** Valor de AS -> valor del anfitrión (los objetos salen opacos). */
  fromAs(v: Value): unknown {
    if (v instanceof AsObj) return "[object]";
    return v;
  }
}
