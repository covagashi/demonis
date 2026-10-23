/**
 * Transferencia de pilas entre héroes (sprint 20, T9; `inventory-transfer.cjs::runBatch`). Dos
 * `Session` falsas con el reducer y las intenciones reales: la del golden
 * (`fixtures/golden/exchange/hero-transfer.jsonl`, h2 = personaje 39 que da, h3 = personaje 40
 * que recibe) reproduce la captura y exige que cada línea enviada sea la siguiente de la captura;
 * las variantes usan un servidor simulado con las respuestas de `SocketManager.java:1595-1606`.
 */

import { type FixtureRecord, parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock, type FakeClock } from "../../src/clock";
import { createInventoryTransfer } from "../../src/heroes/transfer";
import type { HeroesManager, TransferRequest } from "../../src/heroes/types";
import { handleIntent } from "../../src/intents";
import type { Intent } from "../../src/intents/types";
import { reduce } from "../../src/reduce";
import type { Session } from "../../src/session/createSession";
import type { SessionState } from "../../src/state/types";
import { feed, packet, worldState } from "../helpers";

const raw = import.meta.glob("../../../../fixtures/golden/exchange/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function records(): FixtureRecord[] {
  const entry = Object.entries(raw).find(([path]) =>
    path.endsWith("hero-transfer.jsonl"),
  );
  expect(entry, "falta exchange/hero-transfer.jsonl").toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => parseRecord(l))
    .filter((r) => r.ch === "game");
}

const CHAR = { h2: 39, h3: 40 } as const;
type Id = keyof typeof CHAR;
const NAME = { h2: "Dcdos", h3: "Dctres" } as const;

/** Las dos pilas del golden: `OAKO83a0a~1d4~5` y `OAKO83a0b~121~7` (guid hex, aquí decimal). */
const STACKS = [
  { guid: 539146, quantity: 5 },
  { guid: 539147, quantity: 7 },
] as const;
const DONOR_ITEMS = [
  "OAKO83a0a~1d4~5~~6e#a#0#0#0d0+10~100;",
  "OAKO83a0b~121~7~~~100;",
];

interface Sent {
  at: number;
  session: Id;
  intent: Intent;
  line: string | null;
}

interface Row {
  id: Id;
  epoch: number;
  status: "connected";
  character: { id: string; name: string };
  fight: boolean;
}

type ServerHook = (from: Id, line: string) => void;

function heroState(id: Id): SessionState {
  const base = worldState();
  if (base.character === null) throw new Error("sin personaje");
  return {
    ...base,
    character: { ...base.character, id: CHAR[id], name: NAME[id] },
  };
}

function setup() {
  const clock: FakeClock = createFakeClock(0);
  const states: Record<Id, SessionState> = {
    h2: feed(reduce, heroState("h2"), DONOR_ITEMS),
    h3: heroState("h3"),
  };
  const listeners: Record<Id, Set<(s: SessionState) => void>> = {
    h2: new Set(),
    h3: new Set(),
  };
  const sent: Sent[] = [];
  const hook: { server: ServerHook } = { server: () => {} };

  /** Aplica una línea del servidor a una sesión y avisa a sus oyentes (una por cambio, D19). */
  function deliver(id: Id, line: string): void {
    const next = reduce(states[id], packet(line), clock.now());
    if (next === states[id]) return;
    states[id] = next;
    for (const cb of [...listeners[id]]) cb(next);
  }
  /** Entrega con 2 ms de red (nunca dentro del `do`). */
  function later(id: Id, line: string, ms = 2): void {
    clock.setTimeout(() => deliver(id, line), ms);
  }

  function makeSession(id: Id): Session {
    return {
      id,
      getState: () => states[id],
      subscribe(cb) {
        listeners[id].add(cb);
        return () => listeners[id].delete(cb);
      },
      do(intent: Intent) {
        const out = handleIntent(states[id], intent, clock.now());
        const effect = out.effects.find((e) => e.type === "send");
        const line =
          effect !== undefined && effect.type === "send" ? effect.line : null;
        sent.push({ at: clock.now(), session: id, intent, line });
        if (out.result.ok && line !== null) hook.server(id, line);
        return out.result;
      },
      dispose() {},
    } as Session;
  }

  const sessions = new Map<Id, Session>([
    ["h2", makeSession("h2")],
    ["h3", makeSession("h3")],
  ]);
  const rows: Row[] = (["h2", "h3"] as const).map((id) => ({
    id,
    epoch: 1,
    status: "connected",
    character: { id: String(CHAR[id]), name: NAME[id] },
    fight: false,
  }));
  const managerListeners = new Set<() => void>();
  const manager = {
    snapshot: () => ({
      enabled: true,
      activeId: "h2",
      sessions: rows.map((r) => ({ ...r })),
    }),
    on: (_event: string, cb: () => void) => {
      managerListeners.add(cb);
      return () => managerListeners.delete(cb);
    },
  } as unknown as HeroesManager;
  const transfer = createInventoryTransfer({
    manager,
    sessions: { get: (sid) => sessions.get(sid as Id) },
    clock,
  });
  const bumpEpoch = (id: Id): void => {
    const row = rows.find((r) => r.id === id);
    if (row === undefined) throw new Error("fixture");
    row.epoch += 1;
    for (const cb of [...managerListeners]) cb();
  };
  return { clock, states, sent, hook, deliver, later, transfer, bumpEpoch };
}

