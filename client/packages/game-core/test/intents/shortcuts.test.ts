import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { charPickState, packet, worldState } from "../helpers";

const sendLines = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

function withShortcuts(): SessionState {
  let s = worldState();
  for (const line of ["SL141~1~2;142~1~3;", "OrA3;2411;fx", "OrA5;-1;QS"]) {
    s = reduce(s, packet(line), 0);
  }
  return s;
}

describe("moveSpellShortcut", () => {
  it("sends SM with a decimal position from 1 to 31", () => {
    const out = handleIntent(
      withShortcuts(),
      { type: "moveSpellShortcut", spellId: 141, position: 31 },
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(sendLines(out.effects)).toEqual(["SM141|31"]);
  });

  it("refuses positions out of range, unknown spells and other phases", () => {
    const s = withShortcuts();
    for (const position of [0, 32, 1.5, -1]) {
      const out = handleIntent(
        s,
        { type: "moveSpellShortcut", spellId: 141, position },
        0,
      );
      expect(out.result).toEqual({ ok: false, reason: "invalid" });
      expect(out.effects).toEqual([]);
    }
    expect(
      handleIntent(
        s,
        { type: "moveSpellShortcut", spellId: 999, position: 4 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "notFound" });
    expect(
      handleIntent(
        charPickState(),
        { type: "moveSpellShortcut", spellId: 141, position: 4 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "phase" });
  });
});

describe("removeSpellShortcut", () => {
  it("sends SR for 1 to 31", () => {
    const out = handleIntent(
      worldState(),
      { type: "removeSpellShortcut", position: 20 },
      0,
    );
    expect(sendLines(out.effects)).toEqual(["SR20"]);
    expect(
      handleIntent(
        worldState(),
        { type: "removeSpellShortcut", position: 32 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("setItemShortcut", () => {
  it("setItemShortcut: converts hex guid to decimal", () => {
    // `ASK` trae el guid en hex (`1a`); `OrA` lo espera en decimal (26).
    const s = reduce(
      worldState(),
      packet(
        "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|1a~7e~1~~7d#1#0#0#0d0+1~3;2b~29~a~8~3c#1#5#0#1d6+1;",
      ),
      0,
    );
    const guid = s.character?.itemsWire[0]?.guid;
    expect(guid).toBe(26);
    const out = handleIntent(
      s,
      { type: "setItemShortcut", position: 3, guid: guid ?? 0 },
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(sendLines(out.effects)).toEqual(["OrA3;26"]);
  });

  it("accepts quick set references and refuses bad positions", () => {
    const s = worldState();
    expect(
      sendLines(
        handleIntent(s, { type: "setItemShortcut", position: 30, guid: -3 }, 0)
          .effects,
      ),
    ).toEqual(["OrA30;-3"]);
    for (const [position, guid] of [
      [0, 5],
      [31, 5],
      [3, 0],
      [3, -11],
      [3, 1.5],
    ] as const) {
      const out = handleIntent(
        s,
        { type: "setItemShortcut", position, guid },
        0,
      );
      expect(out.result, `${position} ${guid}`).toEqual({
        ok: false,
        reason: "invalid",
      });
      expect(out.effects).toEqual([]);
    }
  });
});

describe("moveItemShortcut", () => {
  it("moveItemShortcut: refuses same position", () => {
    const out = handleIntent(
      withShortcuts(),
      { type: "moveItemShortcut", from: 3, to: 3 },
      0,
    );
    expect(out.result).toEqual({ ok: false, reason: "invalid" });
    expect(out.effects).toEqual([]);
  });

  it("sends OrM and refuses out of range or an empty origin", () => {
    const s = withShortcuts();
    expect(
      sendLines(
        handleIntent(s, { type: "moveItemShortcut", from: 3, to: 30 }, 0)
          .effects,
      ),
    ).toEqual(["OrM3;30"]);
    for (const [from, to] of [
      [3, 31],
      [0, 4],
      [3, 0],
    ] as const) {
      expect(
        handleIntent(s, { type: "moveItemShortcut", from, to }, 0).result,
      ).toEqual({ ok: false, reason: "invalid" });
    }
    expect(
      handleIntent(s, { type: "moveItemShortcut", from: 9, to: 10 }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
  });
});

describe("removeItemShortcut", () => {
  it("sends OrR for 1 to 30", () => {
    expect(
      sendLines(
        handleIntent(
          worldState(),
          { type: "removeItemShortcut", position: 30 },
          0,
        ).effects,
      ),
    ).toEqual(["OrR30"]);
    expect(
      handleIntent(
        worldState(),
        { type: "removeItemShortcut", position: 31 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("partyInvite", () => {
  it("sends PI with the name", () => {
    const out = handleIntent(
      worldState(),
      { type: "partyInvite", name: "Dcdos" },
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(sendLines(out.effects)).toEqual(["PIDcdos"]);
  });

  it("refuses empty names, separators, yourself and other phases", () => {
    const s = worldState();
    for (const name of ["", "A|B", "A\nB", "x".repeat(41)]) {
      expect(handleIntent(s, { type: "partyInvite", name }, 0).result).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
    expect(
      handleIntent(s, { type: "partyInvite", name: s.character?.name ?? "" }, 0)
        .result,
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      handleIntent(charPickState(), { type: "partyInvite", name: "Dcdos" }, 0)
        .result,
    ).toEqual({ ok: false, reason: "phase" });
  });
});
