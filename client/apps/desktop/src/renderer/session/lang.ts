/**
 * Lang del cliente (sprint 13, T6; pregunta 13-23): las familias que leen los actores, del idioma
 * de la cuenta (`es` por defecto), desde `<assetsBaseUrl>lang/<idioma>/<familia>.json` (salida del
 * sprint 06). Una familia que falta o no se puede leer se omite con un aviso: los actores se
 * dibujan igual, con los nombres y accesorios que falten en `null`.
 */

import { type ItemStatsExtra, mergeItemStatsExtra } from "@dc/assets-runtime";
import {
  type LangData,
  type ModernSpellCatalog,
  parseModernSpellCatalog,
  withModernSpells,
} from "@dc/game-core";

/** Familias de `createActorLang` (`packages/game-core/src/actors/lang.ts`). */
export const ACTOR_LANG_FAMILIES: readonly string[] = [
  "items",
  "npc",
  "monsters",
  "rides",
  "names",
  "lang",
  // Menú de objetos interactivos (sprint 14): objetos y habilidades.
  "interactiveobjects",
  "skills",
];

/** Familias de las pantallas previas al juego (sprint 15): nombres y textos de servidores y clases. */
export const PREGAME_LANG_FAMILIES: readonly string[] = ["servers", "classes"];

/** Familias del HUD (sprint 16): mapas (zona, coordenadas y minimapa) y hechizos (nombres). */
export const HUD_LANG_FAMILIES: readonly string[] = ["maps", "spells"];

/** Familias de los paneles del personaje (sprint 21): textos de efectos (hechizos y objetos). */
export const CHARACTER_LANG_FAMILIES: readonly string[] = [
  "effects",
  // Oficios (T8): nombres y medallones, y recetas (`skills`, `items` e `interactiveobjects` ya van).
  "jobs",
  "crafts",
];

/** Familias del inventario (sprint 21): panoplias y estadísticas base de los objetos (`effects` va arriba). */
export const INVENTORY_LANG_FAMILIES: readonly string[] = [
  "itemsets",
  "itemstats",
];

/** Familias de la pelea (sprint 18): estados (ficha del luchador) y retos (colocación). */
export const FIGHT_LANG_FAMILIES: readonly string[] = [
  "states",
  "fightChallenge",
];

/** Familias del diálogo con PNJ (sprint 22): preguntas y respuestas (`dialog.D.q` y `dialog.D.a`). */
export const DIALOG_LANG_FAMILIES: readonly string[] = ["dialog"];

/** Familias del gremio (sprint 23): nombres de rango (`ranks.R[id] = { n, o }`). */
export const GUILD_LANG_FAMILIES: readonly string[] = ["ranks"];

/** Familias de casas (sprint 24 T10): nombres por tipo (`houses.H.h`) y por mapa (`houses.H.m`). */
export const HOUSE_LANG_FAMILIES: readonly string[] = ["houses"];

/**
 * Familias del diario de misiones (sprint 29 T2): `Q.q` (nombres), `Q.s` (etapas), `Q.o`
 * (objetivos) y `Q.t` (plantillas). PNJ, objetos, monstruos y subáreas salen de `npc`, `items`,
 * `monsters` y `maps`, que ya se cargan.
 */
export const QUEST_LANG_FAMILIES: readonly string[] = ["quests"];

export const DEFAULT_LOCALE = "es";

export async function loadLang(
  assetsBaseUrl: string,
  locale: string = DEFAULT_LOCALE,
  families: readonly string[] = ACTOR_LANG_FAMILIES,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  warn: (message: string) => void = (m) => console.warn(m),
): Promise<LangData> {
  const data: Record<string, unknown> = {};
  await Promise.all(
    families.map(async (family) => {
      const url = `${assetsBaseUrl}lang/${locale}/${family}.json`;
      try {
        const res = await fetcher(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        data[family] = (await res.json()) as unknown;
      } catch (error) {
        warn(
          `lang: no se pudo leer ${url}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }),
  );
  let frozen: LangData = Object.freeze(data);
  // Sprint 28, T4: los hechizos de las clases 21 a 27 no están en `lang.spells`.
  if (families.includes("spells")) {
    frozen = withModernSpells(
      frozen,
      await loadModernSpells(assetsBaseUrl, fetcher, warn),
    );
  }
  if (!families.includes("itemstats")) return frozen;
  // Sprint 25, T3: referencias de los modelos que `ISTA` no trae (etapa `itemstats-extra`).
  return mergeItemStatsExtra(
    frozen,
    await loadItemStatsExtra(assetsBaseUrl, fetcher, warn),
  );
}

/**
 * Catálogo de hechizos modernos (sprint 28, T4), de `<assetsBaseUrl>demonis/modern/spells.json`
 * (etapa `pnpm pipeline demonis-modern-spells`). Es opcional: sin el fichero los hechizos de las
 * clases 21 a 27 salen como «Hechizo <id>» y se avisa.
 */
export async function loadModernSpells(
  assetsBaseUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  warn: (message: string) => void = (m) => console.warn(m),
): Promise<ModernSpellCatalog | null> {
  const url = `${assetsBaseUrl}demonis/modern/spells.json`;
  try {
    const res = await fetcher(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const catalog = parseModernSpellCatalog((await res.json()) as unknown);
    if (catalog === null) throw new Error("formato inesperado");
    return catalog;
  } catch (error) {
    warn(
      `lang: no se pudo leer ${url}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

/**
 * Referencias de los modelos que el lang no trae (sprint 25, T3), de
 * `<assetsBaseUrl>demonis/itemstats-extra.json` (etapa `pnpm pipeline itemstats-extra`). Es
 * opcional: sin el fichero el filtro del HDV ignora esos modelos y se avisa.
 */
export async function loadItemStatsExtra(
  assetsBaseUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  warn: (message: string) => void = (m) => console.warn(m),
): Promise<ItemStatsExtra | null> {
  const url = `${assetsBaseUrl}demonis/itemstats-extra.json`;
  try {
    const res = await fetcher(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("no es un objeto");
    }
    return data as ItemStatsExtra;
  } catch (error) {
    warn(
      `lang: no se pudo leer ${url}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}
