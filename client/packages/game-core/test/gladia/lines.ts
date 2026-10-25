/**
 * Líneas `YGS` sintéticas para los tests de Gladiatrool (sprint 29 T6), con la forma real de
 * `fixtures/golden/demonis/gladia-shop.jsonl` (ofertas recortadas).
 */

export const OFFER_ID = "entry-req-shop-1792877541313-1-0-0";

export function tonic(over: Record<string, unknown> = {}) {
  return {
    family: "TENACITAS",
    kind: "STAT",
    grade: "SIMPLE",
    tier: 1,
    spell: 0,
    resale: 0,
    stats: { "210": 15, "211": 15 },
    triggers: [],
    ...over,
  };
}

/** Vista en la fase SHOP de la sala 1. */
export function shopView(revision = 5): Record<string, unknown> {
  return {
    schema: 1,
    revision,
    owner: 38,
    gladiatons: 0,
    medals: 0,
    valiant: 0,
    karnage: false,
    entries: 0,
    incarnation: 1,
    run: {
      id: "entry-req-shop-1792877541313",
      incarnation: 1,
      room: 1,
      phase: "SHOP",
      coins: 10,
      unconfirmedGains: 0,
      shop: [
        {
          id: OFFER_ID,
          tonic: tonic(),
          price: 3,
          bought: false,
          available: true,
          unavailableReason: "",
        },
      ],
      slots: [null, null, null, null],
      passive: null,
      spells: { "30030": { tier: 1, bestElement: false } },
    },
    server: 2,
    actions: { reroll: 2, resale: [null, null, null, null, null] },
    canStart: false,
    quests: [],
    rewards: [],
    legacyRewards: [],
    rewardShop: false,
    bouftea: false,
  };
}

/** Vista sin partida: no hay `run` e `incarnation` es `null`. */
export function idleView(revision = 0): Record<string, unknown> {
  const { run: _run, ...rest } = shopView(revision);
  return {
    ...rest,
    incarnation: null,
    actions: { reroll: null, resale: [null, null, null, null, null] },
    canStart: true,
  };
}

/** `URLEncoder.encode(json).replace("+","%20")` (`GladiaProtocol.java:39`). */
export const ygs = (view: Record<string, unknown>): string =>
  `YGS|${encodeURIComponent(JSON.stringify(view))}`;

export const STALE_CS =
  "cs<font color='#B9121B'>Gladiatrool : Vista obsoleta : actualiza antes de reintentar</font>";

/** `GladiaStore.Uncertain` (`GladiaStore.kt:38`) tal como lo manda `GladiaProtocol.receive`. */
export const UNCERTAIN_CS =
  "cs<font color='#B9121B'>Gladiatrool : Resultado SQL incierto : reconciliar el recibo antes de cualquier nueva operación</font>";
