/**
 * Registro de mensajes de pelea de la app (sprint 18, T5; `docs/fight-ui.md` §7 y desviación 7).
 * Por sesión guarda las líneas `kind: "fight"` de `fightLogLines` de los eventos con `seq` mayor que
 * el último visto de esa pelea (`fightKey`) y los avisos de las intenciones rechazadas, cada una con
 * un `id` propio en un rango que no choca con el del reducer del chat. `ChatPanel` recibe la mezcla
 * con `selectChatLines` por `at` (`mergeChatLines`). Sobrevive al fin de la pelea. `eventsToo = false` (`combat.chatFightInfo` apagado) deja solo los
 * avisos de rechazo de intenciones.
 */

import {
  type ChatLine,
  fightLogLines,
  type LangData,
  MAX_CHAT_LINES,
  type SessionState,
} from "@dc/game-core";
import { useSyncExternalStore } from "react";

/** Primer id de las líneas del registro (los del reducer empiezan en 1 y no llegan aquí). */
export const FIGHT_LOG_ID_BASE = 1_000_000_000;

interface SessionLog {
  lines: readonly ChatLine[];
  /** Solo los avisos de rechazo (sin los mensajes de eventos): `combat.chatFightInfo` apagado. */
  notices: readonly ChatLine[];
  /** Último `seq` registrado por `fightKey`. */
  seen: Map<string, number>;
}

const logs = new Map<string, SessionLog>();
const listeners = new Set<() => void>();
let nextId = FIGHT_LOG_ID_BASE;
const EMPTY: readonly ChatLine[] = [];

function emit(): void {
  for (const listener of [...listeners]) listener();
}

function logOf(sessionId: string): SessionLog {
  let log = logs.get(sessionId);
  if (log === undefined) {
    log = { lines: EMPTY, notices: EMPTY, seen: new Map() };
    logs.set(sessionId, log);
  }
  return log;
}

function append(
  log: SessionLog,
  added: readonly Omit<ChatLine, "id">[],
  notice = false,
): void {
  if (added.length === 0) return;
  const lines = [...log.lines];
  const fresh: ChatLine[] = [];
  for (const line of added) {
    const withId = { ...line, id: nextId++ };
    lines.push(withId);
    fresh.push(withId);
  }
  log.lines =
    lines.length > MAX_CHAT_LINES ? lines.slice(-MAX_CHAT_LINES) : lines;
  if (notice) {
    const kept = [...log.notices, ...fresh];
    log.notices =
      kept.length > MAX_CHAT_LINES ? kept.slice(-MAX_CHAT_LINES) : kept;
  }
}

/**
 * Registra las líneas de los eventos de pelea nuevos de `state`. Idempotente: llamarlo con el mismo
 * estado no añade nada. Devuelve `true` si añadió algo.
 */
export function recordFightLog(state: SessionState, lang: LangData): boolean {
  const fight = state.fight;
  if (fight === null) return false;
  const log = logOf(state.sessionId);
  const last = log.seen.get(fight.fightKey) ?? 0;
  if (fight.eventSeq <= last) return false;
  const fresh = fight.events.filter((e) => e.seq > last);
  log.seen.set(fight.fightKey, fight.eventSeq);
  const before = log.lines.length;
  append(log, fightLogLines(fresh, state, lang));
  if (log.lines.length === before && fresh.length === 0) return false;
  emit();
  return true;
}

/** Aviso de pelea en español (rechazo de una intención) en el chat de la sesión. */
export function pushFightNotice(
  sessionId: string,
  text: string,
  at: number,
): void {
  append(
    logOf(sessionId),
    [{ at, channel: "i", kind: "fight", parts: [{ t: "text", v: text }] }],
    true,
  );
  emit();
}

export function fightLogOf(
  sessionId: string,
  eventsToo = true,
): readonly ChatLine[] {
  const log = logs.get(sessionId);
  return (eventsToo ? log?.lines : log?.notices) ?? EMPTY;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Líneas del registro de la sesión (misma identidad mientras no cambien). */
export function useFightLog(
  sessionId: string | null,
  eventsToo = true,
): readonly ChatLine[] {
  return useSyncExternalStore(
    subscribe,
    () => (sessionId === null ? EMPTY : fightLogOf(sessionId, eventsToo)),
    () => EMPTY,
  );
}

const merged = new WeakMap<
  readonly ChatLine[],
  WeakMap<readonly ChatLine[], readonly ChatLine[]>
>();

/**
 * Mezcla las líneas del chat con las del registro por `at` (estable: a igual `at`, primero las del
 * chat) y se queda con las `MAX_CHAT_LINES` últimas. Memoizada por identidad de las dos listas.
 */
export function mergeChatLines(
  chat: readonly ChatLine[],
  fight: readonly ChatLine[],
): readonly ChatLine[] {
  if (fight.length === 0) return chat;
  const hit = merged.get(chat)?.get(fight);
  if (hit !== undefined) return hit;
  const out: ChatLine[] = [];
  let i = 0;
  let j = 0;
  while (i < chat.length || j < fight.length) {
    const a = chat[i];
    const b = fight[j];
    if (b === undefined || (a !== undefined && a.at <= b.at)) {
      out.push(a as ChatLine);
      i++;
    } else {
      out.push(b);
      j++;
    }
  }
  const result = out.length > MAX_CHAT_LINES ? out.slice(-MAX_CHAT_LINES) : out;
  let inner = merged.get(chat);
  if (inner === undefined) {
    inner = new WeakMap();
    merged.set(chat, inner);
  }
  inner.set(fight, result);
  return result;
}

/** Solo para pruebas: vacía el registro. */
export function resetFightLog(): void {
  logs.clear();
  nextId = FIGHT_LOG_ID_BASE;
  emit();
}
