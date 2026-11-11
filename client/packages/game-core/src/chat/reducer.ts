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
import { emoteBubbleText, pushOverhead, wantsBubble } from "./overheads";
import { sanitizeServerHtml } from "./sanitize";
import { findPrivateKey, privateTab, tabForChannel } from "./tabs";
import type { ChatLangText, ChatLine, ChatLineKind } from "./types";

/** Máximo de líneas guardadas (solo memoria, sprint 23); las más antiguas se descartan. */
export const MAX_CHAT_LINES = 1000;
/** Máximo de líneas por conversación privada. */
export const MAX_PRIVATE_LINES = 200;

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

/** Línea informativa local con un texto del lang (sprint 52: respuesta de `whois`). */
export function pushInfoLangLine(
  state: SessionState,
  langText: ChatLangText,
  now: number,
): SessionState {
  const v = fillLangText(langText.fallback, langText, () => null);
  return {
    ...state,
    chat: push(state.chat, {
      at: now,
      channel: "",
      kind: "info",
      parts: [{ t: "text", v }],
      langText,
    }),
  };
}

/** Línea informativa local (canal de información), para avisos que el Flash pinta en el chat. */
export function pushInfoChatLine(
  state: SessionState,
  text: string,
  now: number,
): SessionState {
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

/**
 * Línea del gremio con un texto del lang (sprint 49: avisos de recaudador). Las partes guardadas
 * usan `fallback`; `selectChatLines` las rehace con el lang.
 */
export function pushGuildLangLine(
  state: SessionState,
  langText: ChatLangText,
  now: number,
): SessionState {
  const v = fillLangText(langText.fallback, langText, () => null);
  return {
    ...state,
    chat: push(state.chat, {
      at: now,
      channel: "%",
      kind: "guild",
      parts: [
        langText.link === undefined
          ? { t: "text", v }
          : { t: langText.link, v },
      ],
      langText,
    }),
  };
}

/** Rellena `%1..%n` de `template`; los recaudadores se nombran con `collectorName` o sus ids. */
export function fillLangText(
  template: string,
  langText: ChatLangText,
  collectorName: (first: number, last: number) => string | null,
  areaName: (id: number) => string | null = () => null,
): string {
  return template
    .replace(/%(\d+)/g, (whole, n: string) => {
      const p = langText.params[Number(n) - 1];
      if (p === undefined) return whole;
      if (typeof p === "object") {
        if ("area" in p) return areaName(p.area) ?? "?";
        const [first, last] = p.collector;
        return collectorName(first, last) ?? `${first},${last}`;
      }
      return String(p);
    })
    .replace(/<[^>]*>/g, "");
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

/** Mete la última línea de `chat` en la conversación privada de `name` (crea la clave si falta). */
function routePrivate(
  chat: ChatState,
  name: string,
  incoming: boolean,
): ChatState {
  const line = chat.lines[chat.lines.length - 1];
  if (line === undefined) return chat;
  const key = findPrivateKey(chat.privates, name) ?? name;
  const previous = chat.privates.get(key) ?? [];
  const list = [...previous, line];
  const privates = new Map(chat.privates);
  privates.set(
    key,
    list.length > MAX_PRIVATE_LINES
      ? list.slice(list.length - MAX_PRIVATE_LINES)
      : list,
  );
  return incoming
    ? { ...chat, privates, unread: bump(chat, privateTab(key)) }
    : { ...chat, privates };
}

function bump(chat: ChatState, tab: string): ReadonlyMap<string, number> {
  const unread = new Map(chat.unread);
  unread.set(tab, (unread.get(tab) ?? 0) + 1);
  return unread;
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
      // Sprint 47 (H36): el chat de un jugador ignorado no se enseña.
      if (state.social.ignored.includes(packet.senderName.toLowerCase())) {
        return state;
      }
      const c = classify(packet.channel, packet.text);
      let chat = push(state.chat, {
        at: now,
        channel: c.channel,
        kind: c.kind,
        senderId: packet.senderId,
        senderName: packet.senderName,
        // Texto crudo (con el marcador de emote o pensamiento) para re-trocear con el lang.
        text: packet.text,
        itemsData: packet.itemsData,
        parts: splitMessage(packet.text, packet.itemsData, EMPTY_LANG),
      });
      // `F` y `T` traen el nombre del otro jugador (`whisper.jsonl`): conversación privada.
      if (c.kind === "whisperFrom" || c.kind === "whisperTo") {
        chat = routePrivate(chat, packet.senderName, c.kind === "whisperFrom");
      } else if (c.kind === "message") {
        chat = { ...chat, unread: bump(chat, tabForChannel(c.channel)) };
      }
      // Sprint 51 (H57): bocadillo sobre quien habla, piensa o hace un emote en el canal del mapa
      // (`Chat.as:348-384`). El emote lleva su propio texto (`*Sonríe*`).
      if (
        packet.channel === "" &&
        c.kind !== "whisperFrom" &&
        wantsBubble(state, packet.senderId)
      ) {
        chat = pushOverhead(chat, {
          actorId: packet.senderId,
          kind: c.kind === "think" ? "think" : "say",
          text: c.kind === "emote" ? emoteBubbleText(packet.text) : c.text,
          itemsData: packet.itemsData,
        });
      }
      return { ...state, chat };
    }
    case "chat.smiley": {
      // `Chat.as:438-451`: fuera de pelea, la carita de un jugador ignorado no se enseña.
      const actor = state.actors.get(packet.actorId);
      const name =
        actor !== undefined && "name" in actor.wire ? actor.wire.name : null;
      if (
        state.fight === null &&
        name !== null &&
        state.social.ignored.includes(name.toLowerCase())
      ) {
        return state;
      }
      return {
        ...state,
        chat: pushOverhead(state.chat, {
          actorId: packet.actorId,
          kind: "smiley",
          smiley: packet.smiley,
        }),
      };
    }
    case "chat.error": {
      // Chat.as:199-215. Los textos son los del lang (`USER_NOT_CONNECTED`, etc.) en español.
      let chat = push(state.chat, {
        at: now,
        channel: "",
        kind: "error",
        senderName: packet.name,
        parts: [{ t: "text", v: chatErrorText(packet.code, packet.name) }],
      });
      // Si hay una conversación abierta con ese nombre, el aviso también va a ella.
      if (findPrivateKey(chat.privates, packet.name) !== undefined) {
        chat = routePrivate(chat, packet.name, false);
      }
      return { ...state, chat };
    }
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
