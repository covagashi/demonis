/**
 * Intenciones de chat (sprint 16, T1): `say` y `setChannel`.
 *
 * `say` reproduce el envío del Flash (`Chat.as:9-88`) y las reglas del servidor que el cliente
 * evita provocar (`02-game/src/game/GameClient.java:2252-2530`): espectador en general va a `#`,
 * sin susurro a uno mismo, sin `|` ni `ù`, `[Objeto]` a `°n`, tope de 200 caracteres y de 1000 en
 * los datos, canal activo y antiflood de 500 ms en `*`.
 */

import { out } from "@dc/protocol";

import { mergeChannels } from "../chat/reducer";
import type { ChatItemRef } from "../chat/types";
import type { Effect } from "../session/autoReplies";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type { IntentOutcome, SayIntent, SetChannelIntent } from "./types";

/** `dofus.Constants.MAX_MESSAGE_LENGTH`. */
export const MAX_MESSAGE_LENGTH = 200;
/** `dofus.Constants.MAX_DATA_LENGTH`; si se pasa, `Chat.as:76-79` corta a `MAX - 1`. */
export const MAX_DATA_LENGTH = 1000;
/** Antiflood del servidor en `*` (`GameClient.java:2279`). */
export const GENERAL_ANTIFLOOD_MS = 500;

/** Canales con letra propia; cualquier otro destino de más de un carácter es un nombre. */
const FIXED_CHANNELS = "*#$%!:?^@";
/** Letras de `cC` (`Player.java:738`, `:2445`). */
const CHANNEL_LETTERS = "*#%!pi$:?^@";
/** Estos canales no necesitan estar en la lista del personaje (`GameClient.java:2297-2319,2403-2411`). */
const ALWAYS_ON = "^@";

// Chat.as:25 (`|`); el game trocea por `ù` (`GameHandler.java:41-48`).
const FORBIDDEN = /[|ù]/g;

function isFixedChannel(channel: string): boolean {
  return channel.length === 1 && FIXED_CHANNELS.includes(channel);
}

/** `[Nombre]` por `°n` en orden y los datos `<id>!<efectos|.>` unidos por `!` (`Chat.as:52-72`). */
function linkItems(
  text: string,
  items: readonly ChatItemRef[],
): { text: string; data: string } | null {
  let result = text;
  const data: string[] = [];
  for (const item of items) {
    if (!Number.isSafeInteger(item.templateId) || item.templateId < 0) {
      return null;
    }
    const tag = `[${item.name.replace(FORBIDDEN, "")}]`;
    const at = result.indexOf(tag);
    if (at === -1) continue;
    result = `${result.slice(0, at)}°${data.length}${result.slice(at + tag.length)}`;
    const effects = item.effects ?? "";
    data.push(`${item.templateId}!${effects === "" ? "." : effects}`);
  }
  return { text: result, data: data.join("!") };
}

export function sayIntent(
  state: SessionState,
  intent: SayIntent,
  now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const { channel: wanted } = intent;
  if (
    typeof wanted !== "string" ||
    typeof intent.text !== "string" ||
    wanted.length === 0 ||
    (wanted.length === 1 && !isFixedChannel(wanted)) ||
    (wanted.length > 1 && /[|ù<>]/.test(wanted))
  ) {
    return refuse(state, "invalid");
  }
  const cleaned = intent.text.replace(FORBIDDEN, "");
  if (cleaned.trim() === "") return refuse(state, "invalid");
  const linked = linkItems(cleaned, intent.items ?? []);
  if (linked === null) return refuse(state, "invalid");
  if (linked.text.length > MAX_MESSAGE_LENGTH) return refuse(state, "tooLong");

  if (
    wanted.length > 1 &&
    wanted.toLowerCase() === state.character.name.toLowerCase()
  ) {
    return refuse(state, "selfWhisper");
  }
  // Chat.as:11-14: el espectador de una pelea habla en el canal de equipo.
  const channel =
    wanted === "*" && state.fight !== null && state.fight.spectator === true
      ? "#"
      : wanted;

  if (
    channel.length === 1 &&
    !ALWAYS_ON.includes(channel) &&
    !state.chat.channels.includes(channel)
  ) {
    return refuse(state, "channelOff");
  }
  const last = state.chat.lastSendAt["*"];
  if (
    channel === "*" &&
    last !== undefined &&
    now - last < GENERAL_ANTIFLOOD_MS
  ) {
    return refuse(state, "tooFast");
  }

  const data =
    linked.data.length > MAX_DATA_LENGTH
      ? linked.data.slice(0, MAX_DATA_LENGTH - 1)
      : linked.data;
  const effects: Effect[] = [
    { type: "send", line: out.chat.say(channel, linked.text, data) },
  ];
  return {
    result: { ok: true },
    state:
      channel === "*"
        ? {
            ...state,
            chat: {
              ...state.chat,
              lastSendAt: { ...state.chat.lastSendAt, "*": now },
            },
          }
        : state,
    effects,
  };
}

/**
 * Un `cC` por letra (`GameClient.java:2820-2830` solo lee `charAt(3)`). El servidor confirma con el
 * mismo `cC` (`chat/channels.jsonl`), que el reducer absorbe sin cambios.
 */
export function setChannelIntent(
  state: SessionState,
  intent: SetChannelIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const letters = typeof intent.letter === "string" ? [...intent.letter] : [];
  if (
    letters.length === 0 ||
    letters.some((l) => !CHANNEL_LETTERS.includes(l))
  ) {
    return refuse(state, "invalid");
  }
  const channels = mergeChannels(
    state.chat.channels,
    letters.join(""),
    intent.on,
  );
  return {
    result: { ok: true },
    state: { ...state, chat: { ...state.chat, channels } },
    effects: letters.map((l) => ({
      type: "send" as const,
      line: out.chat.channel(l, intent.on),
    })),
  };
}
