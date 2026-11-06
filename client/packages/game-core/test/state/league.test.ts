/**
 * Sprints 44 y 45: estado del Kolizeum con fantasmas y la liga (`YKZ|*`) e intenciones
 * `league*`. Líneas de `fixtures/golden/demonis/league.jsonl` (escritas desde
 * `docs/pvp-fantasma.md`, sin captura real).
 */

import type { ServerPacket } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { handleIntent } from "../../src/intents/index";
import { EMPTY_LANG } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { leagueClassName, selectLeague } from "../../src/selectors/league";
import {
  createLeagueState,
  LEAGUE_NOTICES_MAX,
  reduceLeague,
} from "../../src/state/league";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const R = "YKZ|R|2026-11|1014|0|1|0|1|20|37";
const R0 = "YKZ|R|2026-11|1000|0|0|0|0|20|0";
const L = "YKZ|L|1794823411;Dcuno;2;34;0;-9~1794820002;Dcdos;7;31;1;+12";

const withSpells = (s: SessionState, ids: number[]): SessionState => ({
  ...s,
  spells: {
    ...s.spells,
    byId: new Map(ids.map((id) => [id, { id, level: 1 }])),
  },
});

const world = (): SessionState => withSpells(worldState(), [141, 161, 3, 7]);

