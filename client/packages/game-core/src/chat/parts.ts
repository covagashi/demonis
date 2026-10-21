import type { ChatPart } from "./types";

/**
 * Texto de red a partes. T1: una sola parte `text`; T2 lo sustituye por el troceo real (objetos
 * `°n` con `itemsData`, posiciones `[x,y]`).
 */
export function chatParts(text: string, _itemsData: string): ChatPart[] {
  return [{ t: "text", v: text }];
}