type Env = ReturnType<typeof setup>;

interface SimOptions {
  /** `ERE<c>` al que invita en lugar de `ERK`. */
  refuse?: string;
  /** El servidor calla ante este prefijo de línea. */
  silent?: string;
  /** `EV` del servidor a los dos en lugar de confirmar el movimiento número `n` (desde 1). */
  leaveAfterMove?: number;
}

/**
 * Servidor simulado: `ER1|<id>` → `ERK<quien>|<otro>|1` a los dos (o `ERE<c>` al que pide);
 * `EA` → `ECK1`; `EMO+` → `EK0` de los dos y `EMKO+`/`EmKO+`; `EK` → `EK1<id>` y, con los dos
 * listos, `OR`/`OAKO` y `EVa`; `EV` → `EV` a los dos.
 */
function simulate(env: Env, options: SimOptions = {}): void {
  const other = (id: Id): Id => (id === "h2" ? "h3" : "h2");
  const ready = new Set<Id>();
  const moved: { guid: number; qty: number; from: Id }[] = [];
  let moves = 0;
  env.hook.server = (from, line) => {
    if (options.silent !== undefined && line.startsWith(options.silent)) return;
    const to = other(from);
    const both = (l: string, ms = 2): void => {
      env.later(from, l, ms);
      env.later(to, l, ms);
    };
    if (line.startsWith("ER1|")) {
      if (options.refuse !== undefined) {
        env.later(from, `ERE${options.refuse}`);
        return;
      }
      both(`ERK${CHAR[from]}|${CHAR[to]}|1`);
    } else if (line === "EA") {
      both("ECK1");
    } else if (line.startsWith("EMO+")) {
      const [guidText, qtyText] = line.slice(4).split("|");
      const guid = Number(guidText);
      const qty = Number(qtyText);
      const item = env.states[from].inventory.items.get(guid);
      ready.clear();
      moves += 1;
      if (options.leaveAfterMove === moves) {
        // Cierra antes de confirmar el movimiento.
        both("EV");
        return;
      }
      both(`EK0${CHAR.h2}`);
      both(`EK0${CHAR.h3}`);
      env.later(from, `EMKO+${guid}|${qty}|100`, 3);
      env.later(to, `EmKO+${guid}|${qty}|${item?.templateId ?? 0}||100`, 3);
      moved.push({ guid, qty, from });
    } else if (line === "EK") {
      ready.add(from);
      both(`EK1${CHAR[from]}`);
      if (ready.size === 2) {
        for (const m of moved) {
          env.later(m.from, `OR${m.guid}`, 3);
          env.later(
            other(m.from),
            `OAKO${m.guid.toString(16)}~1~${m.qty}~~~100;`,
            3,
          );
        }
        both("EVa", 4);
      }
    } else if (line === "EV") {
      both("EV");
    }
  };
}

