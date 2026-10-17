import { describe, expect, it } from "vitest";

import { serializeRecord } from "../../src/fixtures/c9";
import { EMIT_CASES, matchEmitCases } from "./emit-cases";
import {
  emitMismatches,
  malformedInLines,
  parseGoldenFile,
  parseInLines,
  registeredButUnknown,
} from "./harness";

const raw = (...recs: [dir: "in" | "out", line: string][]) =>
  recs
    .map(([dir, line]) => serializeRecord({ t: 0, dir, s: "h1", line }))
    .join("\n");

describe("golden harness (synthetic data)", () => {
  it("every EMIT_CASES sample matches only its own case and rebuilds byte-exact", () => {
    for (const emitCase of EMIT_CASES) {
      const found = matchEmitCases(emitCase.sample);
      expect(found.map((f) => f.emitCase.name)).toEqual([emitCase.name]);
      const [hit] = found;
      expect(hit?.emitCase.build(hit.match)).toBe(emitCase.sample);
    }
  });

  it("covers one case per T4/T5 emitter except credentials", () => {
    const names = EMIT_CASES.map((c) => c.name).join(" ");
    for (const emitter of [
      "login.version",
      "login.queuePosition",
      "login.serverList",
      "login.selectServer",
      "game.ticket",
      "game.regionalVersion",
      "game.language",
      "game.characterList",
      "game.queuePosition",
      "game.createCharacter",
      "game.deleteCharacter",
      "game.selectCharacter",
      "game.soulStoneSlot",
      "game.gameCreate",
      "game.extraInfo",
      "game.mapFull",
      "basic.ping",
      "basic.qping",
      "basic.rpong",
      "basic.adminCommand",
    ]) {
      expect(names, emitter).toContain(emitter);
    }
    expect(names).not.toContain("credentials");
  });

  it("accepts a clean file", () => {
    const records = parseGoldenFile(
      raw(
        ["in", "HG"],
        ["in", "zZ|+unknown"],
        ["out", "AS38"],
        ["out", "#1<REDACTED>"],
        ["out", "dctest1"],
      ),
    );
    expect(malformedInLines(records)).toEqual([]);
    expect(registeredButUnknown(records)).toEqual([]);
    expect(emitMismatches(records)).toEqual([]);
    expect(parseInLines(records).map((x) => x.packet.kind)).toEqual([
      "game.hello",
      "unknown",
    ]);
  });

  it("flags a malformed in line", () => {
    const records = parseGoldenFile(raw(["in", "AlK7"], ["in", "GDM|1|2"]));
    const problems = malformedInLines(records);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("AlK7");
  });

  it("flags an out line the emitter does not rebuild", () => {
    // `Ages` es correcta; `AS007` casa con el caso pero se reemite como `AS7`.
    const records = parseGoldenFile(raw(["out", "Ages"], ["out", "AS007"]));
    const problems = emitMismatches(records);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("AS007");
    expect(problems[0]).toContain("out.game.selectCharacter");
  });
});
