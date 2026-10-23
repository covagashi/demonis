/**
 * Saneado del HTML del `cs` (sprint 16, T2). Tokenizador propio (`game-core` no tiene DOM): solo
 * reconoce `<font color='#RRGGBB'>`, `<b>`, `<i>`, `<u>` y `<br>`; el resto de etiquetas se
 * descarta conservando su texto. Nunca devuelve HTML: el color y el formato son datos.
 */

import type { ChatPart } from "./types";

type TextPart = Extract<ChatPart, { t: "text" }>;

const ENTITIES: Readonly<Record<string, string>> = {
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
};

function decode(text: string): string {
  return text.replace(/&(?:lt|gt|amp|quot|#39);/g, (m) => ENTITIES[m] ?? m);
}

const COLOR = /^#[0-9a-fA-F]{6}$/;

/** Valor del atributo `color` de `<font ...>`, entre comillas simples o dobles, o `null`. */
function fontColor(attrs: string): string | null {
  const m = /\bcolor\s*=\s*(?:'([^']*)'|"([^"]*)")/i.exec(attrs);
  const value = m?.[1] ?? m?.[2] ?? "";
  return COLOR.test(value) ? value.toUpperCase() : null;
}

export function sanitizeServerHtml(html: string): ChatPart[] {
  const parts: TextPart[] = [];
  // Pilas de formato abiertas; un cierre sin apertura se ignora.
  const colors: (string | null)[] = [];
  let bold = 0;
  let italic = 0;
  let underline = 0;

  const emit = (raw: string): void => {
    if (raw === "") return;
    const v = decode(raw);
    const color = [...colors].reverse().find((c) => c !== null) ?? undefined;
    const part: TextPart = { t: "text", v };
    if (color !== undefined) part.color = color;
    if (bold > 0) part.bold = true;
    if (italic > 0) part.italic = true;
    if (underline > 0) part.underline = true;
    const last = parts[parts.length - 1];
    if (
      last !== undefined &&
      last.color === part.color &&
      last.bold === part.bold &&
      last.italic === part.italic &&
      last.underline === part.underline
    ) {
      last.v += v;
    } else {
      parts.push(part);
    }
  };

  const tag = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^<>]*)>/g;
  let at = 0;
  for (let m = tag.exec(html); m !== null; m = tag.exec(html)) {
    emit(html.slice(at, m.index));
    at = m.index + m[0].length;
    const closing = m[1] === "/";
    const name = (m[2] ?? "").toLowerCase();
    if (name === "br") {
      if (!closing) emit("\n");
    } else if (name === "b") {
      bold = Math.max(0, bold + (closing ? -1 : 1));
    } else if (name === "i") {
      italic = Math.max(0, italic + (closing ? -1 : 1));
    } else if (name === "u") {
      underline = Math.max(0, underline + (closing ? -1 : 1));
    } else if (name === "font") {
      if (closing) colors.pop();
      else colors.push(fontColor(m[3] ?? ""));
    }
  }
  // Un `<` suelto sin cierre queda como texto (el servidor ya quitó `<` y `>` del chat de jugadores).
  emit(html.slice(at));
  return parts;
}