describe("estado de la liga", () => {
  it("starts empty", () => {
    const s = worldState();
    expect(s.demonis.league).toEqual(createLeagueState());
    const view = selectLeague(s, 0);
    expect(view.enabled).toBe(false);
    expect(view.queue.status).toBe("idle");
    expect(view.attacksLeft).toBe(20);
  });

  it("stores the score, the ghost configuration and the queue", () => {
    const s = feed(
      reduce,
      world(),
      [R, "YKZ|C|d|141,161", "YKZ|S|live|2"],
      5000,
    );
    const view = selectLeague(s, 5000);
    expect(view.enabled).toBe(true);
    expect(view.score).toMatchObject({
      season: "2026-11",
      rating: 1014,
      wins: 1,
      position: 37,
    });
    expect(view.attacksLeft).toBe(19);
    expect(view.nextDivisionRating).toBe(1100);
    expect(view.ghost).toEqual({ profile: "d", spells: [141, 161] });
    expect(view.ownSpells).toEqual([3, 7, 141, 161]);
    expect(view.queue).toEqual({
      status: "live",
      seconds: 2,
      secondsToGhost: 28,
    });
  });

  it("counts queue seconds between packets", () => {
    const s = feed(reduce, world(), ["YKZ|S|live|2"], 5000);
    expect(selectLeague(s, 8400).queue.seconds).toBe(5);
    expect(selectLeague(s, 8400).queue.secondsToGhost).toBe(25);
    const ghost = feed(reduce, s, ["YKZ|S|ghost|30"], 9000);
    expect(selectLeague(ghost, 9000).queue.secondsToGhost).toBeNull();
    const idle = feed(reduce, ghost, ["YKZ|S|idle|0"], 9500);
    expect(selectLeague(idle, 20000).queue.seconds).toBe(0);
  });

  it("keeps the opponent until the result and records both as notices", () => {
    let s = feed(reduce, world(), [R0, "YKZ|S|live|0"]);
    s = feed(reduce, s, ["YKZ|M|ghost|412|Dcuno|2|34|1080|0", "YKZ|S|idle|0"]);
    expect(selectLeague(s, 0).match).toMatchObject({
      mode: "ghost",
      name: "Dcuno",
    });
    s = feed(reduce, s, ["YKZ|E|ghost|1|+14|1014|0"]);
    const view = selectLeague(s, 0);
    expect(view.match).toBeNull();
    expect(view.result).toEqual({
      mode: "ghost",
      won: true,
      change: 14,
      rating: 1014,
      division: 0,
      count: 1,
    });
    expect(s.demonis.league.notices.map((n) => n.kind)).toEqual([
      "match",
      "result",
    ]);
    expect(s.demonis.league.notices[1]).toMatchObject({
      kind: "result",
      won: true,
      change: 14,
    });
  });

  it("forgets the previous opponent when a new search starts", () => {
    let s = feed(reduce, world(), ["YKZ|M|live|1|Dcuno|2|34|1080|0"]);
    s = feed(reduce, s, ["YKZ|S|live|0"]);
    expect(s.demonis.league.match).toBeNull();
  });

  it("records the defenses of my ghost, live and missed", () => {
    let s = feed(reduce, world(), [L]);
    expect(s.demonis.league.missedDefenses).toHaveLength(2);
    expect(s.demonis.league.notices).toEqual([
      { id: 1, kind: "missed", count: 2, wins: 1, losses: 1, change: 3 },
    ]);
    s = feed(reduce, s, ["YKZ|D|Dcdos|7|33|1|+12|1100|1"]);
    const view = selectLeague(s, 0);
    expect(view.defenses.map((d) => [d.attacker, d.at])).toEqual([
      ["Dcdos", null],
      ["Dcuno", 1794823411],
      ["Dcdos", 1794820002],
    ]);
    expect(s.demonis.league.notices[1]).toMatchObject({
      kind: "defense",
      attacker: "Dcdos",
      won: true,
      change: 12,
    });
  });

  it("does not raise a notice for an empty YKZ|L", () => {
    const s = feed(reduce, world(), ["YKZ|L|"]);
    expect(s.demonis.league.notices).toEqual([]);
  });

  it("tracks ranking and profile requests until they are answered", () => {
    let s = world();
    const asked = handleIntent(
      s,
      { type: "leagueRanking", scope: "d", filter: 1, page: 0 },
      0,
    );
    expect(asked.effects).toEqual([{ type: "send", line: "YKZ|T|d|1|0" }]);
    s = asked.state;
    expect(selectLeague(s, 0).rankingLoading).toBe(true);
    // Una página distinta no cierra la petición.
    s = feed(reduce, s, ["YKZ|T|g||0|0|"]);
    expect(selectLeague(s, 0).rankingLoading).toBe(true);
    s = feed(reduce, s, ["YKZ|T|d|1|0|1|1;518;Dcdos;7;33;1721;5;12;3"]);
    const view = selectLeague(s, 0);
    expect(view.rankingLoading).toBe(false);
    expect(view.ranking?.rows).toHaveLength(1);

    const profile = handleIntent(
      s,
      { type: "leagueProfile", playerId: 518 },
      0,
    );
    expect(profile.effects).toEqual([{ type: "send", line: "YKZ|P|518" }]);
    s = profile.state;
    expect(selectLeague(s, 0).profileLoading).toBe(true);
    s = feed(reduce, s, ["YKZ|P|518|Dcdos|7|33|1721|5|12|3|2026-10;4;6"]);
    expect(selectLeague(s, 0).profileLoading).toBe(false);
    expect(selectLeague(s, 0).profile?.history).toEqual([
      { season: "2026-10", division: 4, position: 6 },
    ]);
  });

  it("clears pending requests with notfound and keeps the last reject", () => {
    let s = handleIntent(
      world(),
      { type: "leagueProfile", playerId: 9 },
      0,
    ).state;
    s = feed(reduce, s, ["YKZ|X|notfound", "YKZ|X|notfound"]);
    expect(selectLeague(s, 0).profileLoading).toBe(false);
    expect(s.demonis.league.lastReject).toEqual({
      code: "notfound",
      count: 2,
    });
  });

  it("keeps only the latest notices", () => {
    const lines = Array.from(
      { length: LEAGUE_NOTICES_MAX + 3 },
      () => "YKZ|X|busy",
    );
    const s = feed(reduce, world(), lines);
    expect(s.demonis.league.notices).toHaveLength(LEAGUE_NOTICES_MAX);
    expect(s.demonis.league.notices.at(-1)?.id).toBe(LEAGUE_NOTICES_MAX + 3);
  });

  it("resets on char.selected", () => {
    const s = feed(reduce, world(), [R, "YKZ|S|live|1", L]);
    const reset = reduceLeague(s, { kind: "char.selected" } as ServerPacket, 0);
    expect(reset.demonis.league).toEqual(createLeagueState());
  });

  it("names classes from the lang, including the modern ones", () => {
    const lang = { classes: { G: { "2": { sn: "Ecaflip" } } } };
    expect(leagueClassName(2, lang)).toBe("Ecaflip");
    expect(leagueClassName(99, lang)).toBe("");
    expect(leagueClassName(2, EMPTY_LANG)).toBe("");
    expect(leagueClassName(21, EMPTY_LANG)).not.toBe("");
  });
});

