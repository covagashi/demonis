import { describe, expect, it } from "vitest";

import {
  type CreateCharacterIntent,
  handleIntent,
} from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import type { CharacterSummary, SessionState } from "../../src/state/types";
import { charPickState, feed, loginState, worldState } from "../helpers";

const withChars = (
  state: SessionState,
  characters: readonly CharacterSummary[],
): SessionState => ({
  ...state,
  account: state.account && { ...state.account, characters },
});

const summary = (
  id: number,
  over: Partial<CharacterSummary> = {},
): CharacterSummary => ({
  id,
  name: `Pj${id}`,
  level: 1,
  gfx: 80,
  colors: [-1, -1, -1],
  accessories: ["", "", "", "", ""],
  merchant: false,
  serverId: 2,
  dead: false,
  deathCount: null,
  ...over,
});

describe("selectCharacter intent", () => {
  it("selectCharacter: rejects a dead character", () => {
    const state = withChars(charPickState(), [
      summary(1),
      summary(2, { dead: true, deathCount: 1 }),
    ]);
    const out = handleIntent(
      state,
      { type: "selectCharacter", characterId: 2 },
      0,
    );
    expect(out.result).toEqual({ ok: false, reason: "dead" });
    expect(out.state).toBe(state);
    expect(out.effects).toEqual([]);
  });

  it("selectCharacter: unknown ids and wrong phases are refused", () => {
    expect(
      handleIntent(
        charPickState(),
        { type: "selectCharacter", characterId: 7 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "notFound" });
    expect(
      handleIntent(
        loginState(),
        { type: "selectCharacter", characterId: 38 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "phase" });
    expect(
      handleIntent(
        worldState(),
        { type: "selectCharacter", characterId: 38 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "phase" });
  });

  it("selectCharacter: moves to entering and sends AS", () => {
    const base = charPickState();
    const state: SessionState = {
      ...base,
      account: base.account && { ...base.account, lastSelectError: true },
    };
    const out = handleIntent(
      state,
      { type: "selectCharacter", characterId: 38 },
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "send", line: "AS38" }]);
    expect(out.state.phase).toBe("entering");
    expect(out.state.account?.lastSelectError).toBe(false);
  });
});

describe("createCharacter intent", () => {
  const create = (
    over: Partial<CreateCharacterIntent> = {},
  ): CreateCharacterIntent => ({
    type: "createCharacter",
    name: "Dcnuevo",
    classId: 8,
    sex: 0,
    colors: [-1, -1, -1],
    ...over,
  });

  it("createCharacter: emits decimal colors", () => {
    const base = charPickState();
    const state: SessionState = {
      ...base,
      account: base.account && { ...base.account, lastCreateError: "a" },
    };
    const out = handleIntent(
      state,
      create({ colors: [-1, 255, 16777215], sex: 1, classId: 21 }),
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([
      { type: "send", line: "AADcnuevo|21|1|-1|255|16777215" },
    ]);
    expect(out.state.account?.lastCreateError).toBeNull();
    expect(out.state.phase).toBe("charPick");
  });

  it("createCharacter: refuses sixth character locally", () => {
    const state = withChars(
      charPickState(),
      [1, 2, 3, 4, 5].map((id) => summary(id)),
    );
    const out = handleIntent(state, create(), 0);
    expect(out.result).toEqual({ ok: false, reason: "limit" });
    expect(out.state).toBe(state);
    expect(out.effects).toEqual([]);
    const four = withChars(
      charPickState(),
      [1, 2, 3, 4].map((id) => summary(id)),
    );
    expect(handleIntent(four, create(), 0).result).toEqual({ ok: true });
  });

  it("createCharacter: validates name, class, sex and colors", () => {
    const state = charPickState();
    const bad: Array<Partial<CreateCharacterIntent>> = [
      { name: "ab" },
      { name: "x".repeat(21) },
      { name: "Con Espacio" },
      { name: "Ñandú" },
      { name: "Dc1" },
      { name: "A-b-c" },
      { classId: 0 },
      { classId: 13 },
      { classId: 20 },
      { classId: 28 },
      { classId: 1.5 },
      { sex: 2 },
      { sex: -1 },
      { colors: [-2, 0, 0] },
      { colors: [0, 0x1000000, 0] },
      { colors: [0, 0, 0.5] },
      { colors: [0, 0] as never },
    ];
    for (const over of bad) {
      expect(
        handleIntent(state, create(over), 0).result,
        JSON.stringify(over),
      ).toEqual({
        ok: false,
        reason: "invalid",
      });
    }
    const good: Array<Partial<CreateCharacterIntent>> = [
      { name: "Abc" },
      { name: "A-bc" },
      { name: "xy".repeat(10) },
      { classId: 1 },
      { classId: 12 },
      { classId: 21 },
      { classId: 27 },
      { sex: 1 },
      { colors: [0, 0xffffff, -1] },
    ];
    for (const over of good) {
      expect(
        handleIntent(state, create(over), 0).result,
        JSON.stringify(over),
      ).toEqual({
        ok: true,
      });
    }
  });

  it("createCharacter: needs phase charPick", () => {
    expect(handleIntent(loginState(), create(), 0).result).toEqual({
      ok: false,
      reason: "phase",
    });
    expect(handleIntent(worldState(), create(), 0).result).toEqual({
      ok: false,
      reason: "phase",
    });
  });
});

describe("deleteCharacter intent", () => {
  it("deleteCharacter: strips separators and encodes spaces", () => {
    const state = withChars(charPickState(), [summary(38), summary(39)]);
    const out = handleIntent(
      state,
      {
        type: "deleteCharacter",
        characterId: 38,
        secretAnswer: "mi |res\rpuesta\n\0 secreta",
      },
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([
      { type: "send", line: "AD38|mi%20respuesta%20secreta" },
    ]);
    expect(out.state.account?.lastDeleteError).toBe(false);
  });

  it("deleteCharacter: clears the previous error and sends an empty answer", () => {
    const base = withChars(charPickState(), [summary(38)]);
    const state: SessionState = {
      ...base,
      account: base.account && { ...base.account, lastDeleteError: true },
    };
    const out = handleIntent(
      state,
      { type: "deleteCharacter", characterId: 38, secretAnswer: "" },
      0,
    );
    expect(out.effects).toEqual([{ type: "send", line: "AD38|" }]);
    expect(out.state.account?.lastDeleteError).toBe(false);
  });

  it("deleteCharacter: refuses unknown ids, bad answers and wrong phases", () => {
    const state = withChars(charPickState(), [summary(38)]);
    expect(
      handleIntent(
        state,
        { type: "deleteCharacter", characterId: 7, secretAnswer: "" },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "notFound" });
    expect(
      handleIntent(
        state,
        { type: "deleteCharacter", characterId: 38, secretAnswer: 5 as never },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      handleIntent(
        loginState(),
        { type: "deleteCharacter", characterId: 38, secretAnswer: "" },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "phase" });
  });
});

describe("requestRandomName intent", () => {
  it("requestRandomName: emits AP in charPick only", () => {
    const base = charPickState();
    const state: SessionState = {
      ...base,
      account: base.account && { ...base.account, randomName: "Aeren" },
    };
    const out = handleIntent(state, { type: "requestRandomName" }, 0);
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "send", line: "AP" }]);
    expect(out.state.account?.randomName).toBeNull();
    expect(
      handleIntent(worldState(), { type: "requestRandomName" }, 0).result,
    ).toEqual({ ok: false, reason: "phase" });
  });
});

describe("account gifts (sprint 47, H12)", () => {
  it("attributeGift sends AG and drops the gift from the list", () => {
    const pick = feed(reduce, charPickState(), [
      "Ag1|2475|Regalo| Para ti |DOFUS|1~9ab~1~~;1~1d4~a~~",
    ]);
    expect(pick.account?.gifts?.items).toHaveLength(2);
    const id = pick.account?.characters?.[0]?.id ?? 0;
    const out = handleIntent(
      pick,
      { type: "attributeGift", templateId: 0x9ab, characterId: id },
      0,
    );
    expect(out.effects).toEqual([{ type: "send", line: `AG${0x9ab}|${id}` }]);
    expect(out.state.account?.gifts?.items).toEqual([
      { templateId: 0x1d4, quantity: 10 },
    ]);
    const bad = handleIntent(
      pick,
      { type: "attributeGift", templateId: 1, characterId: id },
      0,
    );
    expect(bad.result).toEqual({ ok: false, reason: "invalid" });
  });
});
