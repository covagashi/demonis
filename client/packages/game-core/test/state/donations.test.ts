/**
 * Sprint 42: estado de la tienda de puntos y del apoyo (`EY`, `EYP`, `EYD`, `EYC`) e
 * intenciones `pointsShopOpen` y `pointsShopBuy`. Líneas de
 * `fixtures/golden/demonis/donations-shop.jsonl`.
 */

import type { ServerPacket } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import {
  canAffordPoints,
  selectPointsShop,
} from "../../src/selectors/donations";
import { reduceDonations } from "../../src/state/donations";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const EYC = "EYCPIP-4K7QD|https://ko-fi.com/pippop";
const EY = "EY2475;;400|8956;;400|10207;6f#1#0#0#0d0+1;1200|";

const general = (): SessionState => {
  const w = worldState();
  return { ...w, chat: { ...w.chat, channels: "*#" } };
};

const opened = (balance = 1000): SessionState =>
  feed(reduce, general(), ["ECK20|1", EY, `EYP${balance}`]);

describe("estado de donaciones", () => {
  it("starts empty", () => {
    expect(general().demonis.donations).toEqual({
      shop: null,
      balance: null,
      support: null,
      lastDonation: null,
    });
    expect(selectPointsShop(general()).open).toBe(false);
  });

  it("stores the support code and url from EYC", () => {
    const s = feed(reduce, general(), [EYC]);
    expect(s.demonis.donations.support).toEqual({
      code: "PIP-4K7QD",
      url: "https://ko-fi.com/pippop",
    });
  });

  it("opens the points shop with ECK20, EY and EYP", () => {
    const s = opened();
    const view = selectPointsShop(s);
    expect(view.open).toBe(true);
    expect(view.loaded).toBe(true);
    expect(view.balance).toBe(1000);
    expect(view.articles).toEqual([
      { templateId: 2475, points: 400 },
      { templateId: 8956, points: 400 },
      { templateId: 10207, points: 1200 },
    ]);
    expect(view.negative).toBe(false);
  });

  it("clears the list when the shop is reopened and keeps the balance", () => {
    const s = feed(reduce, opened(), ["EV", "EYP10", "ECK20|1"]);
    expect(s.demonis.donations.shop).toBeNull();
    expect(s.demonis.donations.balance).toBe(10);
    expect(selectPointsShop(s).loaded).toBe(false);
  });

  it("closes with EV", () => {
    const s = feed(reduce, opened(), ["EV"]);
    expect(selectPointsShop(s).open).toBe(false);
  });

  it("accepts a negative balance", () => {
    const view = selectPointsShop(feed(reduce, opened(), ["EYP-50"]));
    expect(view.balance).toBe(-50);
    expect(view.negative).toBe(true);
    expect(canAffordPoints(view, 0)).toBe(false);
  });

  it("flags a rejected purchase with EBE", () => {
    const s = feed(reduce, opened(), ["EBE"]);
    const view = selectPointsShop(s);
    expect(view.buyError).toBe(true);
    expect(view.buyErrorCount).toBe(1);
    const again = selectPointsShop(feed(reduce, s, ["EBE"]));
    expect(again.buyErrorCount).toBe(2);
  });

  it("records every EYD with a counter and updates the balance", () => {
    const first = feed(reduce, general(), ["EYD500|850"]);
    expect(first.demonis.donations.lastDonation).toEqual({
      points: 500,
      balance: 850,
      count: 1,
    });
    expect(first.demonis.donations.balance).toBe(850);
    const second = feed(reduce, first, ["EYD500|1350"]);
    expect(second.demonis.donations.lastDonation?.count).toBe(2);
  });

  it("resets on char.selected", () => {
    const s = feed(reduce, opened(), [EYC, "EYD500|850"]);
    const reset = reduceDonations(s, { kind: "char.selected" } as ServerPacket);
    expect(reset.demonis.donations).toEqual({
      shop: null,
      balance: null,
      support: null,
      lastDonation: null,
    });
  });
});

describe("pointsShopOpen", () => {
  it("sends .boutique through the command queue", () => {
    const o = handleIntent(general(), { type: "pointsShopOpen" }, 0);
    expect(o.result).toEqual({ ok: true });
    expect(o.effects).toEqual([
      { type: "command", text: ".boutique", key: "donations.boutique" },
    ]);
  });

  it("refuses with another exchange open", () => {
    const busy = feed(reduce, general(), ["ECK5"]);
    const o = handleIntent(busy, { type: "pointsShopOpen" }, 0);
    expect(o.result).toEqual({ ok: false, reason: "busy" });
  });
});

describe("pointsShopBuy", () => {
  const buy = (s: SessionState, templateId: number, quantity?: number) =>
    handleIntent(s, { type: "pointsShopBuy", templateId, quantity }, 0);

  it("sends EB with the template and quantity 1", () => {
    const o = buy(opened(), 2475);
    expect(o.result).toEqual({ ok: true });
    expect(o.effects).toEqual([{ type: "send", line: "EB2475|1" }]);
  });

  it("refuses an article that is not listed", () => {
    expect(buy(opened(), 1).result).toEqual({ ok: false, reason: "notFound" });
  });

  it("refuses with insufficient or negative balance", () => {
    expect(buy(opened(399), 2475).result).toEqual({
      ok: false,
      reason: "kamas",
    });
    expect(buy(opened(-10), 2475).result).toEqual({
      ok: false,
      reason: "kamas",
    });
    expect(buy(opened(400), 2475).result).toEqual({ ok: true });
  });

  it("refuses when the points shop is not open", () => {
    expect(buy(general(), 2475).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    const npcShop = feed(reduce, general(), ["ECK0|1", EY, "EYP999"]);
    expect(buy(npcShop, 2475).result).toEqual({ ok: false, reason: "invalid" });
  });

  it("refuses a bad quantity", () => {
    expect(buy(opened(), 2475, 0).result).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});
