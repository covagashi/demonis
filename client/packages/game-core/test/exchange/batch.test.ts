/**
 * Operaciones en lote del banco (sprint 22 T4). Sesión falsa con el reducer y las intenciones
 * reales, reloj simulado y un servidor simulado que responde cuando el test lo decide; la ráfaga
 * real sale de `fixtures/golden/exchange/bank-burst.jsonl`.
 */

import { parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import {
  type BatchProgress,
  createBatchRunner,
  getExchangeSort,
  MAX_IN_FLIGHT,
  normalizeName,
  planTransfer,
  setExchangeSort,
  sortView,
} from "../../src/exchange/batch";
import { handleIntent } from "../../src/intents";
import type { Intent } from "../../src/intents/types";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import type { Session } from "../../src/session/createSession";
import type { ItemInstance, SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const raw = import.meta.glob("../../../../fixtures/golden/exchange/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function goldenIn(file: string): string[] {
  const entry = Object.entries(raw).find(([p]) => p.endsWith(file));
  expect(entry, `falta exchange/${file}`).toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => parseRecord(l))
    .filter((r) => r.dir === "in" && r.ch === "game")
    .map((r) => r.line);
}

function oako(guid: number, tpl: number, qty: number, pos = ""): string {
  return `OAKO${guid.toString(16)}~${tpl.toString(16)}~${qty.toString(16)}~${pos}~~100;`;
}

function bankState(bag: string[]): SessionState {
  return feed(reduce, worldState(), [...bag, "ECK5", "EL"]);
}

function setup(initial: SessionState) {
  const clock = createFakeClock(0);
  let state = initial;
  const listeners = new Set<(s: SessionState) => void>();
  const sent: string[] = [];
  function deliver(line: string): void {
    const next = feed(reduce, state, [line], clock.now());
    if (next === state) return;
    state = next;
    for (const cb of [...listeners]) cb(next);
  }
  const session = {
    id: "h1",
    getState: () => state,
    subscribe(cb: (s: SessionState) => void) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    do(intent: Intent) {
      const out = handleIntent(state, intent, clock.now());
      const effect = out.effects.find((e) => e.type === "send");
      if (out.result.ok && effect?.type === "send") sent.push(effect.line);
      return out.result;
    },
  } as unknown as Session;
  return { clock, session, sent, deliver };
}

function planOf(guids: number[], qty = 1) {
  return guids.map((guid) => ({ guid, quantity: qty, sign: "+" as const }));
}

describe("planTransfer", () => {
  const lang: LangData = {
    items: {
      I: {
        u: { 1: { n: "Pan de Ámbar", t: 10 }, 2: { n: "Espada", t: 20 } },
        t: { 10: { t: 3 }, 20: { t: 2 } },
      },
    },
  };
  const item = (guid: number, templateId: number, position: number) =>
    ({
      guid,
      templateId,
      quantity: guid,
      position,
      effects: [],
      rarity: { raw: 0, tier: 0 },
      raw: "",
    }) as ItemInstance;

  it("plans only unequipped items", () => {
    const items = [item(1, 1, -1), item(2, 2, 1), item(3, 1, -1)];
    expect(planTransfer("bag", items)).toEqual([
      { guid: 1, quantity: 1, sign: "+" },
      { guid: 3, quantity: 3, sign: "+" },
    ]);
    // Del almacén a la mochila no se mira `position` y el signo es `-`.
    expect(planTransfer("storage", items).map((e) => e.sign)).toEqual([
      "-",
      "-",
      "-",
    ]);
  });

  it("filters by category and accent-insensitive name", () => {
    const items = [item(1, 1, -1), item(2, 2, -1)];
    expect(planTransfer("bag", items, { category: 2 }, lang)).toHaveLength(1);
    expect(
      planTransfer("bag", items, { query: " AMBAR" }, lang).map((e) => e.guid),
    ).toEqual([1]);
    expect(normalizeName("Pan de Ámbar")).toBe("pan de ambar");
  });
});

describe("BatchRunner", () => {
  it("runner waits for confirmation before next", () => {
    const { clock, session, sent, deliver } = setup(
      bankState([oako(100, 1, 5), oako(101, 1, 5)]),
    );
    const runner = createBatchRunner({
      session,
      clock,
      plan: planOf([100, 101], 5),
      maxInFlight: 1,
    });
    runner.start();
    expect(sent).toEqual(["EMO+100|5"]);
    clock.advance(2000);
    expect(sent).toHaveLength(1);
    deliver("EsKO+100|5|1|");
    deliver("OR100");
    expect(sent).toEqual(["EMO+100|5", "EMO+101|5"]);
    expect(runner.progress()).toMatchObject({ done: 1, state: "running" });
    deliver("EsKO+101|5|1|");
    deliver("OR101");
    expect(runner.progress()).toEqual({
      done: 2,
      skipped: 0,
      total: 2,
      state: "finished",
    });
    expect(clock.pending()).toBe(0);
  });

  it("runner skips after timeout and continues", () => {
    const { clock, session, sent, deliver } = setup(
      bankState([oako(100, 1, 5), oako(101, 1, 5)]),
    );
    const seen: BatchProgress[] = [];
    const runner = createBatchRunner({
      session,
      clock,
      plan: planOf([100, 101], 5),
      maxInFlight: 1,
    });
    runner.subscribe((p) => seen.push(p));
    runner.start();
    clock.advance(2999);
    expect(sent).toHaveLength(1);
    clock.advance(1);
    expect(sent).toEqual(["EMO+100|5", "EMO+101|5"]);
    expect(runner.progress()).toMatchObject({ done: 0, skipped: 1 });
    deliver("EsKO+101|5|1|");
    deliver("OR101");
    expect(runner.progress()).toEqual({
      done: 1,
      skipped: 1,
      total: 2,
      state: "finished",
    });
    expect(seen.at(-1)?.state).toBe("finished");
  });

  it("runner aborts on EV", async () => {
    const { clock, session, sent, deliver } = setup(
      bankState([oako(100, 1, 5), oako(101, 1, 5)]),
    );
    const runner = createBatchRunner({
      session,
      clock,
      plan: planOf([100, 101], 5),
      maxInFlight: 1,
    });
    runner.start();
    deliver("EV");
    expect(runner.progress().state).toBe("aborted");
    expect(sent).toHaveLength(1);
    expect(clock.pending()).toBe(0);
    expect((await runner.finished).state).toBe("aborted");
  });

  it("aborts on abort() and does not start without an open bank", () => {
    const a = setup(bankState([oako(100, 1, 5), oako(101, 1, 5)]));
    const runner = createBatchRunner({
      session: a.session,
      clock: a.clock,
      plan: planOf([100, 101], 5),
      maxInFlight: 1,
    });
    runner.start();
    runner.abort();
    a.deliver("EsKO+100|5|1|");
    a.deliver("OR100");
    expect(a.sent).toHaveLength(1);
    expect(runner.progress()).toMatchObject({ done: 0, state: "aborted" });

    const b = setup(feed(reduce, worldState(), [oako(100, 1, 5)]));
    const idle = createBatchRunner({
      session: b.session,
      clock: b.clock,
      plan: planOf([100], 5),
    });
    idle.start();
    expect(b.sent).toHaveLength(0);
    expect(idle.progress().state).toBe("aborted");
  });

  it("confirms a partial deposit that comes back with a new bank guid", () => {
    const { clock, session, deliver } = setup(bankState([oako(100, 1, 10)]));
    const runner = createBatchRunner({
      session,
      clock,
      plan: planOf([100], 4),
    });
    runner.start();
    deliver("EsKO+900|4|1|");
    deliver("OQ100|6");
    expect(runner.progress()).toMatchObject({ done: 1, state: "finished" });
  });

  it("takes items back with a minus plan", () => {
    const { clock, session, sent, deliver } = setup(bankState([]));
    deliver("EsKO+900|3|1|");
    const runner = createBatchRunner({
      session,
      clock,
      plan: [{ guid: 900, quantity: 3, sign: "-" }],
    });
    runner.start();
    expect(sent).toEqual(["EMO-900|3"]);
    deliver("EsKO-900");
    expect(runner.progress()).toMatchObject({ done: 1, state: "finished" });
  });

  it("confirms the real bank-burst golden with MAX_IN_FLIGHT = 4", () => {
    expect(MAX_IN_FLIGHT).toBe(4);
    const lines = goldenIn("bank-burst.jsonl");
    // Respuestas por guid: de cada `EsKO+<guid>` hasta el siguiente `EsK`.
    const replies = new Map<number, string[]>();
    let current: string[] | null = null;
    for (const line of lines) {
      const m = /^EsKO\+(\d+)\|/.exec(line);
      if (m !== null) {
        current = [];
        replies.set(Number(m[1]), current);
      }
      current?.push(line);
    }
    const guids = [...replies.keys()];
    expect(guids).toHaveLength(20);

    const { clock, session, sent, deliver } = setup(
      bankState(guids.map((g, i) => oako(g, 0x100 + i, 1))),
    );
    let inFlight = 0;
    let peak = 0;
    const runner = createBatchRunner({ session, clock, plan: planOf(guids) });
    const origDo = session.do.bind(session);
    // El servidor responde 20 ms después de cada envío, en orden de llegada.
    session.do = (intent) => {
      const result = origDo(intent);
      if (result.ok && intent.type === "storeItem") {
        inFlight++;
        peak = Math.max(peak, inFlight);
        clock.setTimeout(() => {
          inFlight--;
          for (const l of replies.get(intent.guid) ?? []) deliver(l);
        }, 20);
      }
      return result;
    };
    runner.start();
    expect(sent).toEqual(guids.slice(0, 4).map((g) => `EMO+${g}|1`));
    clock.advance(20);
    expect(sent.length).toBeGreaterThan(4);
    clock.advance(1000);
    expect(sent).toEqual(guids.map((g) => `EMO+${g}|1`));
    expect(peak).toBe(4);
    expect(runner.progress()).toEqual({
      done: 20,
      skipped: 0,
      total: 20,
      state: "finished",
    });
  });
});

describe("sortView", () => {
  const lang: LangData = {
    items: {
      I: {
        u: {
          1: { n: "Zeta", t: 10, l: 5 },
          2: { n: "ámbar", t: 20, l: 50 },
          3: { n: "Beta", t: 10, l: 5 },
        },
        t: {},
      },
    },
  };
  const mk = (guid: number, templateId: number, quantity: number, tier = 0) =>
    ({
      guid,
      templateId,
      quantity,
      position: -1,
      effects: [],
      rarity: { raw: 0, tier },
      raw: "",
    }) as ItemInstance;
  const items = [mk(1, 1, 9, 2), mk(2, 2, 1), mk(3, 3, 5, 1)];

  it("sorts by key and direction without touching the input", () => {
    const guids = (key: Parameters<typeof sortView>[1], dir: "asc" | "desc") =>
      sortView(items, key, dir, lang).map((i) => i.guid);
    expect(guids("name", "asc")).toEqual([2, 3, 1]);
    expect(guids("level", "desc")).toEqual([2, 3, 1]);
    expect(guids("type", "asc")).toEqual([1, 3, 2]);
    expect(guids("quantity", "asc")).toEqual([2, 3, 1]);
    expect(guids("rarity", "desc")).toEqual([1, 3, 2]);
    expect(items.map((i) => i.guid)).toEqual([1, 2, 3]);
  });

  it("remembers the sort per session in memory", () => {
    expect(getExchangeSort("h7")).toEqual({ key: "type", dir: "asc" });
    setExchangeSort("h7", { key: "name", dir: "desc" });
    expect(getExchangeSort("h7")).toEqual({ key: "name", dir: "desc" });
    expect(getExchangeSort("h8")).toEqual({ key: "type", dir: "asc" });
  });
});
