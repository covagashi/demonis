import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { deepFreeze, worldState } from "../helpers";

// Sprint 32, T4.3: `Gf<id>|<celda>` (SocketManager.java:1904-1921) y `OC|<objeto>`.
const feedLines = (state: SessionState, ...lines: string[]): SessionState =>
  lines.reduce(
    (s, line) => reduce(s, parseServer(line, DEFAULT_PARSE_CONTEXT), 0),
    state,
  );

describe("Gf", () => {
  it("Gf keeps the last marked cell per fighter and a new GDM clears it", () => {
    const base = deepFreeze(worldState());
    const next = feedLines(base, "Gf-4|268", "Gf12|300", "Gf-4|270");
    expect([...next.world.mapScene.cellMarks]).toEqual([
      [-4, 270],
      [12, 300],
    ]);
    expect(base.world.mapScene.cellMarks.size).toBe(0);
    // Misma marca repetida: mismo estado.
    expect(feedLines(next, "Gf12|300")).toBe(next);
    const moved = feedLines(next, "GDM|10298|0802221745|3a045c");
    expect(moved.world.mapScene.cellMarks.size).toBe(0);
  });
});

describe("OC|", () => {
  it("OC| replaces the inventory item like OCO", () => {
    const base = feedLines(
      worldState(),
      "OAKO7d0ed~27df~1~~325#7ea#3a0#39c~100;",
    );
    const next = feedLines(base, "OC|7d0ed~27df~5~~325#7ea#3a0#39c~100;");
    expect(next.inventory.items.get(0x7d0ed)?.quantity).toBe(5);
  });
});
