import { describe, expect, it } from "vitest";

import { selectTriggerCells } from "../../src/interactive/objectMenu";
import { enterWorld, gaMove, npcGm, OWN_ID } from "../movement/harness";

const MONSTERS =
  "GM|+254;3;0;-3;171,200;-3;1108^100,1108^120;5,8;ffebcd,-1,ffebcd;0,0,0,0;ff8c00,-1,ff8c00;0,0,0,0";

it("useObject: GA500 after GA001", () => {
  const w = enterWorld({ mapId: 7411, ownCell: 255 });
  expect(w.session.do({ type: "useObject", cell: 297, skillId: 114 })).toEqual({
    ok: true,
  });
  const sent = w.sent();
  expect(sent.at(-1)).toBe("GA500297;114");
  expect(sent.at(-2)?.startsWith("GA001")).toBe(true);
  expect(sent.at(-3)).toBe("YAC");
});

it("useObject: adjacent object sends only YAC and GA500", () => {
  const w = enterWorld({ mapId: 7411, ownCell: 311 });
  expect(w.session.do({ type: "useObject", cell: 297, skillId: 44 })).toEqual({
    ok: true,
    moved: false,
  });
  expect(w.sent()).toEqual(["YAC", "GA500297;44"]);
});

it("useObject: busy while transmitting", () => {
  const w = enterWorld({ mapId: 7411, ownCell: 255 });
  w.session.do({ type: "moveTo", cell: 297 });
  const before = w.sent().length;
  expect(w.session.do({ type: "useObject", cell: 297, skillId: 114 })).toEqual({
    ok: false,
    reason: "busy",
  });
  expect(w.sent().length).toBe(before);
});

it("attackGroup: YAM after GA001", () => {
  const w = enterWorld();
  w.emit(MONSTERS);
  expect(w.session.do({ type: "attackGroup", groupId: -3 })).toEqual({
    ok: true,
  });
  const sent = w.sent();
  expect(sent.at(-1)).toBe("YAM|-3");
  expect(sent.at(-2)?.startsWith("GA001")).toBe(true);
  expect(sent.at(-3)).toBe("YAC");
});

it("attackGroup: rejects unknown actors and non-groups", () => {
  const w = enterWorld();
  w.emit(npcGm(-5, 100));
  expect(w.session.do({ type: "attackGroup", groupId: -9 })).toEqual({
    ok: false,
    reason: "notFound",
  });
  expect(w.session.do({ type: "attackGroup", groupId: -5 })).toEqual({
    ok: false,
    reason: "invalid",
  });
  expect(w.sent()).toEqual([]);
  void OWN_ID;
  void gaMove;
});

it("showTriggers: map 10000 returns 24 202 421 457", () => {
  const w = enterWorld();
  expect(selectTriggerCells(w.session.getState())).toEqual([24, 202, 421, 457]);
  expect(w.session.do({ type: "showTriggers" })).toEqual({
    ok: true,
    cells: [24, 202, 421, 457],
  });
  expect(w.sent()).toEqual([]);
  // Antes de 800 ms: demasiado rápido; después, vuelve a valer.
  w.clock.advance(799);
  expect(w.session.do({ type: "showTriggers" })).toEqual({
    ok: false,
    reason: "tooFast",
  });
  w.clock.advance(1);
  expect(w.session.do({ type: "showTriggers" }).ok).toBe(true);
});
