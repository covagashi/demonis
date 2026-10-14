/**
 * `ActorLang` sobre `LangData` (sprint 13, T3). Familias `items`, `npc`, `monsters`, `rides`,
 * `names` y `lang` tal como las publica el sprint 06 en `assets-out/lang/<idioma>/<familia>.json`
 * (`{ I: { u: {...} } }`, `{ N: { d: {...} } }`, `{ M: {...} }`, `{ RI: {...} }`,
 * `{ NF: { f, n } }` y la familia `lang` plana). Ver `ActorLang` en `types.ts`.
 */

import type { LangData } from "../lang/types";
import type { ActorLang, LookColor, LookColors } from "./types";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

/** Baja por claves sin lanzar nunca: `null` si falta algún eslabón. */
function dig(root: unknown, ...path: (string | number)[]): unknown {
  let cur: unknown = root;
  for (const key of path) {
    const r = rec(cur);
    if (r === null) return null;
    cur = r[String(key)];
  }
  return cur ?? null;
}

/** Entero del lang: viene como número o como texto (`"7002"`); cualquier otra cosa es `null`. */
function int(value: unknown): number | null {
  if (typeof value === "number") return Number.isInteger(value) ? value : null;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return null;
}

function str(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** `-1`, ausente o no numérico = `null` (conservar el color del clip). */
function color(value: unknown): LookColor {
  const n = int(value);
  return n === null || n < 0 ? null : n;
}

const GRADE_KEYS = ["g1", "g2", "g3", "g4", "g5"] as const;

export function createActorLang(lang: LangData): ActorLang {
  return {
    itemLook(templateId) {
      const item = dig(lang, "items", "I", "u", templateId);
      const type = int(dig(item, "t"));
      const gfx = int(dig(item, "g"));
      return type === null || gfx === null ? null : { type, gfx };
    },
    npcName(templateId) {
      return str(dig(lang, "npc", "N", "d", templateId, "n"));
    },
    monster(templateId) {
      const m = dig(lang, "monsters", "M", templateId);
      const name = str(dig(m, "n"));
      if (name === null) return null;
      const levels: number[] = [];
      for (const key of GRADE_KEYS) {
        const level = int(dig(m, key, "l"));
        if (level === null) break;
        levels.push(level);
      }
      return { name, alignment: int(dig(m, "a")) ?? -1, levels };
    },
    mountModel(modelId) {
      const ride = dig(lang, "rides", "RI", modelId);
      const gfxId = int(dig(ride, "g"));
      if (gfxId === null) return null;
      const colors: LookColors = [
        color(dig(ride, "c1")),
        color(dig(ride, "c2")),
        color(dig(ride, "c3")),
      ];
      return { gfxId, colors, name: str(dig(ride, "n")) ?? "" };
    },
    collectorName(first, last) {
      const f = str(dig(lang, "names", "NF", "f", first));
      const n = str(dig(lang, "names", "NF", "n", last));
      return f === null || n === null ? null : `${f} ${n}`;
    },
    text(key, params = []) {
      const raw = str(dig(lang, "lang", key));
      if (raw === null) return null;
      return raw.replace(/%(\d+)/g, (whole, n: string) => {
        const p = params[Number(n) - 1];
        return p === undefined ? whole : String(p);
      });
    },
  };
}
