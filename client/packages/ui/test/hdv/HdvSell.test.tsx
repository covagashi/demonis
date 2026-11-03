/**
 * Mercadillo, sprint 25 T7: modo venta (`SellPanel` dentro de `HdvWindow`), «Mis ventas»
 * (`SalesHistory`) y «Estadísticas» (`MarketStats`). El estado se construye a mano con la forma de
 * `HdvState` y `DemonisHdvState` (T5); las vistas salen de los selectores reales de `@dc/game-core`.
 */

import {
  createInitialState,
  type ExchangeState,
  type Intent,
  type IntentResult,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { HdvWindow, MarketStats, SalesHistory } from "../../src/panels/hdv";

type HdvState = NonNullable<ExchangeState["hdv"]>;
type DemonisHdv = SessionState["demonis"]["hdv"];

const LANG = {
  items: {
    I: {
      u: {
        "2475": { n: "Anillo del Aventurero", l: 1, t: 9, g: 1, w: 1 },
        "768": { n: "Camafeoso", l: 1, t: 9, g: 1, w: 1 },
        "289": { n: "Trigo", l: 1, t: 34, g: 1, w: 1 },
        "1771": { n: "Espada de prueba", l: 1, t: 6, g: 1, w: 1 },
      },
      t: { "9": { n: "Anillo", t: 3 }, "34": { n: "Cereal", t: 3 } },
    },
  },
  itemstats: { ISTA: {} },
  itemsets: { IS: {} },
  effects: { E: {} },
} as unknown as LangData;

const RARITY = { raw: 100, tier: 0 } as const;

function item(
  guid: number,
  templateId: number,
  quantity: number,
  position = -1,
) {
  return {
    guid,
    templateId,
    quantity,
    position,
    effects: [],
    rarity: RARITY,
    raw: "",
  };
}

function hdvState(over: Partial<HdvState> = {}): HdvState {
  return {
    info: {
      mode: "sell",
      lots: [1, 10, 100],
      types: [9, 34],
      tax: 2,
      levelMax: 2000,
      maxAccountItems: 40,
      sellHours: 336,
    },
    type: null,
    soulType: false,
    templates: [],
    selected: null,
    lines: new Map(),
    average: null,
    pendingBuy: null,
    lastMessage: null,
    searchFound: null,
    templatesPending: false,
    linesPending: false,
    sell: {
      offers: [
        {
          lineId: 38209,
          lot: 100,
          templateId: 289,
          effects: [],
          rarity: RARITY,
          price: 2600,
          hours: 350,
        },
      ],
      listed: true,
      session: [],
    },
    ...over,
  };
}

function makeState(
  hdv: HdvState | undefined,
  kamas = 84_436,
  demonis?: Partial<DemonisHdv>,
): SessionState {
  const base = createInitialState("s1");
  return {
    ...base,
    phase: "world",
    inventory: {
      ...base.inventory,
      kamas,
      items: new Map([
        [1, item(1, 2475, 1)],
        [2, item(2, 289, 340)],
        [3, item(3, 768, 1, 2)], // equipado: no se vende
        [4, item(4, 1771, 1)], // tipo 6: no es de este mercadillo
      ]),
    },
    demonis: {
      ...base.demonis,
      hdv: { ...base.demonis.hdv, ...demonis },
    },
    exchange:
      hdv === undefined
        ? null
        : ({
            type: hdv.info.mode === "sell" ? 10 : 11,
            phase: "open",
            local: { items: new Map(), kamas: 0 },
            distant: { items: new Map(), kamas: 0 },
            ready: { local: false, distant: false },
            lastError: null,
            hdv,
          } as ExchangeState),
  };
}

const ok = (): IntentResult => ({ ok: true });
const isDisabled = (el: HTMLElement): boolean =>
  el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true";

function wrap(node: ReactElement): ReactElement {
  return <WindowManager store={memoryStore()}>{node}</WindowManager>;
}

// jsdom no maqueta: el virtualizador lee el tamaño del contenedor de offsetWidth/offsetHeight.
const sizes = { offsetHeight: 300, offsetWidth: 400 } as const;
const saved = new Map<string, PropertyDescriptor | undefined>();
beforeAll(() => {
  for (const [prop, value] of Object.entries(sizes)) {
    saved.set(
      prop,
      Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop),
    );
    Object.defineProperty(HTMLElement.prototype, prop, {
      configurable: true,
      get: () => value,
    });
  }
});
afterAll(() => {
  for (const [prop, descriptor] of saved) {
    if (descriptor !== undefined)
      Object.defineProperty(HTMLElement.prototype, prop, descriptor);
  }
});

