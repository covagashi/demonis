/**
 * Esperas sobre el `BotLog`, sin `sleep` fijos. Buscan desde `since` (por defecto la marca
 * actual, es decir, solo lo que llegue desde la llamada) entre las entradas existentes y las
 * nuevas. Al vencer el plazo rechazan con las 20 últimas líneas de la sesión, ya anonimizadas.
 */

import {
  type Clock,
  type LinkStatus,
  type SessionId,
  systemClock,
} from "@dc/game-core";
import {
  anonymizeRecord,
  DEFAULT_PARSE_CONTEXT,
  type FixtureRecord,
  parseServer,
  type ServerPacket,
} from "@dc/protocol";

import type { BotLog, LogEntry } from "./recordingTransport";

export interface WaitOptions {
  /** 10 000 por defecto. */
  timeoutMs?: number;
  /** Marca (`log.mark()`) desde la que buscar; por defecto la actual. */
  since?: number;
  /** Reloj de los plazos; `systemClock` por defecto. */
  clock?: Clock;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DUMP_LINES = 20;

/** Últimas líneas de la sesión (entradas y salidas), anonimizadas, para los errores. */
export function lastLines(
  log: BotLog,
  sessionId: SessionId,
  count = DUMP_LINES,
): string[] {
  const lines: string[] = [];
  for (const entry of log.entries) {
    if (entry.sessionId !== sessionId || entry.kind !== "line") continue;
    const record: FixtureRecord = {
      t: entry.t,
      dir: entry.dir,
      s: entry.sessionId,
      line: entry.line,
    };
    const safe = anonymizeRecord(record);
    lines.push(`${entry.dir === "in" ? "<-" : "->"} ${safe.line}`);
  }
  return lines.slice(-count);
}

function describeTimeout(
  what: string,
  log: BotLog,
  sessionId: SessionId,
  timeoutMs: number,
): Error {
  const dump = lastLines(log, sessionId);
  return new Error(
    `${what}: timeout (${timeoutMs} ms) en la sesión ${sessionId}; últimas ${dump.length} líneas:\n${dump.join("\n")}`,
  );
}

/**
 * Motor común: `test` recibe cada entrada (existente o nueva) y devuelve un resultado o
 * `undefined`. `failOnClose`: una entrada `closed` NUEVA de la sesión rechaza la espera.
 */
function waitForEntry<T>(
  what: string,
  log: BotLog,
  sessionId: SessionId,
  test: (entry: LogEntry) => T | undefined,
  opts: WaitOptions,
  failOnClose: boolean,
): Promise<T> {
  const clock = opts.clock ?? systemClock;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const since = opts.since ?? log.mark();

  for (const entry of log.entries) {
    if (entry.seq < since || entry.sessionId !== sessionId) continue;
    const found = test(entry);
    if (found !== undefined) return Promise.resolve(found);
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<Clock["setTimeout"]> | null = null;
    const finish = (action: () => void): void => {
      if (settled) return;
      settled = true;
      off();
      if (timer !== null) clock.clearTimeout(timer);
      action();
    };
    const off = log.subscribe((entry) => {
      if (entry.sessionId !== sessionId) return;
      const found = test(entry);
      if (found !== undefined) {
        finish(() => resolve(found));
      } else if (
        failOnClose &&
        entry.kind === "status" &&
        entry.status === "closed"
      ) {
        finish(() =>
          reject(
            new Error(
              `${what}: el enlace de ${sessionId} se cerró (${entry.detail ?? "?"}) antes de recibirlo; últimas líneas:\n${lastLines(log, sessionId).join("\n")}`,
            ),
          ),
        );
      }
    });
    timer = clock.setTimeout(() => {
      finish(() => reject(describeTimeout(what, log, sessionId, timeoutMs)));
    }, timeoutMs);
  });
}

export function waitForPacket(
  log: BotLog,
  sessionId: SessionId,
  pred: ServerPacket["kind"] | ((packet: ServerPacket) => boolean),
  opts: WaitOptions = {},
): Promise<ServerPacket> {
  const matches =
    typeof pred === "string"
      ? (p: ServerPacket) => p.kind === pred
      : (p: ServerPacket) => pred(p);
  const what =
    typeof pred === "string" ? `waitForPacket(${pred})` : "waitForPacket";
  return waitForEntry<ServerPacket>(
    what,
    log,
    sessionId,
    (entry) => {
      if (entry.kind !== "line" || entry.dir !== "in") return undefined;
      const packet = parseServer(entry.line, DEFAULT_PARSE_CONTEXT);
      return matches(packet) ? packet : undefined;
    },
    opts,
    true,
  );
}

export function waitForLine(
  log: BotLog,
  sessionId: SessionId,
  pred: RegExp,
  opts: WaitOptions = {},
): Promise<string> {
  return waitForEntry<string>(
    `waitForLine(${pred})`,
    log,
    sessionId,
    (entry) => {
      if (entry.kind !== "line" || entry.dir !== "in") return undefined;
      // `lastIndex` no debe arrastrarse entre entradas si la expresión es global.
      pred.lastIndex = 0;
      return pred.test(entry.line) ? entry.line : undefined;
    },
    opts,
    true,
  );
}

export function waitForStatus(
  log: BotLog,
  sessionId: SessionId,
  status: LinkStatus,
  opts: WaitOptions = {},
): Promise<void> {
  return waitForEntry<true>(
    `waitForStatus(${status})`,
    log,
    sessionId,
    (entry) =>
      entry.kind === "status" && entry.status === status ? true : undefined,
    opts,
    false,
  ).then(() => undefined);
}
