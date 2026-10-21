/**
 * Reducer del chat (sprint 16, T1): `cMK`, `cME`, `cs` y `cC`. Puro: no lee reloj ni muta.
 * `Im` genera líneas con la entrada guardada; `M` e `IC` no pasan por aquí (T4). El reducer no
 * tiene el lang: las partes que guarda son provisionales y `selectChatLines` (`model.ts`) las
 * rehace con él.
 */

import type { ChatPacket } from "@dc/protocol";
import { EMPTY_LANG } from "../lang/types";
import type { ChatState, SessionState } from "../state/types";
import { resolveInfo, splitMessage } from "./inline";
import { sanitizeServerHtml } from "./serverHtml";
import type { ChatLine, ChatLineKind } from "./types";

/** Máximo de líneas guardadas; las más antiguas se descartan. */
export const MAX_CHAT_LINES = 500;

const THINK = "!THINK!";

const INFO_KINDS = [
  "info",
  "error",
  "pvp",
  "guild",
] as const satisfies readonly ChatLineKind[];

/** Añade `line` (sin `id`) con el siguiente id y respeta el tope. */
function push(chat: ChatState, line: Omit<ChatLine, "id">): ChatState {
  const last = chat.lines[chat.lines.length - 1];
  const next: ChatLine = { ...line, id: last === undefined ? 0 : last.id + 1 };
  const lines = [...chat.lines, next];
  return {
    ...chat,
    lines:
      lines.length > MAX_CHAT_LINES
        ? lines.slice(lines.length - MAX_CHAT_LINES)
        : lines,
  };
}

function classify(
  channel: string,
  text: string,
): { kind: ChatLineKind; channel: string; text: string } {
  if (channel === "F") return { kind: "whisperFrom", channel, text };
  if (channel === "T") return { kind: "whisperTo", channel, text };
  if (channel !== "") return { kind: "message", channel, text };
  if (text.startsWith(THINK)) {
    return { kind: "think", channel: "*", text: text.slice(THINK.length) };
  }
  if (text.length >= 2 && text.startsWith("*") && text.endsWith("*")) {
    return { kind: "emote", channel: "*", text: text.slice(1, -1) };
  }
  return { kind: "message", channel: "*", text };
}

/** `channels` con las letras de `letters` añadidas (`on`) o quitadas, sin repetir. */
export function mergeChannels(
  channels: string,
  letters: string,
  on: boolean,
): string {
  const set = [...letters];
  if (on) {
    let result = channels;
    for (const c of set) if (!result.includes(c)) result += c;
    return result;
  }
  return [...channels].filter((c) => !set.includes(c)).join("");
}

export function reduceChat(
  state: SessionState,
  packet: ChatPacket,
  now: number,
): SessionState {
  switch (packet.kind) {
    case "chat.message": {
      const c = classify(packet.channel, packet.text);
      return {
        ...state,
        chat: push(state.chat, {
          at: now,
          channel: c.channel,
          kind: c.kind,
          senderId: packet.senderId,
          senderName: packet.senderName,
          // Texto crudo (con el marcador de emote o pensamiento) para re-trocear con el lang.
          text: packet.text,
          itemsData: packet.itemsData,
          parts: splitMessage(packet.text, packet.itemsData, EMPTY_LANG),
        }),
      };
    }
    case "chat.error":
      // Texto provisional (el nombre) hasta que T2 lo resuelva con el lang; ver docs/backlog.md.
      return {
        ...state,
        chat: push(state.chat, {
          at: now,
          channel: "",
          kind: "error",
          senderName: packet.name,
          parts: [{ t: "text", v: packet.name }],
        }),
      };
    case "chat.server":
      return {
        ...state,
        chat: push(state.chat, {
          at: now,
          channel: "",
          kind: "server",
          parts: sanitizeServerHtml(packet.html),
        }),
      };
    case "info.message": {
      let chat = state.chat;
      for (const info of packet.entries) {
        chat = push(chat, {
          at: now,
          channel: "",
          kind: INFO_KINDS[info.type] ?? "info",
          info,
          parts: resolveInfo(info, EMPTY_LANG),
        });
      }
      return { ...state, chat };
    }
    case "chat.channels": {
      const channels = mergeChannels(
        state.chat.channels,
        packet.letters,
        packet.on,
      );
      if (channels === state.chat.channels) return state;
      return { ...state, chat: { ...state.chat, channels } };
    }
    default:
      return state;
  }
}
