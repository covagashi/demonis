/**
 * Reducer del chat (sprint 16, T1): `cMK`, `cME`, `cs` y `cC`. Puro: no lee reloj ni muta.
 * `Im` genera líneas con la entrada guardada; `M` es una línea informativa e `IC` guarda la brújula. El reducer no
 * tiene el lang: las partes que guarda son provisionales y `selectChatLines` (`model.ts`) las
 * rehace con él.
 */

import type { ChatPacket } from "@dc/protocol";
import { EMPTY_LANG } from "../lang/types";
import type { ChatState, SessionState } from "../state/types";
import { connectLineText, isConnectInfo } from "./friendConnect";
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

/** Texto de un `cME<código><nombre>` (`Chat.as:199-215`). */
function chatErrorText(code: string, name: string): string {
  switch (code) {
    case "f":
      return `${name} no está conectado`;
    case "S":
      return "Sintaxis incorrecta: /w <nombre> <mensaje>";
    case "e":
      return `${name} no está conectado, pero se intenta enviar el mensaje externo`;
    case "n":
      return `${name} no está conectado y el mensaje externo no se pudo entregar`;
    default:
      return `No se pudo enviar el mensaje a ${name}`;
  }
}

/** Mensajes `M1<id>` conocidos; `M10` es el antiflood del general (500 ms). */
const SERVER_MESSAGES: Readonly<Record<string, string>> = {
  "10": "Espera un momento antes de volver a escribir",
};

function genericServerText(head: string): string {
  return `Mensaje del servidor (M${head})`;
}

/** Añade `line` (sin `id`) con el siguiente id y respeta el tope. */
/**
 * Línea local de pelea en el chat (`kind: "fight"`, canal `"i"`, como las del registro de la app,
 * `docs/fight-ui.md` §7) para avisos del servidor que no son eventos de pelea (`GICe`).
 */
export function pushFightChatLine(
  state: SessionState,
  text: string,
  now: number,
): SessionState {
  return {
    ...state,
    chat: push(state.chat, {
      at: now,
      channel: "i",
      kind: "fight",
      parts: [{ t: "text", v: text }],
    }),
  };
}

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
      // Chat.as:199-215. Los textos son los del lang (`USER_NOT_CONNECTED`, etc.) en español.
      return {
        ...state,
        chat: push(state.chat, {
          at: now,
          channel: "",
          kind: "error",
          senderName: packet.name,
          parts: [{ t: "text", v: chatErrorText(packet.code, packet.name) }],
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
        if (isConnectInfo(info)) {
          // Aviso de conexión de un amigo (sprint 23 T3): evento sin HTML, canal `e`.
          chat = push(chat, {
            at: now,
            channel: "e",
            kind: "event",
            parts: [{ t: "text", v: connectLineText(info) }],
          });
          continue;
        }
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
    case "info.server": {
      // `M1<id>` (SocketManager.java:2672) y `M145|<texto>` (:2212): texto libre tras la barra.
      const bar = packet.raw.indexOf("|");
      const head = bar === -1 ? packet.raw : packet.raw.slice(0, bar);
      const free = bar === -1 ? "" : packet.raw.slice(bar + 1);
      const text =
        free !== "" ? free : (SERVER_MESSAGES[head] ?? genericServerText(head));
      return {
        ...state,
        chat: push(state.chat, {
          at: now,
          channel: "",
          kind: "info",
          parts: [{ t: "text", v: text }],
        }),
      };
    }
    case "info.compass": {
      // SocketManager.java:2379-2396: `IC<x>|<y>` pone la brújula y `IC|` la quita.
      if ("clear" in packet) {
        const { compass: _gone, ...chat } = state.chat;
        return { ...state, chat };
      }
      const compass = { x: packet.x, y: packet.y };
      return { ...state, chat: { ...state.chat, compass } };
    }
    default:
      return state;
  }
}
