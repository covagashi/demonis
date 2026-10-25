import { describe, expect, it } from "vitest";

import {
  companionSigns,
  companionSpellIconPath,
  selectActiveCompanion,
} from "../../src/frigost/companions";
import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import { spellInfo } from "../../src/spells/spellInfo";
import type { SessionState } from "../../src/state/types";
import { feed, makeFight, worldState } from "../helpers";

const sent = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

/** Guids hex: a = Inferno activo (172945), b = Styx sellado (172946), c = pan, d = Mandrin x2. */
function withSigns(level = 50): SessionState {
  const state = feed(reduce, worldState(), [
    "OAKOa~2a391~1~~~100;",
    "OAKOb~2a392~1~~~100;",
    "OAKOc~1d0~3~~~100;",
    "OAKOd~2a394~2~~~100;",
  ]);
  if (state.character === null) throw new Error("sin personaje");
  return { ...state, character: { ...state.character, level } };
}

describe("frigost companions", () => {
  it("selectActiveCompanion finds active sign", () => {
    const state = withSigns();
    expect(selectActiveCompanion(state.inventory)).toEqual({
      id: 84,
      name: "Inferno",
    });
    // Sellados y activo; el de cantidad 2 no cuenta (el servidor lo rechaza).
    expect(
      companionSigns(state.inventory).map((s) => [
        s.guid,
        s.companion.name,
        s.active,
      ]),
    ).toEqual([
      [10, "Inferno", true],
      [11, "Styx", false],
    ]);
    const onlySealed = feed(reduce, worldState(), ["OAKOb~2a392~1~~~100;"]);
    expect(selectActiveCompanion(onlySealed.inventory)).toBeNull();
    expect(companionSigns(worldState().inventory)).toEqual([]);
  });

  it("toggleCompanion sends useItem for a sign", () => {
    const state = withSigns();
    const r = handleIntent(state, { type: "toggleCompanion", guid: 11 }, 0);
    expect(r.result).toEqual({ ok: true });
    expect(sent(r.effects)).toEqual(["OU11|||1"]);
  });

  it("toggleCompanion refuses in fight", () => {
    const state = { ...withSigns(), fight: makeFight() };
    const r = handleIntent(state, { type: "toggleCompanion", guid: 10 }, 0);
    expect(r.result).toEqual({ ok: false, reason: "fight" });
    expect(r.effects).toEqual([]);
  });

  it("toggleCompanion checks level, sign and quantity", () => {
    const low = handleIntent(
      withSigns(29),
      { type: "toggleCompanion", guid: 10 },
      0,
    );
    expect(low.result).toEqual({ ok: false, reason: "level" });
    const high = handleIntent(
      withSigns(201),
      { type: "toggleCompanion", guid: 10 },
      0,
    );
    expect(high.result).toEqual({ ok: false, reason: "level" });
    const bread = handleIntent(
      withSigns(),
      { type: "toggleCompanion", guid: 12 },
      0,
    );
    expect(bread.result).toEqual({ ok: false, reason: "invalid" });
    const two = handleIntent(
      withSigns(),
      { type: "toggleCompanion", guid: 13 },
      0,
    );
    expect(two.result).toEqual({ ok: false, reason: "invalid" });
    const missing = handleIntent(
      withSigns(),
      { type: "toggleCompanion", guid: 99 },
      0,
    );
    expect(missing.result).toEqual({ ok: false, reason: "notFound" });
  });

  it("companion spells use their own icon", () => {
    expect(companionSpellIconPath(27242)).toBe(
      "demonis/images/sorts/compagnons/27242.webp",
    );
    expect(companionSpellIconPath(27266)).toBeNull();
    const lang = { spells: { S: { "27242": { n: "Enclutte" } } } };
    expect(spellInfo(27242, lang, null).icon).toEqual({
      kind: "file",
      path: "demonis/images/sorts/compagnons/27242.webp",
    });
  });
});
