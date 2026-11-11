/**
 * Sprint 53 (H79): el resultado de la pelea congela los retos al llegar el `GE`, como el Flash
 * (`GameIn.as:960`, `challenges.deepClone()`), y los conserva tras el `GDM`.
 */

import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { EMPTY_LANG } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectFightResultView } from "../../src/selectors/fightResult";
import type { SessionState } from "../../src/state/types";
import { add, fighterMonster, fighterPlayer, gm } from "../actors/wires";
import { enterWorld, OWN_ID } from "../movement/harness";

const T0 = 5000;
const FCTX = { ...DEFAULT_PARSE_CONTEXT, fighting: true };
const GE =
  "GE7547;0|38|0|2;38;Dcuno;7;160;0;7300;10138;10500;649;;;519~3,362~3,6589~1;122|0;-1;31;2;0;1;0;0;0;;;;|";

function line(s: SessionState, raw: string): SessionState {
  return reduce(s, parseServer(raw, FCTX), T0);
}

function fighting(): SessionState {
  let s = enterWorld().session.getState();
  s = line(s, "GJK2|0|1|0|30000|4");
  s = reduce(
    s,
    gm(
      add(
        fighterPlayer({ id: OWN_ID, cell: 28, team: 0, lp: 100, ap: 6, mp: 3 }),
      ),
      add(
        fighterMonster({ id: -1, cell: 100, team: 1, lp: 300, ap: 5, mp: 2 }),
      ),
    ),
    T0,
  );
  return reduce(s, { kind: "fight.start" }, T0);
}

describe("fight result challenges (sprint 53, H79)", () => {
  it("freezes the challenges of the fight when GE arrives", () => {
    let s = fighting();
    s = line(s, "Gd2;0;;15;0;15;0;");
    s = line(s, "Gd7;0;;50;0;50;0;");
    s = line(s, "GdOK2");
    s = line(s, "GdKO7;50%;1");
    s = line(s, GE);
    const result = s.fight?.result;
    if (result == null) throw new Error("sin resultado");
    const view = selectFightResultView(result, s, EMPTY_LANG);
    expect(view.challenges).toEqual([
      { type: 2, status: "ok", xpBonus: 15, dropBonus: 15 },
      { type: 7, status: "ko", xpBonus: 50, dropBonus: 50 },
    ]);
    // Un `GdKO` tardío ya no cambia el resultado mostrado.
    s = line(s, "GdKO2;15%;1");
    expect(
      selectFightResultView(result, s, EMPTY_LANG).challenges[0],
    ).toMatchObject({ type: 2, status: "ok" });
  });

  it("keeps them after GDM clears the fight, and is empty without challenges", () => {
    let s = fighting();
    s = line(s, "Gd2;0;;15;0;15;0;");
    s = line(s, "GdOK2");
    s = line(s, GE);
    s = line(s, "GDM|10000|0802221745|");
    expect(s.fight).toBeNull();
    const result = s.lastFightResult;
    if (result === null) throw new Error("sin resultado");
    expect(selectFightResultView(result, s, EMPTY_LANG).challenges).toEqual([
      { type: 2, status: "ok", xpBonus: 15, dropBonus: 15 },
    ]);
    let bare = fighting();
    bare = line(bare, GE);
    const bareResult = bare.fight?.result;
    if (bareResult == null) throw new Error("sin resultado");
    expect(
      selectFightResultView(bareResult, bare, EMPTY_LANG).challenges,
    ).toEqual([]);
  });
});
