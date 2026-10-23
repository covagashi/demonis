/**
 * Enlaces del chat (sprint 23 T6). `parseChatLinks` trocea un texto en segmentos de texto,
 * posiciones `[x,y]` (enteros con signo, espacio opcional tras la coma, hasta `MAX_POS_REPLACE`
 * como `splitMessage`) y nombres de jugador. Los nombres no se detectan por patrón (cualquier
 * palabra podría serlo): se pasa la lista de nombres conocidos (miembros del grupo, amigos,
 * gremio, actores del mapa) y se enlazan las apariciones exactas, sensibles a mayúsculas, que no
 * estén pegadas a otras letras o dígitos; gana el nombre más largo.
 */

import { MAX_POS_REPLACE } from "./inline";

export type ChatLinkSegment =
  | { t: "text"; v: string }
  | { t: "pos"; x: number; y: number }
  | { t: "player"; name: string };

const POS_RE = /\[(-?\d+), ?(-?\d+)\]/g;
const WORD = /[\p{L}\p{N}_-]/u;

function playerSegments(
  text: string,
  names: readonly string[],
  out: ChatLinkSegment[],
): void {
  let pending = "";
  let i = 0;
  while (i < text.length) {
    const prev = i > 0 ? (text[i - 1] ?? "") : "";
    let hit: string | null = null;
    if (prev === "" || !WORD.test(prev)) {
      for (const name of names) {
        if (!text.startsWith(name, i)) continue;
        const next = text[i + name.length] ?? "";
        if (next === "" || !WORD.test(next)) {
          hit = name;
          break;
        }
      }
    }
    if (hit === null) {
      pending += text[i];
      i += 1;
    } else {
      if (pending !== "") out.push({ t: "text", v: pending });
      pending = "";
      out.push({ t: "player", name: hit });
      i += hit.length;
    }
  }
  if (pending !== "") out.push({ t: "text", v: pending });
}

export function parseChatLinks(
  text: string,
  knownNames: Iterable<string> = [],
): ChatLinkSegment[] {
  const names = [...new Set(knownNames)]
    .filter((n) => n !== "")
    .sort((a, b) => b.length - a.length);
  const segments: ChatLinkSegment[] = [];
  const plain = (chunk: string): void => {
    if (chunk === "") return;
    if (names.length === 0) segments.push({ t: "text", v: chunk });
    else playerSegments(chunk, names, segments);
  };
  let at = 0;
  let count = 0;
  for (const m of text.matchAll(POS_RE)) {
    if (count >= MAX_POS_REPLACE) break;
    count += 1;
    plain(text.slice(at, m.index));
    segments.push({ t: "pos", x: Number(m[1]), y: Number(m[2]) });
    at = m.index + m[0].length;
  }
  plain(text.slice(at));
  return segments;
}
