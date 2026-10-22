/** Consultas al lang que necesita el HUD y que no son selectores de `@dc/game-core`. */

import type { LangData } from "@dc/game-core";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** Nombre del hechizo: `spells.S[id].n`. */
export function spellName(lang: LangData, spellId: number): string | undefined {
  return str(rec(rec(rec(lang.spells)?.S)?.[String(spellId)])?.n);
}

/** Nombre del objeto: `items.I.u[id].n`. */
export function itemName(
  lang: LangData,
  templateId: number,
): string | undefined {
  const units = rec(rec(lang.items)?.I)?.u;
  return str(rec(rec(units)?.[String(templateId)])?.n);
}

/** Tipo del objeto («Pan»): `items.I.t[items.I.u[id].t].n`. */
export function itemTypeName(
  lang: LangData,
  templateId: number,
): string | undefined {
  const items = rec(rec(lang.items)?.I);
  const type = rec(rec(items?.u)?.[String(templateId)])?.t;
  if (typeof type !== "number") return undefined;
  return str(rec(rec(items?.t)?.[String(type)])?.n);
}
