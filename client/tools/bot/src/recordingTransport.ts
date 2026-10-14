/**
 * `createRecordingTransport`: envuelve un `Transport` y registra todo lo que pasa por él en un
 * `BotLog` (líneas recibidas, líneas enviadas y estados) y, opcionalmente, en un `sink` C9.
 * Las líneas se guardan tal cual en el log (los tests necesitan compararlas); el anonimizado
 * ocurre al escribir (`jsonlSink`) y al volcar errores (`waitFor`).
 */

import {
  type Clock,
  type Endpoint,
  isValidLine,
  type LinkStatus,
  type SessionId,
  type Transport,
} from "@dc/game-core";
import type { FixtureRecord } from "@dc/protocol";

export type LogEntry =
  | {
      kind: "line";
      seq: number;
      t: number;
      sessionId: SessionId;
      role?: Endpoint["role"];
      dir: "in" | "out";
      line: string;
    }
  | {
      kind: "status";
      seq: number;
      t: number;
      sessionId: SessionId;
      role?: Endpoint["role"];
      status: LinkStatus;
      detail?: string;
    };

export interface BotLog {
  /** Todas las entradas, en orden; `entries[i].seq === i`. */
  readonly entries: readonly LogEntry[];
  /** Marca actual: la `seq` que tendrá la próxima entrada. */
  mark(): number;
  /** Avisa de cada entrada nueva. Devuelve la baja. */
  subscribe(cb: (entry: LogEntry) => void): () => void;
}

/** `LogEntry` sin los campos que pone el registro (`seq` y `t`). */
type NewEntry = LogEntry extends infer E
  ? E extends LogEntry
    ? Omit<E, "seq" | "t">
    : never
  : never;

export type RecordingTransport = Transport & { log: BotLog };

export function createRecordingTransport(
  inner: Transport,
  opts: { clock: Clock; sink?: (record: FixtureRecord) => void },
): RecordingTransport {
  const { clock, sink } = opts;
  const start = clock.now();
  const entries: LogEntry[] = [];
  const subscribers: Array<(entry: LogEntry) => void> = [];
  const roles = new Map<SessionId, Endpoint["role"]>();

  function push(entry: NewEntry): void {
    const full = {
      ...entry,
      seq: entries.length,
      t: clock.now() - start,
    } as LogEntry;
    entries.push(full);
    for (const cb of [...subscribers]) {
      try {
        cb(full);
      } catch (err) {
        console.error(
          "recordingTransport: subscriber threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
  }

  function toSink(entry: LogEntry): void {
    if (sink === undefined || entry.kind !== "line") return;
    const record: FixtureRecord = {
      t: entry.t,
      dir: entry.dir,
      s: entry.sessionId,
      line: entry.line,
    };
    if (entry.role !== undefined) record.ch = entry.role;
    sink(record);
  }

  // Se suscribe al crearse: el log ve cada evento antes que cualquier oyente del llamador.
  inner.onLine((sessionId, line) => {
    const role = roles.get(sessionId);
    push({
      kind: "line",
      sessionId,
      ...(role === undefined ? {} : { role }),
      dir: "in",
      line,
    });
    const entry = entries.at(-1);
    if (entry !== undefined) toSink(entry);
  });
  inner.onStatus((sessionId, status, detail) => {
    const role = roles.get(sessionId);
    push({
      kind: "status",
      sessionId,
      ...(role === undefined ? {} : { role }),
      status,
      ...(detail === undefined ? {} : { detail }),
    });
  });

  const log: BotLog = {
    entries,
    mark: () => entries.length,
    subscribe(cb) {
      subscribers.push(cb);
      return () => {
        const index = subscribers.indexOf(cb);
        if (index !== -1) subscribers.splice(index, 1);
      };
    },
  };

  return {
    log,
    open(sessionId, endpoint) {
      roles.set(sessionId, endpoint.role);
      return inner.open(sessionId, endpoint);
    },
    send(sessionId, line) {
      if (!isValidLine(line)) {
        throw new RangeError(
          "send: invalid line (empty, too long or with NUL)",
        );
      }
      // Una entrada `out` por trozo de `split("\n")`, como C9 (credenciales: dos).
      const role = roles.get(sessionId);
      for (const chunk of line.split("\n")) {
        if (chunk === "") continue;
        push({
          kind: "line",
          sessionId,
          ...(role === undefined ? {} : { role }),
          dir: "out",
          line: chunk,
        });
        const entry = entries.at(-1);
        if (entry !== undefined) toSink(entry);
      }
      inner.send(sessionId, line);
    },
    close: (sessionId) => inner.close(sessionId),
    onLine: (cb) => inner.onLine(cb),
    onStatus: (cb) => inner.onStatus(cb),
  };
}
