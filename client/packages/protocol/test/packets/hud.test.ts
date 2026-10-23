import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("hud packets", () => {
  it("parses Ow pods", () => {
    expect(parse("Ow47|10099")).toEqual({
      kind: "inventory.pods",
      used: 47,
      max: 10099,
    });
    expect(parse("Ow|x").kind).toBe("malformed");
  });

  it("parses ILS and ILF", () => {
    expect(parse("ILS2000")).toEqual({
      kind: "stats.regenStart",
      msPerHp: 2000,
    });
    expect(parse("ILF0")).toEqual({ kind: "stats.regenStop", restored: 0 });
    expect(parse("ILF12")).toEqual({ kind: "stats.regenStop", restored: 12 });
    expect(parse("ILS").kind).toBe("malformed");
  });

  it("parses SL hex position and underscore", () => {
    expect(parse("SL141~1~2;142~1~3;143~1~1f;144~5~_;")).toEqual({
      kind: "spell.list",
      spells: [
        { id: 141, level: 1, position: 2 },
        { id: 142, level: 1, position: 3 },
        { id: 143, level: 1, position: 31 },
        { id: 144, level: 5, position: null },
      ],
    });
    expect(parse("SL")).toEqual({ kind: "spell.list", spells: [] });
    // `SLA` (cooldowns en pelea) no es una lista: lo registra el sprint 17 (T2) aparte de `SL`.
    expect(parse("SLA1,2,3,4").kind).toBe("spell.launchedCooldown");
  });

  it("parses SL hex bar positions", () => {
    // Golden hud/spells.jsonl: `15` es hex (21 decimal), `_` es sin barra.
    expect(parse("SL141~1~15;142~1~3;143~1~_;")).toEqual({
      kind: "spell.list",
      spells: [
        { id: 141, level: 1, position: 21 },
        { id: 142, level: 1, position: 3 },
        { id: 143, level: 1, position: null },
      ],
    });
    expect(parse("SL141~1~1f;").kind).toBe("spell.list");
    expect(parse("SL141~1~zz;").kind).toBe("malformed");
  });

  it("parses SUK, SUE and SB", () => {
    expect(parse("SUK161~3")).toEqual({
      kind: "spell.upgradeOk",
      spellId: 161,
      level: 3,
    });
    expect(parse("SUE")).toEqual({ kind: "spell.upgradeError" });
    expect(parse("SB121;161;0")).toEqual({
      kind: "spell.boost",
      effectId: 121,
      spellId: 161,
      value: 0,
    });
    expect(parse("SUK161").kind).toBe("malformed");
    expect(parse("SB1;2").kind).toBe("malformed");
  });

  it("emits AB, SB and SD", () => {
    expect(out.hud.boostStat(15, 3)).toBe("AB15|3");
    expect(out.hud.upgradeSpell(161)).toBe("SB161");
    expect(out.hud.downgradeSpell(161)).toBe("SD161");
  });

  it("parses SM and SR", () => {
    expect(parse("SM141|20")).toEqual({
      kind: "spell.moved",
      spellId: 141,
      position: 20,
    });
    expect(parse("SR20")).toEqual({ kind: "spell.removed", position: 20 });
    expect(parse("SM141").kind).toBe("malformed");
  });

  it("parses OrA item, quick set and OrR", () => {
    expect(parse("OrA3;2411;7d#a#0#0#0d0+10,7e#5#0#0#0d0+5")).toEqual({
      kind: "item.shortcutAdded",
      position: 3,
      shortcut: {
        kind: "item",
        templateId: 2411,
        effects: "7d#a#0#0#0d0+10,7e#5#0#0#0d0+5",
      },
    });
    expect(parse("OrA4;312;")).toEqual({
      kind: "item.shortcutAdded",
      position: 4,
      shortcut: { kind: "item", templateId: 312, effects: "" },
    });
    expect(parse("OrA7;-2;QS")).toEqual({
      kind: "item.shortcutAdded",
      position: 7,
      shortcut: { kind: "quickSet", index: 2 },
    });
    expect(parse("OrR7")).toEqual({
      kind: "item.shortcutRemoved",
      position: 7,
    });
    expect(parse("OrA7").kind).toBe("malformed");
  });

  it("emits SM, SR, OrA, OrM, OrR and PI", () => {
    expect(out.hud.moveSpell(141, 20)).toBe("SM141|20");
    expect(out.hud.removeSpell(20)).toBe("SR20");
    expect(out.hud.setItemShortcut(3, 26)).toBe("OrA3;26");
    expect(out.hud.setItemShortcut(4, -2)).toBe("OrA4;-2");
    expect(out.hud.moveItemShortcut(3, 5)).toBe("OrM3;5");
    expect(out.hud.removeItemShortcut(5)).toBe("OrR5");
    expect(out.hud.partyInvite("Dcuno")).toBe("PIDcuno");
    expect(out.hud.partyAccept()).toBe("PA");
    expect(out.hud.partyRefuse()).toBe("PR");
    expect(out.hud.partyLeave()).toBe("PV");
    expect(out.hud.partyKick(101)).toBe("PV101");
    expect(out.hud.partyFollow(101, true)).toBe("PF+101");
    expect(out.hud.partyFollow(101, false)).toBe("PF-101");
    expect(out.hud.partyFollowAll(101, true)).toBe("PG+101");
    expect(out.hud.partyFollowAll(101, false)).toBe("PG-101");
    expect(out.hud.partyLocate()).toBe("PW");
    expect(() => out.hud.removeSpell(1.5)).toThrow(RangeError);
  });
});