/**
 * Golden: cada línea que manda la transferencia tiene que ser la siguiente `out` de la captura;
 * al coincidir se entregan las `in` que siguen hasta la próxima `out`, con sus tiempos relativos.
 */
function replayGolden(env: Env): {
  mismatches: string[];
  pending: () => number;
} {
  const all = records();
  const firstOut = all.findIndex((r) => r.dir === "out");
  let cursor = firstOut;
  const mismatches: string[] = [];
  env.hook.server = (from, line) => {
    const expected = all[cursor];
    if (
      expected === undefined ||
      expected.dir !== "out" ||
      expected.s !== from ||
      expected.line !== line
    ) {
      mismatches.push(
        `${from} ${line} (esperado ${expected?.s} ${expected?.line})`,
      );
      return;
    }
    const base = expected.t;
    cursor += 1;
    while (cursor < all.length && all[cursor]?.dir === "in") {
      const rec = all[cursor] as FixtureRecord;
      env.later(rec.s as Id, rec.line, Math.max(1, rec.t - base));
      cursor += 1;
    }
  };
  return {
    mismatches,
    pending: () => all.slice(cursor).filter((r) => r.dir === "out").length,
  };
}

const request = (over: Partial<TransferRequest> = {}): TransferRequest => ({
  from: "h2",
  to: "h3",
  items: STACKS.map((s) => ({ ...s })),
  inviter: "source",
  ...over,
});

/** Deja correr las continuaciones pendientes sin mover el reloj. */
async function flush(): Promise<void> {
  for (let i = 0; i < 50; i += 1) await Promise.resolve();
}

const intentsOf = (sent: Sent[], type: Intent["type"]) =>
  sent.filter((s) => s.intent.type === type).map((s) => s.session);

