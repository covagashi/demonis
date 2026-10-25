import { out } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import { autoReplies, type Effect } from "../../src/session/autoReplies";
import { SpacedSender } from "../../src/session/spacedSend";
import type { SessionState } from "../../src/state/types";
import { feed, packet, worldState } from "../helpers";

const withList = (s: SessionState): SessionState =>
  feed(reduce, s, ["QL+613;0|556;1"]);

describe("quests state", () => {
  it("QL and QS fill the state", () => {
    let s = withList(worldState());
    expect(s.quests.list).toEqual([
      { id: 613, done: false },
      { id: 556, done: true },
    ]);
    s = feed(reduce, s, ["QS613|1201|3994,0|||32014;"]);
    expect(s.quests.details.get(613)?.currentStep).toBe(1201);
    expect(s.quests.stale).toBe(false);
  });

  it("Im055 marks journal stale", () => {
    const base = withList(worldState());
    for (const line of ["Im054;613", "Im055;181", "Im056;181"]) {
      expect(feed(reduce, base, [line]).quests.stale).toBe(true);
    }
    // Otros avisos no la marcan.
    expect(feed(reduce, base, ["Im021;1~8528"]).quests.stale).toBe(false);
    // Un nuevo QL la limpia.
    const stale = feed(reduce, base, ["Im055;181"]);
    expect(feed(reduce, stale, ["QL+613;1"]).quests.stale).toBe(false);
  });

  it("Frigost completion and fouiller notices mark stale", () => {
    const base = withList(worldState());
    const done =
      "cs<font color='#B9121B'>Misión terminada : La maire de glace</font>";
    const search =
      "cs<font color='#B9121B'>Búsqueda terminada : 1 acción(es) de misión registrada(s).</font>";
    const none =
      "cs<font color='#B9121B'>Actualmente no se busca ningún préstamo de misión.</font>";
    expect(feed(reduce, base, [done]).quests.stale).toBe(true);
    expect(feed(reduce, base, [search]).quests.stale).toBe(true);
    expect(feed(reduce, base, [none]).quests.stale).toBe(false);
  });
});

describe("quest intents", () => {
  const run = (s: SessionState, intent: Parameters<typeof handleIntent>[1]) =>
    handleIntent(s, intent, 1000);

  it("questsOpen sends QL and opens the journal; questsClose closes", () => {
    const o = run(worldState(), { type: "questsOpen" });
    expect(o.result.ok).toBe(true);
    expect(o.effects).toEqual([{ type: "send", line: "QL" }]);
    expect(o.state.quests.open).toBe(true);
    const c = run(o.state, { type: "questsClose" });
    expect(c.state.quests.open).toBe(false);
    expect(c.state.quests.openId).toBeNull();
  });

  it("questDetail only accepts ids from the list", () => {
    const s = withList(worldState());
    expect(run(s, { type: "questDetail", id: 999 }).result.ok).toBe(false);
    expect(run(worldState(), { type: "questDetail", id: 613 }).result.ok).toBe(
      false,
    );
    const good = run(s, { type: "questDetail", id: 613 });
    expect(good.effects).toEqual([
      { type: "send", line: out.quest.detail(613) },
    ]);
    expect(good.state.quests.openId).toBe(613);
  });

  it("questsRefresh sends QL and the open QS at most once per second", () => {
    const clock = createFakeClock(1000);
    const sent: Array<{ at: number; line: string }> = [];
    const sender = new SpacedSender({
      clock,
      send: (line) => sent.push({ at: clock.now(), line }),
    });
    const s = run(withList(worldState()), {
      type: "questDetail",
      id: 613,
    }).state;
    const fire = () => {
      for (const e of run(s, { type: "questsRefresh" }).effects) {
        if (e.type === "sendSpaced") {
          sender.request({ key: e.key, line: e.line, gapMs: e.gapMs });
        }
      }
    };
    fire();
    fire();
    expect(sent).toEqual([
      { at: 1000, line: "QL" },
      { at: 1000, line: "QS613" },
    ]);
    clock.advance(999);
    expect(sent).toHaveLength(2);
    clock.advance(1);
    expect(sent.map((x) => x.at)).toEqual([1000, 1000, 2000, 2000]);
  });

  it("stale with the journal open triggers a refresh effect", () => {
    let s = run(withList(worldState()), { type: "questsOpen" }).state;
    s = run(s, { type: "questDetail", id: 613 }).state;
    const pkt = packet("Im055;613");
    const next = reduce(s, pkt, 0);
    const lines = (effects: Effect[]) =>
      effects.flatMap((e) => (e.type === "sendSpaced" ? [e.line] : []));
    expect(lines(autoReplies(s, next, pkt))).toEqual(["QL", "QS613"]);
    // Con el diario cerrado no se pide nada.
    const closed = run(s, { type: "questsClose" }).state;
    const next2 = reduce(closed, pkt, 0);
    expect(autoReplies(closed, next2, pkt)).toEqual([]);
  });
});
