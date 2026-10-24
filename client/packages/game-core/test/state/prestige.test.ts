/**
 * Sprint 28 T2: estado de Prestigio, barra de experiencia y espaciado de las peticiones `YPR`.
 * Líneas reales de `fixtures/golden/demonis/prestige-*.jsonl` (charId 38, Dcuno, nivel 200).
 */

import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import { selectXpBar } from "../../src/selectors/hud";
import { SpacedSender } from "../../src/session/spacedSend";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const ZPR_S =
  "ZPR|S|38|Dcuno|200|0|10|0|3703616000|3703616000|0|1|0,0,0,0,0,0|100,10,0,0,0,0";
const ZPR_C =
  "ZPR|C|38|1;3703616000;100,10,0,0,0,0;|2;4629520000;150,20,0,0,0,0;|3;5555424000;200,30,5,0,0,0;";

const level = (state: SessionState, value: number): SessionState => {
  if (state.character === null) throw new Error("sin personaje");
  return { ...state, character: { ...state.character, level: value } };
};

describe("selectXpBar", () => {
  it("selectXpBar switches to prestige at level 200", () => {
    const base = worldState();
    expect(selectXpBar(base)).toEqual({ mode: "level", progress: 0 });
    // Nivel 200 sin ZPR|S: sigue en modo nivel.
    expect(selectXpBar(level(base, 200)).mode).toBe("level");
    const s = feed(reduce, level(base, 200), [
      "ZPR|S|38|Dcuno|200|3|10|1851808000|7407232000|5555424000|2500|1|200,30,5,0,0,0|250,40,5,0,0,0",
    ]);
    expect(selectXpBar(s)).toEqual({
      mode: "prestige",
      rank: 3,
      progress: 0.25,
    });
    // Por debajo de 200 el Prestigio no pinta la barra.
    expect(selectXpBar(level(s, 199)).mode).toBe("level");
    // Desactivado.
    const off = feed(reduce, level(base, 200), [
      "ZPR|S|38|Dcuno|200|3|10|1|2|1|2500|0|0,0,0,0,0,0|0,0,0,0,0,0",
    ]);
    expect(selectXpBar(off).mode).toBe("level");
    // Rango máximo.
    const max = feed(reduce, level(base, 200), [
      "ZPR|S|38|Dcuno|200|10|10|1|0|0|10000|1|0,0,0,0,0,0|0,0,0,0,0,0",
    ]);
    expect(selectXpBar(max).mode).toBe("level");
  });
});

describe("SpacedSender", () => {
  it("spaces YPR requests at least 350 ms apart", () => {
    const clock = createFakeClock(1000);
    const sent: Array<{ at: number; line: string }> = [];
    const sender = new SpacedSender({
      clock,
      send: (line) => sent.push({ at: clock.now(), line }),
    });
    sender.request({ key: "prestige", line: "YPR|OPEN", gapMs: 350 });
    sender.request({ key: "prestige", line: "YPR|OPEN", gapMs: 350 });
    expect(sent).toEqual([{ at: 1000, line: "YPR|OPEN" }]);
    clock.advance(349);
    expect(sent).toHaveLength(1);
    clock.advance(1);
    expect(sent).toEqual([
      { at: 1000, line: "YPR|OPEN" },
      { at: 1350, line: "YPR|OPEN" },
    ]);
    // Pasado el hueco, sale en el acto.
    clock.advance(1000);
    sender.request({ key: "prestige", line: "YPR|STATE", gapMs: 350 });
    expect(sent.at(-1)).toEqual({ at: 2350, line: "YPR|STATE" });
  });

  it("a weak request never replaces a pending one", () => {
    const clock = createFakeClock(0);
    const sent: string[] = [];
    const sender = new SpacedSender({ clock, send: (l) => sent.push(l) });
    sender.request({ key: "p", line: "YPR|STATE", gapMs: 350 });
    sender.request({ key: "p", line: "YPR|OPEN", gapMs: 350 });
    sender.request({ key: "p", line: "YPR|STATE", gapMs: 350, weak: true });
    clock.advance(400);
    expect(sent).toEqual(["YPR|STATE", "YPR|OPEN"]);
  });

  it("dispose cancels the pending request", () => {
    const clock = createFakeClock(0);
    const sent: string[] = [];
    const sender = new SpacedSender({ clock, send: (l) => sent.push(l) });
    sender.request({ key: "p", line: "a", gapMs: 350 });
    sender.request({ key: "p", line: "b", gapMs: 350 });
    sender.dispose();
    clock.advance(1000);
    expect(sent).toEqual(["a"]);
  });
});

describe("prestige reducer", () => {
  it("ZPR S keeps catalog tiers", () => {
    let s = feed(reduce, worldState(), [ZPR_S, ZPR_C]);
    expect(s.demonis.prestige?.tiers).toHaveLength(3);
    expect(s.demonis.prestige?.rank).toBe(0);
    s = feed(reduce, s, [
      "ZPR|S|38|Dcuno|200|1|10|5|4629520000|4629519995|0|1|100,10,0,0,0,0|150,20,0,0,0,0",
    ]);
    expect(s.demonis.prestige?.rank).toBe(1);
    expect(s.demonis.prestige?.bonus.vitality).toBe(100);
    expect(s.demonis.prestige?.tiers).toHaveLength(3);
  });

  it("starts as null, ignores another character and a catalog without state", () => {
    expect(worldState().demonis.prestige).toBeNull();
    const other = feed(reduce, worldState(), [
      ZPR_S.replace("ZPR|S|38|", "ZPR|S|99|"),
    ]);
    expect(other.demonis.prestige).toBeNull();
    const early = feed(reduce, worldState(), [ZPR_C]);
    expect(early.demonis.prestige).toBeNull();
    const mine = feed(reduce, worldState(), [ZPR_S]);
    const ignored = feed(reduce, mine, [ZPR_C.replace("|38|", "|99|")]);
    expect(ignored.demonis.prestige?.tiers).toBeNull();
  });

  it("clears on a new character selection", () => {
    const s = feed(reduce, worldState(), [ZPR_S]);
    const again = feed(reduce, s, ["ASK|38|Dcuno|1|8|0|80|-1|-1|-1|"]);
    expect(again.demonis.prestige).toBeNull();
  });
});

describe("prestige intents", () => {
  it("prestigeOpen and prestigeRefresh emit spaced YPR lines", () => {
    const open = handleIntent(worldState(), { type: "prestigeOpen" }, 0);
    expect(open.result).toEqual({ ok: true });
    expect(open.effects).toEqual([
      { type: "sendSpaced", key: "prestige", line: "YPR|OPEN", gapMs: 350 },
    ]);
    const refresh = handleIntent(worldState(), { type: "prestigeRefresh" }, 0);
    expect(refresh.effects).toEqual([
      {
        type: "sendSpaced",
        key: "prestige",
        line: "YPR|STATE",
        gapMs: 350,
        weak: true,
      },
    ]);
  });

  it("refuses outside the world", () => {
    const s = { ...worldState(), phase: "charPick" as const };
    const o = handleIntent(s, { type: "prestigeOpen" }, 0);
    expect(o.result).toEqual({ ok: false, reason: "phase" });
    expect(o.effects).toEqual([]);
  });
});
