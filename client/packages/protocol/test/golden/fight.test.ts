import { describe, expect, it } from "vitest";

import { matchEmitCases } from "./emit-cases";
import { goldenFiles, goldenName } from "./files";
import {
  emitMismatches,
  KNOWN_MALFORMED,
  malformedInLines,
  parseGoldenFile,
  parseInLines,
} from "./harness";

// Sprint 17, T2 paso 4 y T7: capturas reales de pelea (`sprint17-fight.e2e.ts`, `DC_RECORD_GOLDEN=1`).
const named = (name: string): string | undefined =>
  Object.keys(goldenFiles).find((p) => goldenName(p) === name);

// `fight/pvm.jsonl` es obligatorio; `rejoin.jsonl` y `duel.jsonl` se comprueban si existen. La
// reincorporación salió de la pelea que deja abierta el NPE del duelo (`docs/server-issues.md`); el
// duelo en sí sigue pendiente (`docs/backlog.md`).
const FILES = ["fight/pvm.jsonl", "fight/duel.jsonl", "fight/rejoin.jsonl"];

for (const name of FILES) {
  const path = named(name);
  if (path === undefined && name !== "fight/pvm.jsonl") continue;
  describe(`golden ${name}`, () => {
    const records = parseGoldenFile(goldenFiles[path ?? ""] ?? "");

    it("exists and has both directions", () => {
      expect(path).toBeDefined();
      expect(records.some((r) => r.dir === "in")).toBe(true);
      expect(records.some((r) => r.dir === "out")).toBe(true);
    });

    it("parses without malformed and recognizes the fight packets", () => {
      expect(malformedInLines(records, KNOWN_MALFORMED[name])).toEqual([]);
      if (name === "fight/rejoin.jsonl") {
        // Solo el `GM` en formato de pelea que llega antes del `GJK3`.
        expect(malformedInLines(records)).toHaveLength(1);
      }
      const kinds = new Set(parseInLines(records).map((x) => x.packet.kind));
      // La reincorporación (`GJK` estado 3) no trae `GP` ni `GTM`/`GTF` hasta que juega alguien.
      const required =
        name === "fight/rejoin.jsonl"
          ? ["fight.join", "fight.start", "fight.turnList", "fight.turnStart"]
          : [
              "fight.join",
              "fight.places",
              "fight.start",
              "fight.turnList",
              "fight.turnStart",
              "fight.turnEnd",
              "fight.turnStats",
              "fight.end",
            ];
      for (const kind of required) {
        expect(kinds.has(kind as never), kind).toBe(true);
      }
    });

    it("re-emits every out line byte-exact", () => {
      expect(emitMismatches(records)).toEqual([]);
      const names = new Set(
        records
          .filter((r) => r.dir === "out")
          .flatMap((r) => matchEmitCases(r.line).map((m) => m.emitCase.name)),
      );
      if (name === "fight/pvm.jsonl") {
        for (const emitter of [
          "out.fight.place",
          "out.fight.ready",
          "out.fight.castSpell",
          "out.fight.pass",
          "out.move.request",
          "out.move.ack",
        ]) {
          expect(names.has(emitter), emitter).toBe(true);
        }
      }
    });
  });
}