describe("transfer", () => {
  it("transfer: refuses different maps", async () => {
    const env = setup();
    const map = env.states.h3.map;
    if (map === null) throw new Error("sin mapa");
    env.states.h3 = { ...env.states.h3, map: { ...map, id: map.id + 1 } };
    const result = await env.transfer.run(request());
    expect(result.ok).toBe(false);
    expect(env.sent).toEqual([]);
    expect(env.transfer.snapshot()).toMatchObject({
      busy: false,
      stage: "validate",
    });
    expect(env.transfer.snapshot().error).toMatch(/mismo mapa/);
  });

  it("transfer: refuses equipped item", async () => {
    const env = setup();
    const items = new Map(env.states.h2.inventory.items);
    const item = items.get(539147);
    if (item === undefined) throw new Error("fixture");
    items.set(539147, { ...item, position: 1 });
    env.states.h2 = {
      ...env.states.h2,
      inventory: { ...env.states.h2.inventory, items },
    };
    const result = await env.transfer.run(request());
    expect(result.ok).toBe(false);
    expect(env.sent).toEqual([]);
    // Cantidad mayor que la de la bolsa: mismo rechazo.
    const more = await setup().transfer.run(
      request({ items: [{ guid: 539146, quantity: 6 }] }),
    );
    expect(more.ok).toBe(false);
    // Guids repetidos, ninguna pila o la misma sesión: transferencia no válida.
    const again = setup();
    for (const bad of [
      request({ items: [STACKS[0], STACKS[0]] }),
      request({ items: [] }),
      request({ to: "h2" }),
      request({ items: [{ guid: 539146, quantity: 0 }] }),
    ]) {
      expect((await again.transfer.run(bad)).ok).toBe(false);
    }
    expect(again.sent).toEqual([]);
  });

  it("transfer: refuses open exchange", async () => {
    const env = setup();
    env.deliver("h3", "ERK40|77|1");
    const result = await env.transfer.run(request());
    expect(result.ok).toBe(false);
    expect(env.sent).toEqual([]);
    expect(env.transfer.snapshot().error).toMatch(/intercambio/i);
  });

  it("transfer: golden two stacks succeeds", async () => {
    const env = setup();
    const golden = replayGolden(env);
    const changes: string[] = [];
    env.transfer.on("change", (s) => {
      if (s.stage !== null && changes.at(-1) !== s.stage) changes.push(s.stage);
    });
    const done = env.transfer.run(request());
    expect(env.transfer.snapshot()).toMatchObject({ busy: true, total: 2 });
    await env.clock.runUntilIdle();
    await expect(done).resolves.toEqual({ ok: true, moved: 2 });
    expect(golden.mismatches).toEqual([]);
    expect(golden.pending()).toBe(0);
    expect(env.sent.map((s) => [s.session, s.line])).toEqual([
      ["h2", "ER1|40"],
      ["h3", "EA"],
      ["h2", "EMO+539146|5"],
      ["h2", "EMO+539147|7"],
      ["h2", "EK"],
      ["h3", "EK"],
    ]);
    expect(changes).toEqual([
      "validate",
      "invite",
      "accept",
      "add",
      "readySource",
      "readyTarget",
      "done",
    ]);
    expect(env.transfer.snapshot()).toMatchObject({
      busy: false,
      stage: "done",
      done: 2,
      total: 2,
      error: null,
      diagnostic: null,
    });
    expect(env.states.h2.inventory.items.size).toBe(0);
    expect([...env.states.h3.inventory.items.keys()]).toEqual([539146, 539147]);
    expect(env.clock.pending()).toBe(0);
  });

  it("transfer: ERE stops and cancels both", async () => {
    const env = setup();
    simulate(env, { refuse: "E" });
    const done = env.transfer.run(request());
    await env.clock.runUntilIdle();
    const result = await done;
    expect(result).toEqual({
      ok: false,
      error: "Intercambio rechazado por el servidor: E",
    });
    // Detectado al llegar el `ERE`, no tras los 40 sondeos.
    const leaves = env.sent.filter((s) => s.intent.type === "leaveExchange");
    expect(leaves.map((s) => s.session).sort()).toEqual(["h2", "h3"]);
    expect(leaves.every((s) => s.at < 200)).toBe(true);
    const snap = env.transfer.snapshot();
    expect(snap).toMatchObject({
      busy: false,
      error: result.ok ? null : result.error,
    });
    expect(snap.diagnostic).toMatchObject({
      stage: "invite",
      inviter: "source",
      donor: "h2",
      recipient: "h3",
      requestedStacks: STACKS,
    });
    expect(
      snap.diagnostic?.sessions.map((s) => [s.character, s.refused]),
    ).toEqual([
      ["39", "E"],
      ["40", null],
    ]);
  });

  it("transfer: silence in add stage cancels both", async () => {
    const env = setup();
    simulate(env, { silent: "EMO+" });
    const done = env.transfer.run(request());
    await env.clock.runUntilIdle();
    const result = await done;
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toBe(
      "Sin confirmación del servidor (añadir la pila 1/2): revisa las bolsas y el chat antes de repetir",
    );
    // Un solo `EMO` y 40 intentos de 200 ms antes de rendirse.
    const offers = env.sent.filter((s) => s.intent.type === "offerItem");
    expect(offers).toHaveLength(1);
    const leaves = env.sent.filter((s) => s.intent.type === "leaveExchange");
    expect(leaves.map((s) => s.session).sort()).toEqual(["h2", "h3"]);
    expect((leaves[0]?.at ?? 0) - (offers[0]?.at ?? 0)).toBe(8000);
    const diagnostic = env.transfer.snapshot().diagnostic;
    expect(diagnostic?.stage).toBe("add");
    expect(diagnostic?.sessions[0]?.exchange).toMatchObject({
      peer: 40,
      open: true,
      localStacks: [],
      distantStacks: [],
    });
    expect(env.transfer.snapshot().done).toBe(0);

    // Silencio en las demás etapas: también se rinde y cierra los dos lados.
    for (const [silent, stage] of [
      ["ER1|", "invite"],
      ["EA", "accept"],
      ["EK", "readySource"],
    ] as const) {
      const other = setup();
      simulate(other, { silent });
      const run = other.transfer.run(request());
      await other.clock.runUntilIdle();
      expect((await run).ok).toBe(false);
      expect(other.transfer.snapshot().diagnostic?.stage).toBe(stage);
      expect(intentsOf(other.sent, "leaveExchange").sort()).toEqual([
        "h2",
        "h3",
      ]);
    }

    // `EV` del servidor a mitad: se detiene al momento y no espera los 40 intentos.
    const closed = setup();
    simulate(closed, { leaveAfterMove: 1 });
    const run = closed.transfer.run(request());
    await closed.clock.runUntilIdle();
    expect((await run).ok).toBe(false);
    expect(closed.transfer.snapshot().diagnostic?.stage).toBe("add");
    expect(intentsOf(closed.sent, "offerItem")).toEqual(["h2"]);
    expect(closed.transfer.snapshot().error).toMatch(/cerró el intercambio/);
    expect(intentsOf(closed.sent, "leaveExchange").sort()).toEqual([
      "h2",
      "h3",
    ]);
    expect(closed.clock.now()).toBeLessThan(1000);
  });

  it("transfer: epoch change aborts", async () => {
    const env = setup();
    simulate(env, { silent: "EA" });
    const done = env.transfer.run(request());
    env.clock.advance(1000);
    await flush();
    expect(env.transfer.snapshot().stage).toBe("accept");
    env.bumpEpoch("h3");
    await env.clock.runUntilIdle();
    const result = await done;
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/sesión cambió/i);
    // Solo se cierra el lado que sigue siendo la misma conexión.
    expect(intentsOf(env.sent, "leaveExchange")).toEqual(["h2"]);
    expect(env.clock.pending()).toBe(0);
  });

  it("transfer: target inviter sends ER1 from target", async () => {
    const env = setup();
    simulate(env);
    const done = env.transfer.run(request({ inviter: "target" }));
    await env.clock.runUntilIdle();
    await expect(done).resolves.toEqual({ ok: true, moved: 2 });
    expect(env.sent.map((s) => [s.session, s.line])).toEqual([
      ["h3", "ER1|39"],
      ["h2", "EA"],
      ["h2", "EMO+539146|5"],
      ["h2", "EMO+539147|7"],
      ["h2", "EK"],
      ["h3", "EK"],
    ]);
    expect(env.states.h3.inventory.items.size).toBe(2);
  });

  it("transfer: ignores a finished exchange left from before", async () => {
    // `EV`/`ERE`/`EVa` dejan el intercambio con `result` hasta el paquete siguiente (§13.5): si
    // la sesión no recibe nada más, la transferencia nueva no puede tomarlo como suyo.
    for (const leftover of ["EREE", "EV"]) {
      const env = setup();
      if (leftover === "EV") env.deliver("h3", "ERK39|40|1");
      env.deliver("h3", leftover);
      expect(env.states.h3.exchange?.result).toBe("cancelled");
      simulate(env);
      const done = env.transfer.run(request());
      await env.clock.runUntilIdle();
      await expect(done, leftover).resolves.toEqual({ ok: true, moved: 2 });
    }
  });

  it("transfer: never retries after refusal", async () => {
    const env = setup();
    simulate(env, { refuse: "O" });
    const done = env.transfer.run(request({ inviter: "target" }));
    await env.clock.runUntilIdle();
    expect((await done).ok).toBe(false);
    env.clock.advance(60_000);
    await env.clock.runUntilIdle();
    // Una sola invitación, por quien eligió el usuario; ni se repite ni se invierte.
    expect(intentsOf(env.sent, "requestTrade")).toEqual(["h3"]);
    expect(intentsOf(env.sent, "acceptTrade")).toEqual([]);
    expect(intentsOf(env.sent, "offerItem")).toEqual([]);
    expect(env.transfer.snapshot().diagnostic?.sessions[1]?.refused).toBe("O");
    // Una sola a la vez (I11): con otra en marcha no se envía nada.
    const busy = setup();
    simulate(busy, { silent: "ER1|" });
    const first = busy.transfer.run(request());
    const second = await busy.transfer.run(request());
    expect(second.ok).toBe(false);
    expect(intentsOf(busy.sent, "requestTrade")).toEqual(["h2"]);
    await busy.clock.runUntilIdle();
    expect((await first).ok).toBe(false);
  });
});
