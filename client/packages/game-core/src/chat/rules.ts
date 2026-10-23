/**
 * Reglas de envío del chat (sprint 23, T4). Puro. Reúne lo que el Flash comprueba antes de mandar
 * (`dofus/aks/Chat.as:9-88`) y lo que el servidor rechaza o descarta en silencio
 * (`02-game/src/game/GameClient.java:2252-2530`), para que la interfaz avise antes de enviar.
 */

import { out } from "@dc/protocol";

import type { ChatItemRef } from "./types";

/** `dofus.Constants.MAX_MESSAGE_LENGTH`. */
export const MAX_MESSAGE_LENGTH = 200;
/** `dofus.Constants.MAX_DATA_LENGTH`; si se pasa, `Chat.as:76-79` corta a `MAX - 1`. */
export const MAX_DATA_LENGTH = 1000;

/**
 * Antiflood del servidor por canal, en ms: `*` 500 (`GameClient.java:2279`), `^` 30000
 * (`:2318`), `!` 30000 (`:2473`), `:` 50000 (`:2385`), `?` 40000 (`:2426-2427`).
 */
export const GENERAL_ANTIFLOOD_MS = 500;

export const ANTIFLOOD_MS: Readonly<Record<string, number>> = Object.freeze({
  "*": GENERAL_ANTIFLOOD_MS,
  "^": 30_000,
  "!": 30_000,
  ":": 50_000,
  "?": 40_000,
});

/** Nivel máximo para hablar en `^` (Incarnam, `GameClient.java:2327`). */
export const INCARNAM_MAX_LEVEL = 150;

// Chat.as:25 (`|`); el game trocea por `ù` (`GameHandler.java:41-48`).
export const FORBIDDEN_CHARS = /[|ù]/g;

export interface OutgoingContext {
  /** Letra de canal (`*`, `$`, `%`, ...) o nombre del destinatario de un susurro. */
  channel: string;
  text: string;
  items: readonly ChatItemRef[];
  now: number;
  /** Último envío por canal (`ChatState.lastSendAt`). */
  lastSent: Readonly<Record<string, number>>;
  level: number;
  hasParty: boolean;
  hasGuild: boolean;
  aligned: boolean;
}

export type OutgoingFailure =
  | "empty"
  | "forbiddenChar"
  | "badItem"
  | "tooLong"
  | "levelTooHigh"
  | "noParty"
  | "noGuild"
  | "noAlignment"
  | "tooFast";

export type OutgoingResult =
  | { ok: true; line: string }
  | { ok: false; reason: OutgoingFailure; retryInMs?: number };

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
    const tag = `[${item.name.replace(FORBIDDEN_CHARS, "")}]`;
    const at = result.indexOf(tag);
    if (at === -1) continue;
    result = `${result.slice(0, at)}°${data.length}${result.slice(at + tag.length)}`;
    const effects = item.effects ?? "";
    data.push(`${item.templateId}!${effects === "" ? "." : effects}`);
  }
  return { text: result, data: data.join("!") };
}

function fail(reason: OutgoingFailure, retryInMs?: number): OutgoingResult {
  return retryInMs === undefined
    ? { ok: false, reason }
    : { ok: false, reason, retryInMs };
}

export function validateOutgoing(ctx: OutgoingContext): OutgoingResult {
  const { channel } = ctx;
  if (ctx.text.trim() === "") return fail("empty");
  if (/[|ù]/.test(ctx.text)) return fail("forbiddenChar");
  const linked = linkItems(ctx.text, ctx.items);
  if (linked === null) return fail("badItem");
  if (linked.text.length > MAX_MESSAGE_LENGTH) return fail("tooLong");

  if (channel === "^" && ctx.level > INCARNAM_MAX_LEVEL) {
    return fail("levelTooHigh");
  }
  if (channel === "$" && !ctx.hasParty) return fail("noParty");
  if (channel === "%" && !ctx.hasGuild) return fail("noGuild");
  if (channel === "!" && !ctx.aligned) return fail("noAlignment");

  const wait = ANTIFLOOD_MS[channel];
  const last = ctx.lastSent[channel];
  if (wait !== undefined && last !== undefined && ctx.now - last < wait) {
    return fail("tooFast", wait - (ctx.now - last));
  }

  const data =
    linked.data.length > MAX_DATA_LENGTH
      ? linked.data.slice(0, MAX_DATA_LENGTH - 1)
      : linked.data;
  return { ok: true, line: out.chat.say(channel, linked.text, data) };
}
