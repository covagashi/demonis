/**
 * Filtro de palabras del chat de la app (sprint 51, H46): `chat.censorship` con el diccionario
 * `CSR` del lang (`censorDictionary`). Lo usan las líneas del chat y los bocadillos.
 */

import {
  type ChatLine,
  type ChatPart,
  censorDictionary,
  censorText,
  type LangData,
} from "@dc/game-core";
import { useSetting } from "@dc/ui";
import { useMemo } from "react";

/** `(texto) => texto filtrado`, o `null` con la opción apagada o sin diccionario en el lang. */
export function useCensor(lang: LangData): ((text: string) => string) | null {
  const on = useSetting("chat.censorship");
  return useMemo(() => {
    if (!on) return null;
    const dict = censorDictionary(lang);
    return dict === null ? null : (text: string) => censorText(text, dict);
  }, [on, lang]);
}

const censoredLines = new WeakMap<ChatLine, ChatLine>();

function censorPart(
  part: ChatPart,
  censor: (text: string) => string,
): ChatPart {
  switch (part.t) {
    case "text":
    case "emote":
    case "think":
      return { ...part, v: censor(part.v) };
    default:
      return part;
  }
}

/**
 * Las líneas con las palabras de los jugadores tapadas (`getLinkMessage` filtra el mensaje de
 * cada canal, `Chat.as:403-407`); las del servidor y las locales no se tocan.
 */
export function censorLines(
  lines: readonly ChatLine[],
  censor: ((text: string) => string) | null,
): readonly ChatLine[] {
  if (censor === null) return lines;
  return lines.map((line) => {
    if (line.senderId === undefined || line.kind === "error") return line;
    const hit = censoredLines.get(line);
    if (hit !== undefined) return hit;
    const next = {
      ...line,
      parts: line.parts.map((p) => censorPart(p, censor)),
    };
    censoredLines.set(line, next);
    return next;
  });
}