describe("SellPanel", () => {
  function mountSell(state: SessionState) {
    const onIntent = vi.fn((_: Intent) => ok());
    const onBuyMode = vi.fn();
    const onHistory = vi.fn();
    const view = render(
      wrap(
        <HdvWindow
          state={state}
          lang={LANG}
          now={() => 0}
          onIntent={onIntent}
          onClose={() => {}}
          onBuyMode={onBuyMode}
          onHistory={onHistory}
        />,
      ),
    );
    return { ...view, onIntent, onBuyMode, onHistory };
  }

  const bagNames = (): string[] =>
    within(screen.getByRole("listbox", { name: "Tu bolsa" }))
      .getAllByRole("option")
      .map((o) => o.querySelector("b")?.textContent ?? "");

  it("SellPanel computes tax", () => {
    const { onIntent } = mountSell(makeState(hdvState()));
    // Solo lo vendible: sin el equipado ni el de otro tipo.
    expect(bagNames()).toEqual(["Anillo del Aventurero", "Trigo"]);
    fireEvent.click(screen.getByRole("option", { name: /Trigo/u }));
    const form = screen.getByRole("region", { name: "Poner a la venta Trigo" });
    // 340 unidades: los tres lotes.
    const lot = within(form).getByRole("combobox", { name: "Lote" });
    expect(
      within(lot)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["x1", "x10", "x100"]);
    fireEvent.change(lot, { target: { value: "100" } });
    const price = within(form).getByLabelText("Precio del lote");
    fireEvent.change(price, { target: { value: "2450" } });
    fireEvent.blur(price);
    // 2 % de 2 450 = 49, truncado como `(int)(precio * (tasa / 100))` (`GameClient.java:4791`).
    expect(screen.getByTestId("hdv-tax").textContent).toContain(
      "49 kamas (2 %)",
    );
    fireEvent.change(price, { target: { value: "2499" } });
    fireEvent.blur(price);
    // 49,98 se trunca a 49: no se redondea hacia arriba.
    expect(screen.getByTestId("hdv-tax").textContent).toContain("49 kamas");
    fireEvent.click(
      within(form).getByRole("button", { name: "Poner a la venta" }),
    );
    expect(onIntent).toHaveBeenCalledWith({
      type: "hdvSell",
      guid: 2,
      lot: 100,
      price: 2499,
    });
  });

  it("SellPanel blocks the sale without kamas for the tax and lists own offers", () => {
    const { onIntent } = mountSell(makeState(hdvState(), 10));
    fireEvent.click(
      screen.getByRole("option", { name: /Anillo del Aventurero/u }),
    );
    const form = screen.getByRole("region", {
      name: "Poner a la venta Anillo del Aventurero",
    });
    // Una sola unidad: solo x1.
    expect(
      within(within(form).getByRole("combobox", { name: "Lote" }))
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["x1"]);
    const price = within(form).getByLabelText("Precio del lote");
    fireEvent.change(price, { target: { value: "50000" } });
    fireEvent.blur(price);
    expect(screen.getByTestId("hdv-tax").textContent).toContain("1\u202f000");
    const put = within(form).getByRole("button", { name: "Poner a la venta" });
    expect(isDisabled(put)).toBe(true);
    expect(screen.getByText("No tienes kamas para pagar la tasa")).toBeTruthy();
    // «Tus objetos en venta (1 de 40)» y «Retirar» manda `hdvWithdraw` con su línea.
    expect(screen.getByText(/Tus objetos en venta \(1 de 40\)/u)).toBeTruthy();
    expect(screen.getByText("Lote x100 · quedan 350 h")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Retirar Trigo (lote x100)" }),
    );
    expect(onIntent).toHaveBeenCalledWith({
      type: "hdvWithdraw",
      offerId: 38209,
    });
  });

  it("sell footer switches to buy mode and opens Mis ventas", () => {
    const { onBuyMode, onHistory } = mountSell(makeState(hdvState()));
    fireEvent.click(screen.getByRole("button", { name: "Modo compra" }));
    fireEvent.click(screen.getByRole("button", { name: "Mis ventas" }));
    expect(onBuyMode).toHaveBeenCalledTimes(1);
    expect(onHistory).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Modo venta" })).toBeNull();
  });
});

const ROW = (n: number) => ({
  templateId: 9000 + n, // el lang no los conoce: se ve el nombre del servidor
  name: `Trigo ${n}`,
  quantity: 10,
  kamas: 100 + n,
  at: 1_792_822_077_564 - n * 3_600_000,
});

function historySlot(
  over: Partial<DemonisHdv["history"]>,
): Partial<DemonisHdv> {
  return {
    history: {
      ...createInitialState("s1").demonis.hdv.history,
      ...over,
    },
  };
}

