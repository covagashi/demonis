/**
 * Modelo de mensaje del chat (sprint 16, T2): textos de prefijo y el selector que rehace las
 * partes de cada línea con el lang. El reducer no conoce el lang (C4: `reduce` es puro y sin
 * lang), así que guarda los datos crudos en la línea (`text`, `itemsData`, `info`) y trocea
 * aquí, como los demás selectores.
 */

import type { LangData } from "../lang/types";
import { actorLangOf } from "../selectors/fightNames";
import type { SessionState } from "../state/types";
import { resolveInfo, splitMessage } from "./inline";
import { fillLangText } from "./reducer";
import type { ChatLine } from "./types";

/**
 * Prefijo de una línea según el canal de red (`Chat.as:262-380`). Los privados llevan el nombre;
 * el general no lleva prefijo (el emote y el pensamiento los pinta la vista con el nombre).
 */
export function linePrefix(channel: string, senderName: string): string {
  switch (channel) {
    case "F":
      return `de ${senderName}:`;
    case "T":
      return `a ${senderName}:`;
    case "#":
      return "(Equipo)";
    case "$":
      return "(Grupo)";
    case "%":
      return "(Gremio)";
    case "!":
      return "(Alineación)";
    case "?":
      return "(Reclutamiento)";
    case ":":
      return "(Comercio)";
    case "^":
      return "(Incarnam)";
    case "@":
      return "(Canal privado)";
    default:
      return "";
  }
}

/** Nombre del área `maps.MA.a[id].n`, o `null` (-1 o desconocida). */
function areaName(lang: LangData, id: number): string | null {
  if (id < 0) return null;
  const maps = lang.maps as
    | { MA?: { a?: Record<string, { n?: unknown }> } }
    | undefined;
  const n = maps?.MA?.a?.[String(id)]?.n;
  return typeof n === "string" && n !== "" ? n : null;
}

const cache = new WeakMap<LangData, WeakMap<ChatLine, ChatLine>>();

function resolveLine(line: ChatLine, lang: LangData): ChatLine {
  if (line.info !== undefined) {
    return { ...line, parts: resolveInfo(line.info, lang) };
  }
  if (line.langText !== undefined) {
    const text = actorLangOf(lang);
    const lt = line.langText;
    const v = fillLangText(
      (text.text(lt.key) ?? "") || lt.fallback,
      lt,
      (first, last) => text.collectorName(first, last),
      (id) => areaName(lang, id) ?? text.text("UNKNOWN_AREA") ?? null,
    );
    return {
      ...line,
      parts: [lt.link === undefined ? { t: "text", v } : { t: lt.link, v }],
    };
  }
  if (line.text !== undefined && line.itemsData !== undefined) {
    return { ...line, parts: splitMessage(line.text, line.itemsData, lang) };
  }
  return line;
}

/** Líneas del chat con las partes resueltas con `lang` (nombres de objeto, textos `Im`). */
export function selectChatLines(
  state: SessionState,
  lang: LangData,
): readonly ChatLine[] {
  let perLang = cache.get(lang);
  if (perLang === undefined) {
    perLang = new WeakMap();
    cache.set(lang, perLang);
  }
  const memo = perLang;
  return state.chat.lines.map((line) => {
    const hit = memo.get(line);
    if (hit !== undefined) return hit;
    const resolved = resolveLine(line, lang);
    memo.set(line, resolved);
    return resolved;
  });
}