describe("leagueJoin y leagueLeave", () => {
  it("sends YKZ|J and refuses a second join", () => {
    const o = handleIntent(world(), { type: "leagueJoin" }, 0);
    expect(o.result).toEqual({ ok: true });
    expect(o.effects).toEqual([{ type: "send", line: "YKZ|J" }]);
    const queued = feed(reduce, world(), ["YKZ|S|live|1"]);
    expect(handleIntent(queued, { type: "leagueJoin" }, 0).result).toEqual({
      ok: false,
      reason: "busy",
    });
  });

  it("refuses to join in a fight", () => {
    const base = world();
    const inFight = {
      ...base,
      fight: { id: 1 } as unknown as SessionState["fight"],
    };
    expect(handleIntent(inFight, { type: "leagueJoin" }, 0).result).toEqual({
      ok: false,
      reason: "fight",
    });
  });

  it("refuses to join with an exchange open", () => {
    const busy = feed(reduce, world(), ["ECK5"]);
    expect(handleIntent(busy, { type: "leagueJoin" }, 0).result).toEqual({
      ok: false,
      reason: "busy",
    });
  });

  it("refuses outside the world", () => {
    const login = { ...world(), phase: "login" } as SessionState;
    expect(handleIntent(login, { type: "leagueJoin" }, 0).result).toEqual({
      ok: false,
      reason: "phase",
    });
  });

  it("leaves only when queued", () => {
    expect(handleIntent(world(), { type: "leagueLeave" }, 0).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    const queued = feed(reduce, world(), ["YKZ|S|ghost|31"]);
    const o = handleIntent(queued, { type: "leagueLeave" }, 0);
    expect(o.effects).toEqual([{ type: "send", line: "YKZ|Q" }]);
  });

  it("asks for the state", () => {
    const o = handleIntent(world(), { type: "leagueInfo" }, 0);
    expect(o.effects).toEqual([{ type: "send", line: "YKZ|I" }]);
  });
});

describe("leagueConfigure", () => {
  const configure = (profile: "a" | "d" | "r", spells?: number[]) =>
    handleIntent(world(), { type: "leagueConfigure", profile, spells }, 0);

  it("sends the profile and up to 3 spells the character has", () => {
    expect(configure("r", [141, 161, 3]).effects).toEqual([
      { type: "send", line: "YKZ|C|r|141,161,3" },
    ]);
    expect(configure("a").effects).toEqual([
      { type: "send", line: "YKZ|C|a|" },
    ]);
  });

  it("refuses more than 3 spells, repeated spells and spells it does not have", () => {
    const invalid = { ok: false, reason: "invalid" };
    expect(configure("a", [141, 161, 3, 7]).result).toEqual(invalid);
    expect(configure("a", [141, 141]).result).toEqual(invalid);
    expect(configure("a", [999]).result).toEqual(invalid);
    expect(configure("x" as "a").result).toEqual(invalid);
  });
});

describe("leagueRanking", () => {
  const ranking = (
    scope: "g" | "d" | "c",
    filter?: number | null,
    page?: number,
  ) => handleIntent(world(), { type: "leagueRanking", scope, filter, page }, 0);

  it("builds the three scopes", () => {
    expect(ranking("g").effects).toEqual([
      { type: "send", line: "YKZ|T|g||0" },
    ]);
    expect(ranking("c", 7, 2).effects).toEqual([
      { type: "send", line: "YKZ|T|c|7|2" },
    ]);
  });

  it("refuses an inconsistent filter or a bad page", () => {
    const invalid = { ok: false, reason: "invalid" };
    expect(ranking("d").result).toEqual(invalid);
    expect(ranking("d", 1, -1).result).toEqual(invalid);
    expect(ranking("g", 1).result).toEqual({ ok: true });
  });
});
