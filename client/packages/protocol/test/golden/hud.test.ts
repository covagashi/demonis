import { describe, expect, it } from "vitest";

import { matchEmitCases } from "./emit-cases";
import { goldenFiles, goldenName } from "./files";
import {
  emitMismatches,
  malformedInLines,
  parseGoldenFile,
  parseInLines,
} from "./harness";

// Sprint 16, revisión final: capturas reales del HUD (e2e `sprint16`, `DC_RECORD_GOLDEN=1`) con
// `dctest1` (`h1`): entrada al mundo con barra de objetos, barra de hechizos, barra de objetos y
// sentarse y moverse (`ILS250` y `ILS500`).
const HUD_FILES = [
  "hud/enter.jsonl",
  "hud/items.jsonl",
  "hud/sit.jsonl",
  "hud/spells.jsonl",
] as const;

function load(name: string) {
  const path = Object.keys(goldenFiles).find((p) => goldenName(p) === name);
  return { path, records: parseGoldenFile(goldenFiles[path ?? ""] ?? "") };
}

describe("golden hud", () => {
  for (const name of HUD_FILES) {
    describe(name, () => {
      const { path, records } = load(name);

      it("exists, parses without malformed", () => {
        expect(path).toBeDefined();
        expect(records.length).toBeGreaterThan(0);
        expect(malformedInLines(records)).toEqual([]);
      });

      it("re-emits every hud out line byte-exact", () => {
        expect(emitMismatches(records)).toEqual([]);
        for (const r of records.filter(
          (x) => x.dir === "out" && /^(SM|SR|OrA|OrM|OrR)/.test(x.line),
        )) {
          expect(matchEmitCases(r.line).length, r.line).toBe(1);
        }
      });
    });
  }

  const kinds = (name: string) => [
    ...new Set(parseInLines(load(name).records).map((x) => x.packet.kind)),
  ];

  it("the entry carries stats, spells, shortcut, weight and regeneration", () => {
    const entry = kinds("hud/enter.jsonl");
    for (const kind of [
      "stats.full",
      "spell.list",
      "item.shortcutAdded",
      "inventory.pods",
      "stats.regenStart",
    ]) {
      expect(entry, kind).toContain(kind);
    }
  });

  it("sitting down gives ILS250 and moving gives ILS500", () => {
    const regen = parseInLines(load("hud/sit.jsonl").records).flatMap((x) =>
      x.packet.kind === "stats.regenStart" ? [x.packet.msPerHp] : [],
    );
    expect(regen).toEqual([250, 500]);
  });

  it("a moved item shortcut answers OrR plus OrA", () => {
    expect(
      parseInLines(load("hud/items.jsonl").records).map((x) => x.packet.kind),
    ).toEqual([
      "item.shortcutAdded",
      "item.shortcutRemoved",
      "item.shortcutAdded",
      "item.shortcutRemoved",
    ]);
  });

  it("spell moves answer SM plus the whole SL, removal answers SR", () => {
    expect(
      parseInLines(load("hud/spells.jsonl").records).map((x) => x.packet.kind),
    ).toEqual([
      "spell.moved",
      "spell.list",
      "spell.moved",
      "spell.list",
      "spell.removed",
      "spell.list",
    ]);
  });
});
