/** Consultas al lang que necesita el HUD y que no son selectores de `@dc/game-core`. */

import { type LangData, modernCatalogOf, spellInfo } from "@dc/game-core";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/**
 * Nombre del hechizo (`spellInfo`: `spells.S[id].n` o el catálogo moderno del sprint 28);
 * `undefined` si no está en ninguno.
 */
export function spellName(lang: LangData, spellId: number): string | undefined {
  const info = spellInfo(spellId, lang, modernCatalogOf(lang));
  return info.source === "unknown" ? undefined : info.name;
}

/**
 * Nombre e icono suelto del hechizo para la barra (sprint 28): el icono solo existe para los
 * hechizos modernos (`demonis/modern/icons/...`); los del lang van sin icono, como hasta ahora.
 */
export function spellBarInfo(
  lang: LangData,
  spellId: number,
  assetsBaseUrl: string,
): { name: string; icon: string | null } | undefined {
  const info = spellInfo(spellId, lang, modernCatalogOf(lang));
  if (info.source === "unknown") return undefined;
  const icon =
    info.icon?.kind === "file" ? `${assetsBaseUrl}${info.icon.path}` : null;
  return { name: info.name, icon };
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
