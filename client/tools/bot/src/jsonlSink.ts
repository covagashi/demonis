/**
 * Sumidero C9 en disco: anonimiza (`anonymizeRecord`) y añade una línea `.jsonl` por registro
 * con `appendFileSync`, así lo grabado queda en disco aunque el proceso muera.
 */

import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

import {
  anonymizeRecord,
  type FixtureRecord,
  serializeRecord,
} from "@dc/protocol";

export function createJsonlSink(
  path: string,
  opts: { extraSecrets?: readonly string[] } = {},
): (record: FixtureRecord) => void {
  const extraSecrets = opts.extraSecrets ?? [];
  mkdirSync(dirname(path), { recursive: true });
  return (record) => {
    const safe = anonymizeRecord(record, extraSecrets);
    appendFileSync(path, `${serializeRecord(safe)}\n`, "utf8");
  };
}
