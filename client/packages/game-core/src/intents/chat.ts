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
import {
  ANTIFLOOD_MS,
  FORBIDDEN_CHARS,
  type OutgoingFailure,
  validateOutgoing,
} from "../chat/rules";
import { findPrivateKey, markChatTabRead, privateTab } from "../chat/tabs";
import type { Effect } from "../session/autoReplies";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  ClosePrivateChatIntent,
  IntentFailure,
  IntentOutcome,
  ReadChatTabIntent,
  SayIntent,
  SetChannelIntent,
  ToggleChannelIntent,
  WhisperIntent,
} from "./types";

/** Canales con letra propia; cualquier otro destino de más de un carácter es un nombre. */
const FIXED_CHANNELS = "*#$%!:?^@";
/** Letras de `cC` (`Player.java:738`, `:2445`). */
const CHANNEL_LETTERS = "*#%!pi$:?^@";
/** Estos canales no necesitan estar en la lista del personaje (`GameClient.java:2297-2319,2403-2411`). */
const ALWAYS_ON = "^@";

function isFixedChannel(channel: string): boolean {
  return channel.length === 1 && FIXED_CHANNELS.includes(channel);
}

/** Pertenencia a gremio (`state.social.guild`, sprint 23 T3/T5). */
function hasGuild(state: SessionState): boolean {
  return state.social.guild !== null;
}

/** Alineación distinta de neutral (`GameClient.java:2467`, `get_align() == 0`). */
function isAligned(state: SessionState): boolean {
  return (state.stats?.alignment.id ?? 0) !== 0;
}

const REASONS: Readonly<Record<OutgoingFailure, IntentFailure>> = {
  empty: "invalid",
  forbiddenChar: "invalid",
  badItem: "invalid",
  tooLong: "tooLong",
  levelTooHigh: "levelTooHigh",
  noParty: "noParty",
  noGuild: "noGuild",
  noAlignment: "noAlignment",
  tooFast: "tooFast",
};

/** Validación común de `say` y `whisper` (`chat/rules.ts`); `channel` ya es el destino final. */
function send(
  state: SessionState,
  channel: string,
  rawText: string,
  items: SayIntent["items"],
  now: number,
): IntentOutcome {
  if (state.character === null) return refuse(state, "phase");
  // Chat.as:25 quita `|` y `ù` antes de enviar; `validateOutgoing` rechaza lo que quede.
  const checked = validateOutgoing({
    channel,
    text: rawText.replace(FORBIDDEN_CHARS, ""),
    items: items ?? [],
    now,
    lastSent: state.chat.lastSendAt,
    level: state.character.level,
    // Una invitación pendiente crea `party` sin jefe: eso no es tener grupo.
    hasParty: state.party !== null && state.party.leaderId !== null,
    hasGuild: hasGuild(state),
    aligned: isAligned(state),
  });
  if (!checked.ok) return refuse(state, REASONS[checked.reason]);
  const effects: Effect[] = [{ type: "send", line: checked.line }];
  const timed = ANTIFLOOD_MS[channel] !== undefined;
  return {
    result: { ok: true },
    state: timed
      ? {
          ...state,
          chat: {
            ...state.chat,
            lastSendAt: { ...state.chat.lastSendAt, [channel]: now },
          },
        }
      : state,
    effects,
  };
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
  // Chat.as:25: el texto sin `|` ni `ù` debe tener contenido.
  if (intent.text.replace(FORBIDDEN_CHARS, "").trim() === "") {
    return refuse(state, "invalid");
  }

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
  const sent = send(state, channel, intent.text, intent.items, now);
  // Un susurro por `say` (destino de más de una letra) también abre la conversación.
  return sent.result.ok && channel.length > 1
    ? { ...sent, state: openPrivate(sent.state, channel) }
    : sent;
}

/** Abre (vacía) la conversación privada con `name` si aún no existe. */
function openPrivate(state: SessionState, name: string): SessionState {
  if (findPrivateKey(state.chat.privates, name) !== undefined) return state;
  const privates = new Map(state.chat.privates);
  privates.set(name, []);
  return { ...state, chat: { ...state.chat, privates } };
}

/** `BM<nombre>|<texto>|`; abre la conversación privada en el estado (`Chat.as:9-88`). */
export function whisperIntent(
  state: SessionState,
  intent: WhisperIntent,
  now: number,
): IntentOutcome {
  if (typeof intent.name !== "string" || typeof intent.text !== "string") {
    return refuse(state, "invalid");
  }
  return sayIntent(
    state,
    { type: "say", channel: intent.name.trim(), text: intent.text },
    now,
  );
}

/** Intención local, sin envío: marca una pestaña como leída. */
export function readChatTabIntent(
  state: SessionState,
  intent: ReadChatTabIntent,
  _now: number,
): IntentOutcome {
  return {
    result: { ok: true },
    state: { ...state, chat: markChatTabRead(state.chat, intent.tab) },
    effects: [],
  };
}

/** Intención local, sin envío: cierra la conversación privada y descarta sus no leídos. */
export function closePrivateChatIntent(
  state: SessionState,
  intent: ClosePrivateChatIntent,
  _now: number,
): IntentOutcome {
  const key =
    typeof intent.name === "string"
      ? findPrivateKey(state.chat.privates, intent.name)
      : undefined;
  if (key === undefined) return refuse(state, "invalid");
  const privates = new Map(state.chat.privates);
  privates.delete(key);
  const unread = new Map(state.chat.unread);
  unread.delete(privateTab(key));
  return {
    result: { ok: true },
    state: { ...state, chat: { ...state.chat, privates, unread } },
    effects: [],
  };
}

/**
 * Un `cC` por letra (`GameClient.java:2820-2830` solo lee `charAt(3)`). El servidor confirma con el
 * mismo `cC` (`chat/channels.jsonl`), que el reducer absorbe sin cambios.
 */
export function setChannelIntent(
  state: SessionState,
  intent: SetChannelIntent | ToggleChannelIntent,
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
