/**
 * Lang del cliente (sprint 13, T6; pregunta 13-23): las familias que leen los actores, del idioma
 * de la cuenta (`es` por defecto), desde `<assetsBaseUrl>lang/<idioma>/<familia>.json` (salida del
 * sprint 06). Una familia que falta o no se puede leer se omite con un aviso: los actores se
 * dibujan igual, con los nombres y accesorios que falten en `null`.
 */

import { type ItemStatsExtra, mergeItemStatsExtra } from "@dc/assets-runtime";
import {
  type GladiatroolSpellCatalog,
  type LangData,
  type ModernSpellCatalog,
  parseGladiatroolSpells,
  parseModernSpellCatalog,
  withGladiatroolSpells,
  withModernSpells,
} from "@dc/game-core";
import { getLangOverrides } from "@dc/ui";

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
  // Gestos del menú del personaje propio: nombres de `eL`.
  "emotes",
];

/** Familias de las pantallas previas al juego (sprint 15): nombres y textos de servidores y clases. */
export const PREGAME_LANG_FAMILIES: readonly string[] = ["servers", "classes"];

/** Familias del HUD (sprint 16): mapas (zona, coordenadas y minimapa) y hechizos (nombres). */
export const HUD_LANG_FAMILIES: readonly string[] = [
  "maps",
  "spells",
  // Subtítulos de las cinemáticas (`SUB.<id>.<n>`, sprint 53 E13).
  "subtitles",
];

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

/** Lugares y planos de mazmorra del mapa del mundo (sprint 52, H63). */
export const WORLD_MAP_LANG_FAMILIES: readonly string[] = ["hints", "dungeons"];

export const DEFAULT_LOCALE = "es";

/** Idioma de respaldo de las familias que faltan en el idioma pedido (A §5.3, INFERIDO). */
export const FALLBACK_LOCALE = "fr";

