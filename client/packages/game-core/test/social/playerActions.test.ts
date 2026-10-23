import { describe, expect, it } from "vitest";

import { parseChatLinks } from "../../src/chat/links";
import { reduce } from "../../src/reduce";
import { selectPlayerActions } from "../../src/social/playerActions";
import type { PartyMember, SessionState } from "../../src/state/types";
import { deepFreeze, feed, makeFight, worldState } from "../helpers";

const world = () => deepFreeze(worldState());
const myName = () => worldState().character?.name ?? "";
const ids = (state: SessionState, name = "Otro", id: number | null = 77) =>
  selectPlayerActions({ id, name }, state).map((a) => a.id);

function guildWorld(rights: string): SessionState {
  return feed(reduce, world(), [
    `gSPippoptest|1|9y6tc|5|73|${rights}`,
    "gIG1|1|0|0|1100|0||",
    "gII0||",
    `gIM+38;${myName()};9;80;1;0;0;${rights};1;0;0|39;Dcdos;1;80;2;0;10;0;1;0;0`,
  ]);
}

function partyOf(count: number, extra: Partial<PartyMember> = {}) {
  const members = new Map<number, PartyMember>();
  for (let i = 0; i < count; i += 1) {
    members.set(100 + i, {
      id: 100 + i,
      name: `M${i}`,
      gfx: 1,
      colors: [0, 0, 0],
      accessories: ",,,,",
      hp: { cur: 1, max: 1 },
      level: 1,
      ...extra,
    } as PartyMember);
  }
  return {
    ...world(),
    party: {
      leaderId: 100,
      leaderName: "M0",
      members,
      invite: null,
      following: null,
      locations: [],
    },
  } as SessionState;
}

describe("selectPlayerActions", () => {
  it("offers all social actions without guild", () => {
    expect(ids(world())).toEqual([
      "whisper",
      "partyInvite",
      "addFriend",
      "addEnemy",
      "exchange",
    ]);
  });

  it("offers guild invite only with right", () => {
    expect(ids(guildWorld("1"))).toContain("guildInvite");
    expect(ids(guildWorld("8"))).toContain("guildInvite");
    expect(ids(guildWorld("2"))).not.toContain("guildInvite");
    expect(ids(guildWorld("0"))).not.toContain("guildInvite");
    expect(ids(guildWorld("1"), "Dcdos", 39)).not.toContain("guildInvite");
    const action = selectPlayerActions(
      { id: 77, name: "Otro" },
      guildWorld("1"),
    ).find((a) => a.id === "guildInvite");
    expect(action?.intent).toEqual({ type: "inviteToGuild", name: "Otro" });
  });

  it("offers only whisper in a fight", () => {
    const state = { ...world(), fight: makeFight() };
    expect(ids(state)).toEqual(["whisper"]);
  });

  it("offers nothing on oneself", () => {
    expect(ids(world(), myName(), null)).toEqual([]);
    expect(ids(world(), "Otro", world().character?.id ?? -1)).toEqual([]);
  });

  it("hides party invite for members and full parties", () => {
    expect(ids(partyOf(2), "M1", 101)).not.toContain("partyInvite");
    expect(ids(partyOf(2))).toContain("partyInvite");
    expect(ids(partyOf(8))).not.toContain("partyInvite");
  });

  it("hides exchange without id", () => {
    expect(ids(world(), "Otro", null)).not.toContain("exchange");
  });
});

describe("parseChatLinks", () => {
  it("detects position links", () => {
    expect(parseChatLinks("ve a [-5,12] o [3, 4] ya")).toEqual([
      { t: "text", v: "ve a " },
      { t: "pos", x: -5, y: 12 },
      { t: "text", v: " o " },
      { t: "pos", x: 3, y: 4 },
      { t: "text", v: " ya" },
    ]);
    expect(parseChatLinks("[1,a]")).toEqual([{ t: "text", v: "[1,a]" }]);
  });

  it("detects known player names as whole words", () => {
    expect(parseChatLinks("hola Ana y Anabel", ["Ana", "Anabel"])).toEqual([
      { t: "text", v: "hola " },
      { t: "player", name: "Ana" },
      { t: "text", v: " y " },
      { t: "player", name: "Anabel" },
    ]);
    expect(parseChatLinks("Banana", ["Ana"])).toEqual([
      { t: "text", v: "Banana" },
    ]);
  });
});
