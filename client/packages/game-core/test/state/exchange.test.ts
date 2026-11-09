/**
 * Sprint 22 T3: máquina de intercambio, tienda de PNJ y banco sobre las capturas reales de
 * `fixtures/golden/exchange/` (formatos de la 1.8.102, `sprints/reports/sprint-22-t1.md`).
 * `resets ready on any move` vive en `test/reduce/exchange.test.ts` (sprint 20) y sigue valiendo.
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

function inLines(file: string, session: string): string[] {
  const entry = Object.entries(raw).find(([path]) => path.endsWith(file));
  expect(entry, `falta exchange/${file}`).toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l): FixtureRecord => parseRecord(l))
    .filter((r) => r.dir === "in" && r.s === session && r.ch === "game")
    .map((r) => r.line);
}

function hero(id: number, name: string): SessionState {
  const base = worldState();
  if (base.character === null) throw new Error("sin personaje");
  return { ...base, character: { ...base.character, id, name } };
}

function exchangeOf(state: SessionState): ExchangeState {
  if (state.exchange === null) throw new Error("sin intercambio");
  return state.exchange;
}

describe("trade state machine", () => {
  it("reduces full trade sequence from golden", () => {
    const giver = inLines("trade-full.jsonl", "h2");
    const receiver = inLines("trade-full.jsonl", "h3");
    const firstReady = (lines: string[]) => lines.indexOf("EK139");

    // Antes de cualquier "listo": las dos ofertas y las kamas de cada lado.
    const giverMid = feed(
      reduce,
      hero(39, "Dcdos"),
      giver.slice(0, firstReady(giver)),
    );
    expect(exchangeOf(giverMid)).toMatchObject({
      type: 1,
      peerId: 40,
      requestedBy: 39,
      phase: "open",
      ready: { local: false, distant: false },
    });
    expect([...exchangeOf(giverMid).local.items]).toEqual([
      [546470, { qty: 5, rarity: 100 }],
    ]);
    expect(exchangeOf(giverMid).local.kamas).toBe(300);
    expect(exchangeOf(giverMid).distant.kamas).toBe(200);
    expect(exchangeOf(giverMid).distant.items.get(546472)).toMatchObject({
      qty: 4,
      templateId: 377,
    });

    // Con los dos listos justo antes del `OR`/`EVa`.
    const beforeEnd = giver.slice(0, giver.indexOf("OR546470"));
    const bothReady = feed(reduce, hero(39, "Dcdos"), beforeEnd);
    expect(exchangeOf(bothReady).ready).toEqual({ local: true, distant: true });
    expect(exchangeOf(bothReady).distant.kamas).toBe(250);

    // Final: `EVa` en los dos y el paquete siguiente borra el intercambio.
    for (const [lines, id, name] of [
      [giver, 39, "Dcdos"],
      [receiver, 40, "Dctres"],
    ] as const) {
      const end = feed(reduce, hero(id, name), lines);
      expect(exchangeOf(end)).toMatchObject({
        phase: "closing",
        result: "done",
      });
      expect(feed(reduce, end, ["BN"]).exchange).toBeNull();
    }
  });

  it("keeps the rarity when part of an offer is withdrawn", () => {
    // `EMO-` parcial: `EMKO+<guid>|<resto>` al que retira y `EmKO+<guid>|<resto>|<plantilla>|<efectos>`
    // al otro, los dos sin rareza (entity/exchange/PlayerExchange.java:379-409).
    const giver = feed(reduce, hero(39, "Dcdos"), [
      "ERK39|40|1",
      "ECK1",
      "EMKO+546471|3|100",
      "EMKO+546471|2",
    ]);
    expect(exchangeOf(giver).local.items.get(546471)).toEqual({
      qty: 2,
      rarity: 100,
    });
    const taker = feed(reduce, hero(40, "Dctres"), [
      "ERK39|40|1",
      "ECK1",
      "EmKO+546471|3|372||100",
      "EmKO+546471|2|372|",
    ]);
    expect(exchangeOf(taker).distant.items.get(546471)).toEqual({
      qty: 2,
      templateId: 372,
      effects: [],
      rarity: 100,
    });
  });

  it("cancels without EVa on trade-cancel golden", () => {
    const s = feed(
      reduce,
      hero(39, "Dcdos"),
      inLines("trade-cancel.jsonl", "h2"),
    );
    expect(s.exchange?.result).toBe("cancelled");
  });

  it("ignores the spurious EREO after ECK of a sale to an NPC", () => {
    const lines = inLines("npc-shop-rachet-sell.jsonl", "h1");
    const at = lines.indexOf("ECK2|-2");
    expect(lines[at + 1]).toBe("EREO");
    const s = feed(reduce, worldState(), lines.slice(0, at + 2));
    expect(exchangeOf(s)).toMatchObject({
      type: 2,
      npcId: -2,
      phase: "open",
      lastError: null,
    });
    expect(s.exchange?.result).toBeUndefined();
  });
});

describe("npc shop", () => {
  it("opens the shop and records purchases and sales", () => {
    const lines = inLines("npc-shop-buy-sell.jsonl", "h1");
    const afterList = feed(
      reduce,
      worldState(),
      lines.slice(0, lines.indexOf("EBK")),
    );
    expect(exchangeOf(afterList)).toMatchObject({ type: 0, npcId: -1 });
    expect(exchangeOf(afterList).shop?.map((e) => e.templateId)).toEqual([
      6857, 311, 6765,
    ]);
    const beforeLeave = feed(
      reduce,
      worldState(),
      lines.slice(0, lines.lastIndexOf("EV")),
    );
    expect(exchangeOf(beforeLeave).shopResult).toEqual({
      kind: "sellOk",
      count: 4,
    });
  });

  it("keeps buy and sell errors", () => {
    const lines = inLines("npc-shop-errors.jsonl", "h1");
    const s = feed(
      reduce,
      worldState(),
      lines.slice(0, lines.indexOf("ESE") + 1),
    );
    expect(exchangeOf(s).shopResult?.kind).toBe("sellError");
  });

  it("opens an empty shop for Rachet", () => {
    const s = feed(
      reduce,
      worldState(),
      inLines("npc-shop-rachet.jsonl", "h1").slice(0, 2),
    );
    expect(exchangeOf(s)).toMatchObject({ type: 0, npcId: -2, shop: [] });
  });
});

describe("bank", () => {
  it("opens the bank with items and kamas from EL", () => {
    const s = feed(reduce, worldState(), inLines("bank-open.jsonl", "h1"));
    expect(exchangeOf(s).type).toBe(5);
    expect(s.dialog).toBeNull();
    expect(exchangeOf(s).storage?.kamas).toBe(3000);
    expect(exchangeOf(s).storage?.items.size).toBe(1);
    expect(exchangeOf(s).storage?.items.get(0x855e0)).toMatchObject({
      templateId: 0x173,
      quantity: 7,
      position: -1,
    });
  });

  it("applies EsK storage moves", () => {
    const lines = inLines("bank-move.jsonl", "h1");
    const open = feed(
      reduce,
      worldState(),
      lines.slice(0, lines.indexOf("ECK5") + 2),
    );
    expect(exchangeOf(open).storage?.items.size).toBe(0);

    // La captura entera sin el `EV` final.
    const end = feed(reduce, open, lines.slice(lines.indexOf("ECK5") + 2, -1));
    const storage = exchangeOf(end).storage;
    expect(storage?.kamas).toBe(3000);
    // 546272 acaba con 7 (depósito parcial, resto y retirada parcial); 546271 se retiró entera.
    expect([...(storage?.items.keys() ?? [])]).toEqual([546272]);
    expect(storage?.items.get(546272)).toMatchObject({
      templateId: 371,
      quantity: 7,
    });
    expect(feed(reduce, end, ["EV"]).exchange?.result).toBe("cancelled");

    // Movimientos sueltos.
    const deposited = feed(reduce, open, ["EsKO+546272|4|371|"]);
    expect(deposited.exchange?.storage?.items.get(546272)?.quantity).toBe(4);
    const kamas = feed(reduce, deposited, ["EsKG5000", "EsKG3000"]);
    expect(kamas.exchange?.storage?.kamas).toBe(3000);
    expect(
      feed(reduce, kamas, ["EsKO-546272"]).exchange?.storage?.items.size,
    ).toBe(0);
  });

  it("keeps the raw list for exchange types not interpreted yet", () => {
    // El tipo 4 (mercante) ya se interpreta desde el sprint 47; el 9 (mascotas) sigue en bruto.
    const s = feed(reduce, worldState(), ["ECK9|7", "EL12;3|"]);
    expect(exchangeOf(s)).toMatchObject({ type: 9, rawList: "12;3|" });
    const m = feed(reduce, worldState(), ["ECK4|7", "EL120;3;311;;50;0"]);
    expect(exchangeOf(m)).toMatchObject({
      type: 4,
      peerId: 7,
      merchant: [{ guid: 120, quantity: 3, templateId: 311, price: 50 }],
    });
  });
});