/** Lee `<assetsBaseUrl>lang/<idioma>/<familia>.json`; lanza si no se puede leer. */
async function fetchFamily(
  assetsBaseUrl: string,
  locale: string,
  family: string,
  fetcher: (url: string) => Promise<Response>,
): Promise<{ url: string; data: unknown }> {
  const url = `${assetsBaseUrl}lang/${locale}/${family}.json`;
  const res = await fetcher(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { url, data: (await res.json()) as unknown };
}

/**
 * Carga las familias del idioma pedido. Una familia que falta en ese idioma se toma de `fr`
 * (sprint 30, T5) y, si tampoco está, se omite con un aviso. Sobre la familia `lang` se fusionan
 * los textos de `lang-overrides/<idioma>.json` (`overrides`, por defecto los de `@dc/ui`).
 */
export async function loadLang(
  assetsBaseUrl: string,
  locale: string = DEFAULT_LOCALE,
  families: readonly string[] = ACTOR_LANG_FAMILIES,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  warn: (message: string) => void = (m) => console.warn(m),
  overrides: Readonly<Record<string, string>> = getLangOverrides(locale),
): Promise<LangData> {
  const data: Record<string, unknown> = {};
  await Promise.all(
    families.map(async (family) => {
      try {
        try {
          data[family] = (
            await fetchFamily(assetsBaseUrl, locale, family, fetcher)
          ).data;
        } catch (error) {
          if (locale === FALLBACK_LOCALE) throw error;
          data[family] = (
            await fetchFamily(assetsBaseUrl, FALLBACK_LOCALE, family, fetcher)
          ).data;
        }
      } catch (error) {
        warn(
          `lang: no se pudo leer ${assetsBaseUrl}lang/${locale}/${family}.json: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }),
  );
  const base = data.lang;
  if (isRecord(base) && Object.keys(overrides).length > 0) {
    data.lang = { ...base, ...overrides };
  }
  let frozen: LangData = Object.freeze(data);
  // Sprint 28, T4: los hechizos de las clases 21 a 27 no están en `lang.spells`.
  if (families.includes("spells")) {
    frozen = withModernSpells(
      frozen,
      await loadModernSpells(assetsBaseUrl, fetcher, warn),
    );
    // Sprint 29, T5: los hechizos 30000+ de Gladiatrool tampoco están en `lang.spells`.
    frozen = withGladiatroolSpells(
      frozen,
      await loadGladiatroolSpells(assetsBaseUrl, fetcher, warn),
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

/** Nombres de los cinco catálogos de `<assetsBaseUrl>demonis/gladiatrool/<nombre>.json`. */
export type GladiatroolCatalogName =
  | "enemies"
  | "spells"
  | "rewards"
  | "tonics"
  | "weapons";

/**
 * Los cinco catálogos de Gladiatrool (sprint 29, T5; etapa `pnpm pipeline demonis-gladiatrool`).
 * `enemies` tiene el formato de `lang.monsters` y `spells` el de `lang.spells`, ambos con claves
 * numéricas; `rewards` es `{ items, rides }`; `tonics` es `{ schema: 1, definitions }` y `weapons`
 * `{ schema: 1, weapons }`. Un catálogo que no se pudo leer queda en `null`.
 */
export interface GladiatroolCatalogs {
  enemies: Readonly<Record<string, Readonly<Record<string, unknown>>>> | null;
  spells: GladiatroolSpellCatalog | null;
  rewards: {
    readonly items: Readonly<Record<string, unknown>>;
    readonly rides: Readonly<Record<string, unknown>>;
  } | null;
  tonics: {
    readonly schema: 1;
    readonly definitions: readonly Readonly<Record<string, unknown>>[];
  } | null;
  weapons: {
    readonly schema: 1;
    readonly weapons: readonly Readonly<Record<string, unknown>>[];
  } | null;
}

async function loadGladiatroolJson(
  assetsBaseUrl: string,
  name: GladiatroolCatalogName,
  fetcher: (url: string) => Promise<Response>,
  warn: (message: string) => void,
): Promise<unknown> {
  const url = `${assetsBaseUrl}demonis/gladiatrool/${name}.json`;
  try {
    const res = await fetcher(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } catch (error) {
    warn(
      `lang: no se pudo leer ${url}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Hechizos de Gladiatrool (sprint 29, T5), de `<assetsBaseUrl>demonis/gladiatrool/spells.json`.
 * Opcional: sin el fichero `spellInfo` los resuelve como «Hechizo <id>» y se avisa.
 */
export async function loadGladiatroolSpells(
  assetsBaseUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  warn: (message: string) => void = (m) => console.warn(m),
): Promise<GladiatroolSpellCatalog | null> {
  const raw = await loadGladiatroolJson(assetsBaseUrl, "spells", fetcher, warn);
  if (raw === null) return null;
  const catalog = parseGladiatroolSpells(raw);
  if (catalog === null)
    warn("lang: gladiatrool/spells.json con formato inesperado");
  return catalog;
}

/** Los cinco catálogos de Gladiatrool para la ventana (T10); cada uno es `null` si falla. */
export async function loadGladiatroolCatalogs(
  assetsBaseUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  warn: (message: string) => void = (m) => console.warn(m),
): Promise<GladiatroolCatalogs> {
  const get = (name: GladiatroolCatalogName) =>
    loadGladiatroolJson(assetsBaseUrl, name, fetcher, warn);
  const [enemies, rewards, tonics, weapons, spells] = await Promise.all([
    get("enemies"),
    get("rewards"),
    get("tonics"),
    get("weapons"),
    loadGladiatroolSpells(assetsBaseUrl, fetcher, warn),
  ]);
  return {
    enemies: isRecord(enemies)
      ? (enemies as GladiatroolCatalogs["enemies"])
      : null,
    spells,
    rewards:
      isRecord(rewards) && isRecord(rewards.items) && isRecord(rewards.rides)
        ? (rewards as unknown as GladiatroolCatalogs["rewards"])
        : null,
    tonics:
      isRecord(tonics) &&
      tonics.schema === 1 &&
      Array.isArray(tonics.definitions)
        ? (tonics as unknown as GladiatroolCatalogs["tonics"])
        : null,
    weapons:
      isRecord(weapons) &&
      weapons.schema === 1 &&
      Array.isArray(weapons.weapons)
        ? (weapons as unknown as GladiatroolCatalogs["weapons"])
        : null,
  };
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
