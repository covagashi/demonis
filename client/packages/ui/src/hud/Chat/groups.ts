/**
 * Grupos de filtro y canales del chat (sprint 16, T5). Grupos según las claves lang `CHAT_TYPE0..10`;
 * la correspondencia con las letras de `cC` es INFERIDA (ver `docs/backlog.md`, «Filtros del chat
 * sin oráculo»). Los grupos sin letra (errores y eventos) son solo locales.
 */

import type { ChatLine } from "@dc/game-core";

export type ChatGroupId =
  | "info"
  | "error"
  | "general"
  | "private"
  | "guild"
  | "pvp"
  | "recruitment"
  | "trade"
  | "meetic"
  | "events";

export interface ChatGroup {
  id: ChatGroupId;
  /** Letras de `cC` del grupo; vacío si es solo local. */
  letters: string;
  /** Nombre de la variable CSS de su color. */
  color: string;
}

export const CHAT_GROUPS: readonly ChatGroup[] = [
  { id: "info", letters: "i", color: "--c-chat-info" },
  { id: "error", letters: "", color: "--c-chat-error" },
  { id: "general", letters: "*", color: "--c-chat-message" },
  { id: "private", letters: "p$#", color: "--c-chat-whisper" },
  { id: "guild", letters: "%", color: "--c-chat-guild" },
  { id: "pvp", letters: "!", color: "--c-chat-pvp" },
  { id: "recruitment", letters: "?", color: "--c-chat-recruitment" },
  { id: "trade", letters: ":", color: "--c-chat-trade" },
  { id: "meetic", letters: "^", color: "--c-chat-meetic" },
  { id: "events", letters: "", color: "--c-chat-events" },
];

/** Canal de la entrada: letra del comando (`/s`), destino de `BM` y color. */
export interface ChatChannel {
  letter: string;
  dest: string;
  color: string;
  /** Solo se ofrece en el menú a administradores. */
  admin?: boolean;
}

export const CHAT_CHANNELS: readonly ChatChannel[] = [
  { letter: "s", dest: "*", color: "--c-chat-message" },
  { letter: "p", dest: "$", color: "--c-chat-party" },
  { letter: "g", dest: "%", color: "--c-chat-guild" },
  { letter: "a", dest: "!", color: "--c-chat-pvp" },
  { letter: "r", dest: "?", color: "--c-chat-recruitment" },
  { letter: "b", dest: ":", color: "--c-chat-trade" },
  { letter: "i", dest: "^", color: "--c-chat-meetic" },
  { letter: "t", dest: "#", color: "--c-chat-whisper" },
  { letter: "q", dest: "@", color: "--c-chat-admin", admin: true },
];

/** Las líneas locales (error de envío) llevan id negativo y no dependen de los filtros. */
export function isLocalLine(line: ChatLine): boolean {
  return line.id < 0;
}

/** Grupo de filtro de una línea. */
export function lineGroup(line: ChatLine): ChatGroupId {
  switch (line.kind) {
    case "info":
    case "server":
    case "fight":
      return "info";
    case "error":
      return "error";
    case "pvp":
      return "pvp";
    case "guild":
      return "guild";
    case "event":
      return "events";
    case "whisperFrom":
    case "whisperTo":
      return "private";
    default:
      break;
  }
  switch (line.channel) {
    case "#":
    case "$":
    case "F":
    case "T":
      return "private";
    case "%":
      return "guild";
    case "!":
      return "pvp";
    case "?":
      return "recruitment";
    case ":":
      return "trade";
    case "^":
      return "meetic";
    case "e":
      return "events";
    default:
      return "general";
  }
}

/** Variable CSS del color de una línea (`dofus.Constants`). */
export function lineColor(line: ChatLine): string {
  if (line.kind === "emote") return "--c-chat-emote";
  if (line.kind === "think") return "--c-chat-think";
  if (line.channel === "$") return "--c-chat-party";
  if (line.channel === "@") return "--c-chat-admin";
  const id = lineGroup(line);
  const color = CHAT_GROUPS.find((g) => g.id === id)?.color;
  return color ?? "--c-chat-message";
}

/**
 * Color de texto del servidor aclarado hacia el blanco para leerse sobre el cristal oscuro del chat
 * (sprint 54, T5): los tonos de `dofus.Constants` están pensados para pergamino.
 */
export function onGlass(color: string): string {
  return `color-mix(in srgb, ${color} 40%, var(--c-white))`;
}

/** Rareza de Demonis a partir del pseudo-efecto `f186#<64..67>` (D §3.15); `null` si no trae. */
export function itemRarity(
  effects: string,
): "common" | "rare" | "epic" | "legendary" | null {
  const m = /(?:^|,)f186#([0-9a-f]+)#/i.exec(effects);
  if (m === null) return null;
  switch (Number.parseInt(m[1] ?? "", 16) - 0x64) {
    case 0:
      return "common";
    case 1:
      return "rare";
    case 2:
      return "epic";
    case 3:
      return "legendary";
    default:
      return null;
  }
}
