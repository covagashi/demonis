/**
 * Escritor .jsonl del oraculo (sprint 01 T1.4). Anonimiza ANTES de escribir y
 * vacia el buffer en cada write (si el proceso muere, lo grabado queda en disco).
 */
import { closeSync, mkdirSync, openSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import type { FixtureRecord } from "@dc/protocol";
import { anonymizeRecord, serializeRecord } from "@dc/protocol";

export interface Recorder {
  readonly path: string;
  readonly startTime: number;
  write(rec: FixtureRecord): void;
  close(): Promise<void>;
}

export function createRecorder(
  path: string,
  secrets: readonly string[] = [],
): Recorder {
  mkdirSync(dirname(path), { recursive: true });
  const fd = openSync(path, "a");
  const startTime = Date.now();
  let closed = false;
  return {
    path,
    startTime,
    write(rec: FixtureRecord): void {
      if (closed) return;
      const safe = anonymizeRecord(rec, secrets);
      writeSync(fd, `${serializeRecord(safe)}\n`, null, "utf8");
    },
    // Idempotente: el proxy y el CLI pueden cerrarlo los dos al salir.
    close(): Promise<void> {
      return new Promise((resolve, reject) => {
        if (closed) {
          resolve();
          return;
        }
        closed = true;
        try {
          closeSync(fd);
          resolve();
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    },
  };
}
