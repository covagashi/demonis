import type { ActorWire } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createActorLang } from "../../src/actors/lang";
import type { Actor } from "../../src/actors/types";
import { DEFAULT_SHORTCUTS } from "../../src/index";
import { EMPTY_LANG } from "../../src/lang/types";
import { selectActorHint } from "../../src/selectors/contextHint";
import type { SessionState } from "../../src/state/types";
import { group, merchant, npc, player, TEST_LANG } from "../actors/wires";
import { makeFight, worldState } from "../helpers";

const actorLang = createActorLang(TEST_LANG);

function wrap(wire: ActorWire): Actor {
  return {
    id: wire.id,
    cell: wire.cell,
    dir: wire.dir,
    kind: wire.type,
    wire,
    addedSeq: 1,
    movement: null,
    anim: null,
  };
}

function withActors(base: SessionState, ...wires: ActorWire[]): SessionState {
  return {
    ...base,
    actors: new Map(wires.map((w) => [w.id, wrap(w)])),
  } as SessionState;
}

describe("selectActorHint (sprint 54, T5)", () => {
  const outside = worldState();

  it("a player: name, level from the alignment field and guild", () => {
    const wire = player({
      id: 30,
      name: "Ana",
      guild: { name: "Los Jalatós", emblem: null },
      alignment: {
        index: 0,
        value: 0,
        grade: 0,
        levelPlusId: 30 + 42,
        fallen: false,
      },
    });
    const hint = selectActorHint(
      withActors(outside, wire),
      EMPTY_LANG,
      actorLang,
      30,
    );
    expect(hint).toMatchObject({
      kind: "player",
      name: "Ana",
      level: 42,
      guild: "Los Jalatós",
    });
  });

  it("a player without the level field has level null", () => {
    const hint = selectActorHint(
      withActors(outside, player({ id: 31, name: "Bea" })),
      EMPTY_LANG,
      actorLang,
      31,
    );
    expect(hint).toMatchObject({ kind: "player", name: "Bea", level: null });
  });

  it("an NPC and a monster group keep the content of the old hover label", () => {
    const state = withActors(outside, npc({ id: 40 }), group({ id: 41 }));
    expect(selectActorHint(state, EMPTY_LANG, actorLang, 40)).toMatchObject({
      kind: "npc",
    });
    const g = selectActorHint(state, EMPTY_LANG, actorLang, 41);
    expect(g).toEqual({
      kind: "monsterGroup",
      members: [
        { name: "Dragodinde Rousse Sauvage", level: 8 },
        { name: "Dragodinde Amande Sauvage", level: 5 },
      ],
      totalLevel: 13,
      bonus: 0,
    });
  });

  it("other named actors are read only", () => {
    const hint = selectActorHint(
      withActors(outside, merchant({ id: 50 })),
      EMPTY_LANG,
      actorLang,
      50,
    );
    expect(hint).toEqual({ kind: "other", lines: ["Tendero"] });
  });

  it("no hint in a fight, for unknown actors or for the own character", () => {
    const wire = player({ id: 30, name: "Ana" });
    const fighting = {
      ...withActors(outside, wire),
      fight: makeFight(),
    } as SessionState;
    expect(selectActorHint(fighting, EMPTY_LANG, actorLang, 30)).toBeNull();
    expect(
      selectActorHint(withActors(outside), EMPTY_LANG, actorLang, 99),
    ).toBeNull();
    const own = outside.character?.id ?? -1;
    expect(
      selectActorHint(
        withActors(outside, player({ id: own })),
        EMPTY_LANG,
        actorLang,
        own,
      ),
    ).toBeNull();
  });
});

describe("shortcuts of sprint 54 (T5, T6)", () => {
  it("toggleMinimap is N and focusChat is Enter in the world", () => {
    expect(DEFAULT_SHORTCUTS.toggleMinimap?.main).toMatchObject({
      key: "N",
      ctrl: false,
      shift: false,
      alt: false,
    });
    expect(DEFAULT_SHORTCUTS.focusChat?.main).toMatchObject({ key: "Enter" });
  });
});
