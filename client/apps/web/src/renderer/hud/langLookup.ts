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
 * hechizos modernos (`demonis/modern/icons/...`); los del lang dan su cuadro del atlas y su fondo.
 */
export function spellBarInfo(
  lang: LangData,
  spellId: number,
  assetsBaseUrl: string,
  level?: number,
):
  | {
      name: string;
      icon: string | null;
      /** Coste en PA al `level` pedido (o al más alto conocido); `null` si no se sabe. */
      ap: number | null;
      atlasIconId: number | null;
      colors: readonly [number, number] | null;
    }
  | undefined {
  const info = spellInfo(spellId, lang, modernCatalogOf(lang));
  if (info.source === "unknown") return undefined;
  const icon =
    info.icon?.kind === "file" ? `${assetsBaseUrl}${info.icon.path}` : null;
  // Hechizos clásicos: cuadro del atlas `spellicons/up-64` (lo recorta la barra) y su fondo `i.bc`.
  const atlasIconId = info.icon?.kind === "atlas" ? info.icon.iconId : null;
  const row =
    info.levels.find((l) => l.level === level) ?? info.levels.at(-1) ?? null;
  return {
    name: info.name,
    icon,
    ap: row?.ap ?? null,
    atlasIconId,
    colors: spellIconColors(lang, spellId),
  };
}

/** Colores del fondo del icono (`spells.S[id].i.bc`, exterior e interior); `null` si faltan. */
function spellIconColors(
  lang: LangData,
  spellId: number,
): readonly [number, number] | null {
  const bc = rec(rec(rec(rec(lang.spells)?.S)?.[String(spellId)])?.i)?.bc;
  if (!Array.isArray(bc)) return null;
  const [outer, inner] = bc as unknown[];
  return typeof outer === "number" && typeof inner === "number"
    ? [outer, inner]
    : null;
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
