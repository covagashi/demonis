import {
  createFakeClock,
  createInitialState,
  type Intent,
  type IntentResult,
  type Session,
  type SessionState,
} from "@dc/game-core";
import type { ServerPacket } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import type { TelemetryEvent } from "../../src/contract/api";
import {
  CRAFT_ANSWER_MS,
  createGameWatch,
  EXPECTED,
  HARVEST_GRACE_MS,
  USE_ANSWER_MS,
} from "../../src/renderer/telemetry/gameWatch";

function world(): SessionState {
  const s = createInitialState("h1");
  return {
    ...s,
    phase: "world",
    character: { id: 7, name: "Dcuno" } as SessionState["character"],
    jobs: {
      list: [
        {
          jobId: 24,
          clientIndex: 0,
          level: 10,
          xp: { min: 0, cur: 0, next: 1 },
          skills: [{ skillId: 24, min: 1, max: 2, time: 3000, craft: false }],
          options: { cheap: false, freeOnFail: false, noResource: false },
          publicSlots: 0,
        },
      ],
    },
  };
}

function withCraft(s: SessionState, noRecipe: boolean): SessionState {
  return {
    ...s,
    world: {
      ...s.world,
      craft: {
        skillId: 15,
        slots: 2,
        ingredients: new Map([[100, 2]]),
        templates: new Map([[100, 303]]),
        result: null,
        repeat: null,
        pendingRepeat: null,
        repeatEnd: null,
        noRecipe,
        crafted: 0,
        lastRecipe: null,
        bank: null,
      },
    },
  };
}

function setup(initial: SessionState) {
  const clock = createFakeClock(1000);
  const events: TelemetryEvent[] = [];
  const crumbs: string[] = [];
  const watch = createGameWatch(
    {
      report: (e) => events.push(e),
      breadcrumb: (t) => crumbs.push(t),
      setContext: () => {},
    },
    clock,
  );
  let state = initial;
  const listeners: Array<(s: SessionState) => void> = [];
  let next: IntentResult = { ok: true };
  const inner: Session = {
    id: "h1",
    getState: () => state,
    subscribe: (l) => {
      listeners.push(l);
      return () => {};
    },
    do: (_i: Intent) => next,
    dispose: () => {},
  };
  const session = watch.watch(inner);
  const packet = watch.observePacket("h1");
  return {
    clock,
    events,
    crumbs,
    session,
    packet: (p: ServerPacket, line = "X") => packet(p, line),
    setState(s: SessionState) {
      state = s;
      for (const l of listeners) l(s);
    },
    refuseNext(reason: string) {
      next = { ok: false, reason } as IntentResult;
    },
  };
}

describe("gameWatch (sprint 41)", () => {
  it("craft without answer is reported after 5 s; with answer it is not", () => {
    const t = setup(withCraft(world(), false));
    t.session.do({ type: "craft" });
    t.clock.advance(CRAFT_ANSWER_MS - 1);
    expect(t.events).toEqual([]);
    t.clock.advance(1);
    expect(t.events.map((e) => e.kind)).toEqual(["job.craftNoAnswer"]);
    expect(t.events[0]?.data).toMatchObject({ skill: 15, recipe: "303*2" });

    const u = setup(withCraft(world(), false));
    u.session.do({ type: "craft" });
    u.packet({ kind: "job.craftResult", ok: true, templateId: 44 });
    u.clock.advance(CRAFT_ANSWER_MS * 2);
    expect(u.events).toEqual([]);
  });

  it("client and server disagree on the recipe", () => {
    const t = setup(withCraft(world(), false));
    t.session.do({ type: "craft" });
    t.packet({ kind: "job.craftResult", ok: false, reason: "invalid" });
    expect(t.events.map((e) => e.kind)).toEqual(["job.craftRejected"]);

    const u = setup(withCraft(world(), true));
    u.session.do({ type: "craftRepeat", times: 3 });
    u.packet({ kind: "job.craftResult", ok: true, templateId: 44 });
    expect(u.events.map((e) => e.kind)).toEqual(["job.recipeUnknownToClient"]);
    expect(u.events[0]?.data).toMatchObject({ template: 44 });
  });

  it("job skill refused by the server or left without answer", () => {
    const t = setup(world());
    t.session.do({ type: "useObject", cell: 200, skillId: 24 });
    t.packet({
      kind: "move.action",
      gaId: null,
      type: 0,
      actorId: null,
      params: "",
    });
    expect(t.events.map((e) => e.kind)).toEqual(["job.useRefused"]);

    const u = setup(world());
    u.session.do({ type: "useObject", cell: 200, skillId: 24 });
    u.clock.advance(USE_ANSWER_MS);
    expect(u.events.map((e) => e.kind)).toEqual(["job.useNoAnswer"]);

    const v = setup(world());
    v.session.do({ type: "useObject", cell: 200, skillId: 24 });
    v.packet({
      kind: "move.action",
      gaId: 3,
      type: 501,
      actorId: 7,
      params: "200,3000",
    });
    v.clock.advance(USE_ANSWER_MS);
    // Una skill que no es de oficio (una puerta, un zaap) no se vigila.
    v.session.do({ type: "useObject", cell: 10, skillId: 114 });
    v.clock.advance(USE_ANSWER_MS);
    expect(v.events).toEqual([]);
  });

  it("harvest that never ends", () => {
    const base = world();
    const t = setup(base);
    t.setState({
      ...base,
      world: {
        ...base.world,
        harvest: {
          cell: 200,
          startedAt: 1000,
          durationMs: 3000,
          endedAt: null,
          lastGain: null,
        },
      },
    });
    t.clock.advance(3000 + HARVEST_GRACE_MS);
    expect(t.events.map((e) => e.kind)).toEqual(["job.harvestStuck"]);
  });

  it("actions the server always answers", () => {
    const t = setup(world());
    t.session.do({ type: "talkTo", actorId: -3 });
    t.session.do({ type: "openNpcShop", actorId: -4 });
    t.packet({ kind: "exchange.create", type: 0, data: null });
    t.clock.advance(EXPECTED.talkTo?.ms ?? 0);
    expect(t.events.map((e) => `${e.kind}:${e.msg}`)).toEqual([
      "ui.noAnswer:talkTo sin respuesta",
    ]);
  });

  it("protocol anomalies, refused intents and breadcrumbs", () => {
    const t = setup(world());
    t.packet({ kind: "unknown" } as ServerPacket, "Zz123");
    t.refuseNext("busy");
    t.session.do({ type: "craft" });
    t.refuseNext("tooFast");
    t.session.do({ type: "moveTo", cell: 3 });
    expect(t.events.map((e) => `${e.kind}:${e.msg}`)).toEqual([
      "protocol.unknown:Zz",
      "ui.intentRefused:craft: busy",
    ]);
    expect(t.crumbs).toEqual([
      "h1 do craft -> busy",
      "h1 do moveTo -> tooFast",
    ]);
  });
});