describe("SalesHistory", () => {
  function mountHistory(state: SessionState) {
    const onIntent = vi.fn((_: Intent) => ok());
    const view = render(
      wrap(
        <SalesHistory
          lang={LANG}
          state={state}
          onIntent={onIntent}
          onClose={() => {}}
        />,
      ),
    );
    return { ...view, onIntent };
  }

  it("SalesHistory pages with more flag", () => {
    const page0 = makeState(
      undefined,
      0,
      historySlot({
        reqId: 1,
        query: { page: 0 },
        status: "ok",
        data: {
          page: 0,
          since: 1_790_495_794_103,
          more: true,
          rows: Array.from({ length: 12 }, (_, i) => ROW(i)),
        },
      }),
    );
    const { onIntent, rerender } = mountHistory(page0);
    // Al abrir pide la página 0.
    expect(onIntent).toHaveBeenNthCalledWith(1, {
      type: "hdvHistoryPage",
      page: 0,
    });
    expect(screen.getAllByRole("row")).toHaveLength(13); // cabecera + 12
    expect(screen.getByText("Trigo 3")).toBeTruthy();
    expect(screen.getByText("+103")).toBeTruthy();
    expect(
      screen.getByText(/Historial disponible desde \d\d\/\d\d\/\d{4}/u),
    ).toBeTruthy();
    const prev = screen.getByRole("button", { name: "Anterior" });
    const next = screen.getByRole("button", { name: "Siguiente" });
    expect(isDisabled(prev)).toBe(true);
    expect(isDisabled(next)).toBe(false);
    fireEvent.click(next);
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "hdvHistoryPage",
      page: 1,
    });

    // Página 1 sin `more`: «Siguiente» deshabilitado, «Anterior» vuelve a la 0.
    const page1 = makeState(
      undefined,
      0,
      historySlot({
        reqId: 2,
        query: { page: 1 },
        status: "ok",
        data: {
          page: 1,
          since: 1_790_495_794_103,
          more: false,
          rows: [ROW(20)],
        },
      }),
    );
    rerender(
      wrap(
        <SalesHistory
          lang={LANG}
          state={page1}
          onIntent={onIntent}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByText("página 2")).toBeTruthy();
    expect(isDisabled(screen.getByRole("button", { name: "Siguiente" }))).toBe(
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "hdvHistoryPage",
      page: 0,
    });
    // La fecha es local, `dd/mm/aaaa hh:mm`.
    expect(
      within(screen.getAllByRole("row")[1] as HTMLElement).getByText(
        /^\d\d\/\d\d\/\d{4} \d\d:\d\d$/u,
      ),
    ).toBeTruthy();
  });

  it("SalesHistory shows empty, busy and unavailable states", () => {
    const empty = makeState(
      undefined,
      0,
      historySlot({
        reqId: 1,
        query: { page: 0 },
        status: "ok",
        data: { page: 0, since: 1, more: false, rows: [] },
      }),
    );
    const { rerender, onIntent } = mountHistory(empty);
    expect(screen.getByText("Aún no has vendido nada")).toBeTruthy();
    const busy = makeState(
      undefined,
      0,
      historySlot({
        reqId: 2,
        query: { page: 0 },
        status: "busy",
        dueAt: 5000,
        data: { page: 0, since: 1, more: false, rows: [ROW(1)] },
      }),
    );
    rerender(
      wrap(
        <SalesHistory
          lang={LANG}
          state={busy}
          onIntent={onIntent}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByText("Actualizando…")).toBeTruthy();
    const down = makeState(
      undefined,
      0,
      historySlot({ reqId: 3, status: "unavailable" }),
    );
    rerender(
      wrap(
        <SalesHistory
          lang={LANG}
          state={down}
          onIntent={onIntent}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "El historial no está disponible ahora",
    );
  });

  it("SalesHistory retries once when the local window refuses", () => {
    vi.useFakeTimers();
    try {
      const onIntent = vi
        .fn((_: Intent): IntentResult => ({ ok: true }))
        .mockReturnValueOnce({ ok: false, reason: "busy" });
      render(
        wrap(
          <SalesHistory
            lang={LANG}
            state={makeState(undefined)}
            onIntent={onIntent}
            onClose={() => {}}
          />,
        ),
      );
      expect(onIntent).toHaveBeenCalledTimes(1);
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(onIntent).toHaveBeenCalledTimes(2);
      expect(onIntent).toHaveBeenLastCalledWith({
        type: "hdvHistoryPage",
        page: 0,
      });
      expect(screen.getByText("Cargando tus ventas…")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

const HOUR = 3_600_000;
const UNTIL = 1_792_822_089_989;

function marketSlot(over: Partial<DemonisHdv["market"]>): Partial<DemonisHdv> {
  return {
    market: { ...createInitialState("s1").demonis.hdv.market, ...over },
  };
}

describe("MarketStats", () => {
  function mountStats(
    state: SessionState,
    onIntent = vi.fn((_: Intent) => ok()),
  ) {
    const view = render(
      wrap(
        <MarketStats
          state={state}
          lang={LANG}
          templateId={2475}
          onIntent={onIntent}
          onClose={() => {}}
        />,
      ),
    );
    return { ...view, onIntent };
  }

  it("MarketStats defaults to both sources", () => {
    const { onIntent } = mountStats(makeState(undefined));
    expect(onIntent).toHaveBeenCalledTimes(1);
    expect(onIntent).toHaveBeenCalledWith({
      type: "hdvMarketQuery",
      templateId: 2475,
      days: 7,
      source: 2,
    });
    const origin = screen.getByRole("group", { name: "Origen" });
    expect(
      within(origin)
        .getByRole("button", { name: "Ambos" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText("Cargando las estadísticas…")).toBeTruthy();
    // Cambiar el origen pide otra vez con el nuevo.
    fireEvent.click(within(origin).getByRole("button", { name: "Jugadores" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "hdvMarketQuery",
      templateId: 2475,
      days: 7,
      source: 0,
    });
  });

  it("MarketStats hourly buckets for one day", () => {
    // `YHM|6|38|M|ok|…` de `golden/hdv/market.jsonl` (1 día), con una segunda cubeta.
    const since = UNTIL - 24 * HOUR;
    const state = makeState(
      undefined,
      0,
      marketSlot({
        reqId: 1,
        query: { templateId: 2475, days: 1, source: 2 },
        status: "ok",
        data: {
          since,
          until: UNTIL,
          buckets: [
            {
              start: 1_792_821_600_000 - 2 * HOUR,
              units: 4,
              kamas: 2000,
              last: 0,
            },
            {
              start: 1_792_821_600_000,
              units: 1,
              kamas: 5,
              last: 1_792_822_077_564,
            },
          ],
        },
      }),
    );
    const { container, onIntent } = mountStats(state);
    fireEvent.click(screen.getByRole("button", { name: "24 h" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "hdvMarketQuery",
      templateId: 2475,
      days: 1,
      source: 2,
    });
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Unidades vendidas y precio medio por hora",
    );
    // 25 cubetas de 1 h (de la de `since` a la de `until`), 2 con ventas.
    const hits = container.querySelectorAll("svg rect[tabindex='0']");
    expect(hits).toHaveLength(25);
    expect(container.querySelectorAll("svg circle")).toHaveLength(2);
    const label = (el: Element | undefined) =>
      el?.getAttribute("aria-label") ?? "";
    expect(label(hits[22])).toMatch(
      /^\d{1,2} h: 4 vendidos a 500 kamas por unidad$/u,
    );
    expect(label(hits[23])).toMatch(/^\d{1,2} h: sin ventas$/u);
    expect(label(hits[24])).toMatch(
      /^\d{1,2} h: 1 vendidos a 5 kamas por unidad$/u,
    );
    // Etiquetas del eje en horas consecutivas.
    const h22 = Number(label(hits[22]).split(" ")[0]);
    expect(Number(label(hits[24]).split(" ")[0])).toBe((h22 + 2) % 24);
    // Tooltip al pasar por encima.
    fireEvent.mouseEnter(hits[24] as Element);
    expect(screen.getByRole("tooltip").textContent).toMatch(
      /1 vendidos a 5 kamas/u,
    );
    // Totales del periodo.
    expect(screen.getByText("Vendidos: 5")).toBeTruthy();
    expect(screen.getByText("Mínimo: 5")).toBeTruthy();
    expect(screen.getByText("Máximo: 500")).toBeTruthy();
    expect(
      screen.getByText("Origen: jugadores y mercadillo automático"),
    ).toBeTruthy();
  });

  it("MarketStats shows unavailable state", () => {
    const state = makeState(
      undefined,
      0,
      marketSlot({
        reqId: 1,
        query: { templateId: 2475, days: 7, source: 2 },
        status: "unavailable",
      }),
    );
    mountStats(state);
    expect(screen.getByRole("alert").textContent).toBe(
      "Las estadísticas no están disponibles ahora",
    );
    expect(screen.queryByRole("img")).toBeNull();
    // `invalid` tiene su propio texto.
    const invalid = makeState(
      undefined,
      0,
      marketSlot({
        reqId: 2,
        query: { templateId: 2475, days: 7, source: 2 },
        status: "invalid",
      }),
    );
    render(
      wrap(
        <MarketStats
          state={invalid}
          lang={LANG}
          templateId={2475}
          onIntent={ok}
          onClose={() => {}}
        />,
      ),
    );
    expect(
      screen.getByText("El servidor no acepta esta consulta"),
    ).toBeTruthy();
  });
});
