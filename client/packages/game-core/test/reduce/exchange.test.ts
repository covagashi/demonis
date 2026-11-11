/**
 * Grupo, intercambio e inventario mínimos del sprint 20 (T4): reducers sobre la captura real
 * `fixtures/golden/exchange/hero-transfer.jsonl` (h2 = personaje 39 que da, h3 = personaje 40
 * que recibe) y sobre líneas sintéticas.
 */

import { type FixtureRecord, parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import type { ExchangeState, SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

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
    .map((l) => parseRecord(l));
}

function heroState(id: number, name: string): SessionState {
  const base = worldState();
  if (base.character === null) throw new Error("sin personaje");
  return { ...base, character: { ...base.character, id, name } };
}

function inLines(session: string): string[] {
  return records()
    .filter((r) => r.dir === "in" && r.s === session && r.ch === "game")
    .map((r) => r.line);
}

function exchangeOf(state: SessionState): ExchangeState {
  if (state.exchange === null) throw new Error("sin intercambio");
  return state.exchange;
}

describe("exchange reducer", () => {
  it("reduces hero-transfer golden on both sides", () => {
    const giver = inLines("h2");
    const receiver = inLines("h3");

    // Hasta el último `EK1` de la captura: contenido y ready de cada lado.
    const stopAt = (lines: string[]) => lines.indexOf("EK139");
    const giverMid = feed(
      reduce,
      heroState(39, "Dcdos"),
      giver.slice(0, stopAt(giver)),
    );
    const receiverMid = feed(
      reduce,
      heroState(40, "Dctres"),
      receiver.slice(0, stopAt(receiver)),
    );
    expect(giverMid.inventory.items.size).toBe(2);
    expect(exchangeOf(giverMid)).toMatchObject({
      type: 1,
      peerId: 40,
      requestedBy: 39,
      phase: "open",
      lastError: null,
      ready: { local: false, distant: false },
    });
    expect([...exchangeOf(giverMid).local.items]).toEqual([
      [539146, { qty: 5, rarity: 100 }],
      [539147, { qty: 7, rarity: 100 }],
    ]);
    expect(exchangeOf(giverMid).distant.items.size).toBe(0);
    expect(exchangeOf(receiverMid)).toMatchObject({
      peerId: 39,
      requestedBy: 39,
      phase: "open",
    });
    expect(exchangeOf(receiverMid).local.items.size).toBe(0);
    expect([...exchangeOf(receiverMid).distant.items]).toEqual([
      [
        539146,
        {
          qty: 5,
          templateId: 468,
          effects: [{ id: 0x6e, p1: 10, p2: 0, p3: 0, dice: "0d0+10" }],
          rarity: 100,
        },
      ],
      [539147, { qty: 7, templateId: 289, effects: [], rarity: 100 }],
    ]);

    // Final: el intercambio se cierra con `done` en los dos lados.
    const giverEnd = feed(reduce, heroState(39, "Dcdos"), giver);
    const receiverEnd = feed(reduce, heroState(40, "Dctres"), receiver);
    expect(exchangeOf(giverEnd)).toMatchObject({
      phase: "closing",
      result: "done",
    });
    expect(exchangeOf(receiverEnd)).toMatchObject({
      phase: "closing",
      result: "done",
    });
    // El donante pierde las dos pilas (`OR` en decimal) y el receptor las gana (`OAKO` en hex).
    expect(giverEnd.inventory.items.size).toBe(0);
    expect([...receiverEnd.inventory.items.keys()]).toEqual([539146, 539147]);
    expect(receiverEnd.inventory.items.get(539146)?.quantity).toBe(5);

    // El paquete siguiente borra el intercambio.
    expect(
      reduce(giverEnd, { kind: "basic.noop", text: "" }, 0).exchange,
    ).toBeNull();
  });

  it("marks the ready flag of the side that owns the id", () => {
    let s = heroState(39, "Dcdos");
    s = feed(reduce, s, ["ERK39|40|1", "ECK1", "EK040"]);
    expect(exchangeOf(s).ready).toEqual({ local: false, distant: false });
    s = feed(reduce, s, ["EK139"]);
    expect(exchangeOf(s).ready).toEqual({ local: true, distant: false });
    s = feed(reduce, s, ["EK140"]);
    expect(exchangeOf(s).ready).toEqual({ local: true, distant: true });
    s = feed(reduce, s, ["EK039"]);
    expect(exchangeOf(s).ready).toEqual({ local: false, distant: true });
  });

  it("reads an EK without id as the other side, as the Flash does (sprint 53, H60)", () => {
    // `GAME_SEND_EXCHANGE_OK(client, ok)` sin id es el lado del PNJ (`PlayerExchange.java:449-457,541-542`);
    // `aks/Exchange.as:273-279` marca como lejano todo id distinto del propio, también el vacío.
    let s = heroState(38, "Dcuno");
    s = feed(reduce, s, ["ECK2|-1", "EK038", "EK0"]);
    expect(exchangeOf(s).ready).toEqual({ local: false, distant: false });
    s = feed(reduce, s, ["EK1"]);
    expect(exchangeOf(s).ready).toEqual({ local: false, distant: true });
    s = feed(reduce, s, ["EK138"]);
    expect(exchangeOf(s).ready).toEqual({ local: true, distant: true });
  });

  it("shows the first item of an NPC trade, which the server sends with two fields (sprint 53, H60)", () => {
    // `PlayerExchange.java:536-551`: el trueque con PNJ manda `EMKO+<guid>|<cantidad>` (sin rareza)
    // también para un objeto nuevo; en el intercambio entre jugadores es `EMKO+<guid>|<cant>|<rareza>`.
    let s = heroState(38, "Dcuno");
    s = feed(reduce, s, ["ECK2|-1", "EMKO+743596|100"]);
    expect([...exchangeOf(s).local.items]).toEqual([
      [743596, { qty: 100, rarity: null }],
    ]);
    // Una cantidad nueva del mismo objeto sigue cambiando solo la cantidad.
    s = feed(reduce, s, ["EMKO+743596|40"]);
    expect(exchangeOf(s).local.items.get(743596)?.qty).toBe(40);
  });

  it("resets ready on any move", () => {
    const open = feed(reduce, heroState(39, "Dcdos"), [
      "ERK40|39|1",
      "ECK1",
      "EMKO+10|2|100",
    ]);
    expect(exchangeOf(open).peerId).toBe(40);
    const moves = [
      "EMKO+11|1|100",
      "EMKO+10|1",
      "EMKO-10",
      "EMKG50",
      "EmKO+20|3|468||100",
      "EmKO+20|1",
      "EmKO-20",
      "EmKG7",
    ];
    for (const move of moves) {
      let s = feed(reduce, open, ["EK139", "EK140"]);
      expect(exchangeOf(s).ready).toEqual({ local: true, distant: true });
      s = feed(reduce, s, [move]);
      expect(exchangeOf(s).ready, move).toEqual({
        local: false,
        distant: false,
      });
    }
  });

  it("keeps ERE as lastError and closes when there was no exchange", () => {
    const alone = feed(reduce, heroState(39, "Dcdos"), ["EREO"]);
    expect(exchangeOf(alone)).toMatchObject({
      phase: "closing",
      result: "cancelled",
      lastError: "O",
    });
    expect(feed(reduce, alone, ["BN"]).exchange).toBeNull();

    const requested = feed(reduce, heroState(39, "Dcdos"), [
      "ERK39|40|1",
      "EREE",
    ]);
    expect(exchangeOf(requested)).toMatchObject({
      phase: "requested",
      lastError: "E",
    });
    expect(requested.exchange?.result).toBeUndefined();
  });

  it("cancels with EV", () => {
    const s = feed(reduce, heroState(39, "Dcdos"), [
      "ERK39|40|1",
      "ECK1",
      "EV",
    ]);
    expect(exchangeOf(s)).toMatchObject({
      phase: "closing",
      result: "cancelled",
    });
  });
});

describe("inventory reducer", () => {
  it("applies OAKO, OCO, OQ, OM and OR with decimal guids", () => {
    let s = feed(reduce, worldState(), [
      "OAKO83a0a~1d4~5~~6e#a#0#0#0d0+10~100;",
    ]);
    expect(s.inventory.items.get(539146)?.quantity).toBe(5);
    s = feed(reduce, s, ["OQ539146|3"]);
    expect(s.inventory.items.get(539146)?.quantity).toBe(3);
    s = feed(reduce, s, ["OM539146|2"]);
    expect(s.inventory.items.get(539146)?.position).toBe(2);
    s = feed(reduce, s, ["OM539146|"]);
    expect(s.inventory.items.get(539146)?.position).toBe(-1);
    s = feed(reduce, s, ["OCO83a0a~1d4~9~~~101;"]);
    expect(s.inventory.items.get(539146)).toMatchObject({
      quantity: 9,
      rarity: { raw: 101, tier: 1 },
    });
    s = feed(reduce, s, ["OR539146"]);
    expect(s.inventory.items.size).toBe(0);
    // Un guid desconocido no cambia nada.
    expect(feed(reduce, s, ["OQ1|2"])).toBe(s);
  });

  it("loads the inventory from ASK", () => {
    const s = feed(reduce, worldState(), [
      "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|1a2b~9a5~1~2~76#c#0#0#0d0+0~101;ff~1~a~~~100;",
    ]);
    expect([...s.inventory.items.keys()]).toEqual([0x1a2b, 0xff]);
    expect(s.inventory.items.get(0x1a2b)).toMatchObject({
      templateId: 0x9a5,
      position: 2,
      rarity: { raw: 101, tier: 1 },
    });
    expect(s.inventory.items.get(0xff)?.quantity).toBe(10);
  });
});

describe("party reducer", () => {
  const ME = "Dcuno";

  it("creates the group with PCK, PL and PM", () => {
    const s = feed(reduce, worldState(), [
      "PCKDcuno",
      "PL38",
      "PM+38;Dcuno;80;-1;-1;-1;,,,,;90,90;9;8;100;0|39;Dcdos;80;-1;-1;-1;,,,,;55,55;2;1;100;0",
    ]);
    expect(s.party).toMatchObject({
      leaderId: 38,
      leaderName: "Dcuno",
      invite: null,
    });
    expect([...(s.party?.members.keys() ?? [])]).toEqual([38, 39]);
    const modified = feed(reduce, s, [
      "PM~39;Dcdos;80;-1;-1;-1;,,,,;40,55;2;1;100;0",
    ]);
    expect(modified.party?.members.get(39)?.hp).toEqual({ cur: 40, max: 55 });
    const removed = feed(reduce, modified, ["PM-39"]);
    expect([...(removed.party?.members.keys() ?? [])]).toEqual([38]);
  });

  it("keeps an invitation without group and clears it with PR", () => {
    const invited = feed(reduce, worldState(), [`PIKDcdos|${ME}`]);
    expect(invited.party).toEqual({
      leaderId: null,
      leaderName: null,
      members: new Map(),
      invite: { from: "Dcdos", to: ME },
      following: null,
      locations: [],
    });
    expect(feed(reduce, invited, ["PR"]).party).toBeNull();
    // Quien invita no tiene grupo todavía: no se crea.
    expect(feed(reduce, worldState(), ["PIKDcuno|Dcdos"]).party).toBeNull();
  });

  it("clears party on PV", () => {
    const grouped = feed(reduce, worldState(), [
      "PCKDcuno",
      "PL38",
      "PM+38;Dcuno;80;-1;-1;-1;,,,,;90,90;9;8;100;0",
    ]);
    expect(grouped.party).not.toBeNull();
    expect(feed(reduce, grouped, ["PV"]).party).toBeNull();
    expect(feed(reduce, grouped, ["PV39"]).party).toBeNull();
  });
});
