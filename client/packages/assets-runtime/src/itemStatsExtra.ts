import type { LangData } from "@dc/game-core";

/**
 * Referencias naturales de los modelos que `lang.itemstats.ISTA` no trae (sprint 25, T3): la
 * etapa `itemstats-extra` del pipeline las saca del volcado SQL de Demonis y escribe
 * `assets-out/demonis/itemstats-extra.json` (`{ "<idModelo>": "<statsTemplate>" }`).
 */
export type ItemStatsExtra = Readonly<Record<string, string>>;

/**
 * Devuelve un lang con las entradas de `extra` añadidas a `itemstats.ISTA`. Una entrada que ya
 * está en `ISTA` nunca se pisa. No modifica `lang` ni `extra`. Sin `extra` o sin entradas
 * nuevas devuelve el mismo `lang`.
 */
export function mergeItemStatsExtra(
  lang: LangData,
  extra: ItemStatsExtra | null | undefined,
): LangData {
  if (extra === null || extra === undefined) return lang;
  const family = lang.itemstats;
  const base =
    typeof family === "object" && family !== null
      ? (family as { ISTA?: unknown })
      : {};
  const ista =
    typeof base.ISTA === "object" && base.ISTA !== null
      ? (base.ISTA as Record<string, string>)
      : {};
  const additions: Record<string, string> = {};
  let added = 0;
  for (const [id, stats] of Object.entries(extra)) {
    if (typeof stats === "string" && ista[id] === undefined) {
      additions[id] = stats;
      added++;
    }
  }
  if (added === 0) return lang;
  return Object.freeze({
    ...lang,
    itemstats: { ...base, ISTA: { ...ista, ...additions } },
  });
}
