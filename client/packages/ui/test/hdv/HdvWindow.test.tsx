/**
 * Ventana del HDV, modo compra (sprint 25, T6). El estado se construye a mano con la forma de
 * `HdvState` (T5) y la vista sale de los selectores reales de `@dc/game-core`.
 */

import {
  createInitialState,
  type ExchangeState,
  type Intent,
  type IntentResult,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { type HdvSnapshot, HdvWindow } from "../../src/panels/hdv";

type HdvState = NonNullable<ExchangeState["hdv"]>;

const hex = (n: number): string => n.toString(16);
/** `<idHex>#<minHex>#<maxHex>#0#0d0+0`, como `ISTA`. */
const fx = (id: number, min: number, max = 0): string =>
  `${hex(id)}#${hex(min)}#${hex(max)}#0#0d0+0`;

const FILLER = Array.from({ length: 30 }, (_, i) => ({
  id: 9000 + i,
  name: `Sortija ${String(i).padStart(2, "0")}`,
  level: 40 + i,
  stats: [fx(125, 10 + i, 20 + i)],
}));

const MODELS = [
  {
    id: 2475,
    name: "Anillo del Aventurero",
    level: 1,
    set: 5,
    stats: [fx(118, 1, 2), fx(123, 1, 2)],
  },
  { id: 768, name: "Camafeoso", level: 1, stats: [fx(126, 1, 3)] },
  {
    id: 8448,
    name: "Anillo de la Rata Negra",
    level: 98,
    stats: [fx(118, 20, 30)],
    conditions: "CS>150",
  },
  ...FILLER,
];

function makeLang(): LangData {
  const u: Record<string, Record<string, unknown>> = {};
  const ista: Record<string, string> = {};
  for (const m of MODELS) {
    u[String(m.id)] = {
      n: m.name,
      l: m.level,
      t: 9,
      g: 1,
      w: 1,
      ...("set" in m ? { s: m.set } : {}),
      ...("conditions" in m ? { c: m.conditions } : {}),
    };
    ista[String(m.id)] = m.stats.join(",");
  }
  return {
    items: {
      I: { u, t: { "9": { n: "Anillo", t: 3 }, "1": { n: "Amuleto", t: 3 } } },
    },
    itemstats: { ISTA: ista },
    itemsets: {
      IS: { "5": { n: "Set del Joven Aventurero", i: [2475] } },
    },
    effects: {
      E: {
        "118": { d: "+#1{~1~2 a }#2 a la fuerza" },
        "123": { d: "+#1{~1~2 a }#2 a la suerte" },
        "125": { d: "+#1{~1~2 a }#2 a la vitalidad" },
        "126": { d: "+#1{~1~2 a }#2 a la inteligencia" },
      },
    },
  } as unknown as LangData;
}

const LANG = makeLang();
const TEMPLATES = MODELS.map((m) => m.id);

function hdvState(over: Partial<HdvState> = {}): HdvState {
  return {
    info: {
      mode: "buy",
      lots: [1, 10, 100],
      types: [9, 1],
      tax: 1,
      levelMax: 200,
      maxAccountItems: 40,
      sellHours: 350,
    },
    type: 9,
    soulType: false,
    templates: TEMPLATES,
    selected: null,
    lines: new Map(),
    average: null,
    pendingBuy: null,
    lastMessage: null,
    searchFound: null,
    templatesPending: false,
    linesPending: false,
    sell: { offers: [], listed: false, session: [] },
    ...over,
  };
}

function makeState(hdv: HdvState, kamas = 10_000): SessionState {
  const base = createInitialState("s1");
  return {
    ...base,
    phase: "world",
    inventory: { ...base.inventory, kamas },
    exchange: {
      type: 11,
      phase: "open",
      local: { items: new Map(), kamas: 0 },
      distant: { items: new Map(), kamas: 0 },
      ready: { local: false, distant: false },
      lastError: null,
      hdv,
    } as ExchangeState,
  };
}

const RARITY = { raw: 100, tier: 0 } as const;

/** Modelo 2475 seleccionado con dos líneas x1 (5 642 y 6 100) y precio medio 4 860. */
function withOffers(): HdvState {
  return hdvState({
    selected: 2475,
    average: 4860,
    lines: new Map([
      [
        0,
        {
          lineId: 0,
          templateId: 2475,
          effects: [],
          rarity: RARITY,
          prices: [5642, null, null],
        },
      ],
      [
        3,
        {
          lineId: 3,
          templateId: 2475,
          effects: [],
          rarity: RARITY,
          prices: [6100, null, null],
        },
      ],
    ]),
  });
}

function ui(
  state: SessionState,
  onIntent: (i: Intent) => IntentResult,
): ReactElement {
  return (
    <WindowManager store={memoryStore()}>
      <HdvWindow
        state={state}
        lang={LANG}
        now={() => 0}
        onIntent={onIntent}
        onClose={() => {}}
      />
    </WindowManager>
  );
}

function mount(
  state: SessionState,
  onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true })),
) {
  const view = render(ui(state, onIntent));
  return { ...view, onIntent };
}

const modelOptions = (): HTMLElement[] =>
  within(
    screen.getByRole("listbox", { name: "Objetos de la categoría" }),
  ).getAllByRole("option");
const optionNames = (): string[] =>
  modelOptions().map((o) => o.querySelector("b")?.textContent ?? "");

// jsdom no maqueta: el virtualizador lee el tamaño del contenedor de offsetWidth/offsetHeight.
const sizes = { offsetHeight: 200, offsetWidth: 400 } as const;
const saved = new Map<string, PropertyDescriptor | undefined>();

describe("HdvWindow", () => {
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

  it("HdvWindow filters keep selection and scroll", async () => {
    const { onIntent } = mount(
      makeState(hdvState({ selected: 9005, linesPending: true })),
    );
    const list = screen.getByRole("listbox", {
      name: "Objetos de la categoría",
    });
    list.scrollTop = 96;
    fireEvent.scroll(list);
    // «Sortija» deja fuera los tres anillos de nivel 1 y 98; la seleccionada sigue.
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "sortija" },
    });
    await waitFor(() =>
      expect(optionNames().every((n) => n.startsWith("Sortija"))).toBe(true),
    );
    // La misma lista (no se vuelve a montar) con el mismo desplazamiento.
    expect(
      screen.getByRole("listbox", { name: "Objetos de la categoría" }),
    ).toBe(list);
    expect(list.scrollTop).toBe(96);
    const selected = modelOptions().filter(
      (o) => o.getAttribute("aria-selected") === "true",
    );
    expect(selected.map((o) => o.querySelector("b")?.textContent)).toEqual([
      "Sortija 05",
    ]);
    expect(onIntent).not.toHaveBeenCalled();
  });

  it("HdvWindow searches the other categories with EHS", async () => {
    // Categoría 1 (amuletos) abierta y sin nada; el anillo está en la 9.
    const { onIntent } = mount(makeState(hdvState({ type: 1, templates: [] })));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "camafeo" },
    });
    const button = await screen.findByRole("button", {
      name: "Camafeoso · Anillo",
    });
    fireEvent.click(button);
    expect(onIntent).toHaveBeenCalledWith({
      type: "hdvSearch",
      category: 9,
      templateId: 768,
    });
  });

  it("HdvWindow reset keeps category", async () => {
    const { onIntent } = mount(makeState(hdvState()));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "camafeo" },
    });
    fireEvent.change(
      screen.getByRole("combobox", {
        name: "Añadir un efecto a Características principales",
      }),
      { target: { value: "126" } },
    );
    await waitFor(() => expect(optionNames()).toEqual(["Camafeoso"]));
    expect(screen.getByLabelText("Mínimo de Inteligencia")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Restablecer" }));
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("");
    expect(screen.queryByLabelText("Mínimo de Inteligencia")).toBeNull();
    await waitFor(() => expect(optionNames().length).toBeGreaterThan(3));
    // La categoría sigue elegida y no se ha pedido otra.
    expect(screen.getByText("Anillo")).toBeTruthy();
    expect(onIntent).not.toHaveBeenCalled();
  });

  it("HdvWindow keeps filters after sell mode round trip", async () => {
    let snap: HdvSnapshot | undefined;
    const onSnapshot = (next: HdvSnapshot): void => {
      snap = next;
    };
    const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
    const withSnap = (state: SessionState, initial?: HdvSnapshot) => (
      <WindowManager store={memoryStore()}>
        <HdvWindow
          state={state}
          lang={LANG}
          now={() => 0}
          onIntent={onIntent}
          onClose={() => {}}
          initial={initial}
          onSnapshot={onSnapshot}
        />
      </WindowManager>
    );
    // Modo compra: el jugador busca, añade un criterio y tiene el modelo 2475 seleccionado.
    const buy = render(withSnap(makeState(withOffers())));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "anillo" },
    });
    fireEvent.change(
      screen.getByRole("combobox", {
        name: "Añadir un efecto a Características principales",
      }),
      { target: { value: "118" } },
    );
    await waitFor(() => {
      expect(snap?.draft.text).toBe("anillo");
      expect(snap?.draft.effects.map((e) => e.effectId)).toEqual([118]);
    });
    expect(snap).toMatchObject({ category: 9, model: 2475 });
    // Modo venta: el `EV` desmonta la ventana.
    buy.unmount();
    // `ECK11` de vuelta: sin categoría ni selección, con lo guardado como arranque.
    const back = render(
      withSnap(
        makeState(hdvState({ type: null, templates: [], selected: null })),
        snap,
      ),
    );
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe(
      "anillo",
    );
    expect(screen.getByLabelText("Mínimo de Fuerza")).toBeTruthy();
    await waitFor(() =>
      expect(onIntent).toHaveBeenCalledWith({
        type: "hdvOpenType",
        category: 9,
      }),
    );
    expect(onIntent).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "hdvSelect" }),
    );
    // Llega la `EHL`: se vuelve a seleccionar el modelo.
    back.rerender(withSnap(makeState(hdvState({ selected: null })), snap));
    await waitFor(() =>
      expect(onIntent).toHaveBeenCalledWith({
        type: "hdvSelect",
        templateId: 2475,
      }),
    );
  });

  it("HdvWindow add effect validates min max", async () => {
    mount(makeState(hdvState()));
    fireEvent.change(
      screen.getByRole("combobox", {
        name: "Añadir un efecto a Características principales",
      }),
      { target: { value: "118" } },
    );
    // El efecto deja de ofrecerse una vez añadido.
    const add = screen.getByRole("combobox", {
      name: "Añadir un efecto a Características principales",
    });
    expect(
      within(add)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).not.toContain("Fuerza");
    await waitFor(() =>
      expect(optionNames()).toEqual([
        "Anillo del Aventurero",
        "Anillo de la Rata Negra",
      ]),
    );
    const min = screen.getByLabelText("Mínimo de Fuerza");
    const max = screen.getByLabelText("Máximo de Fuerza");
    fireEvent.change(min, { target: { value: "25" } });
    fireEvent.blur(min);
    await waitFor(() =>
      expect(optionNames()).toEqual(["Anillo de la Rata Negra"]),
    );
    fireEvent.change(max, { target: { value: "10" } });
    fireEvent.blur(max);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/máximo/i);
    // Con el error, la lista se queda con los últimos criterios válidos (mínimo 25).
    await waitFor(() =>
      expect(optionNames()).toEqual(["Anillo de la Rata Negra"]),
    );
    fireEvent.change(max, { target: { value: "30" } });
    fireEvent.blur(max);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    await waitFor(() =>
      expect(optionNames()).toEqual(["Anillo de la Rata Negra"]),
    );
  });

  it("HdvWindow buy asks confirmation", () => {
    const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
    const { rerender } = mount(makeState(withOffers(), 10_000), onIntent);
    const rows = screen.getAllByRole("row").filter((r) => r.dataset.line);
    expect(rows.map((r) => r.dataset.line)).toEqual(["0", "3"]);
    const cheapest = rows[0] as HTMLElement;
    fireEvent.click(within(cheapest).getByRole("button", { name: "Comprar" }));
    expect(onIntent).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", {
      name: "¿Comprar Anillo del Aventurero?",
    });
    expect(dialog.textContent).toContain("Por 5 642 kamas. Te quedarán 4 358.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Comprar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "hdvBuy",
      lineId: 0,
      lot: 1,
      price: 5642,
    });
    // Sin kamas, «Comprar» queda deshabilitado y no abre nada.
    onIntent.mockClear();
    rerender(ui(makeState(withOffers(), 6000), onIntent));
    const poor = screen
      .getAllByRole("row")
      .find((r) => r.dataset.line === "3") as HTMLElement;
    const button = within(poor).getByRole("button", { name: "Comprar" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(screen.queryByRole("dialog", { name: /¿Comprar/ })).toBeNull();
    expect(onIntent).not.toHaveBeenCalled();
  });

  it("HdvWindow keeps the dialog open when the price changed", () => {
    // El servidor-simulado rechaza el precio viejo como lo haría `hdvBuyIntent`.
    const onIntent = vi.fn(
      (i: Intent): IntentResult =>
        i.type === "hdvBuy" && i.price !== 7000
          ? { ok: false, reason: "changed" }
          : { ok: true },
    );
    const { rerender } = mount(makeState(withOffers(), 10_000), onIntent);
    const cheapest = screen
      .getAllByRole("row")
      .find((r) => r.dataset.line === "0") as HTMLElement;
    fireEvent.click(within(cheapest).getByRole("button", { name: "Comprar" }));
    const dialog = screen.getByRole("dialog", { name: /¿Comprar/ });
    expect(dialog.textContent).toMatch(/Por 5\s642 kamas/);
    // Llega un `EHm+` con el precio nuevo mientras el diálogo sigue abierto.
    const base = withOffers();
    const line = base.lines.get(0);
    if (line === undefined) throw new Error("sin línea 0");
    const moved = hdvState({
      ...base,
      lines: new Map(base.lines).set(0, {
        ...line,
        prices: [7000, null, null],
      }),
    });
    rerender(ui(makeState(moved, 10_000), onIntent));
    fireEvent.click(within(dialog).getByRole("button", { name: "Comprar" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "hdvBuy",
      lineId: 0,
      lot: 1,
      price: 5642,
    });
    const again = screen.getByRole("dialog", { name: /¿Comprar/ });
    expect(again.textContent).toContain("El precio ha cambiado.");
    expect(again.textContent).toMatch(/Por 7\s000 kamas/);
    fireEvent.click(within(again).getByRole("button", { name: "Comprar" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "hdvBuy",
      lineId: 0,
      lot: 1,
      price: 7000,
    });
    expect(screen.queryByRole("dialog", { name: /¿Comprar/ })).toBeNull();
  });

  it("HdvWindow no offers keeps sheet", () => {
    mount(makeState(hdvState({ selected: 8448, average: 0 })));
    const sheet = screen.getByRole("region", {
      name: "Ficha de Anillo de la Rata Negra",
    });
    expect(
      within(sheet).getByText("No hay ofertas para este objeto"),
    ).toBeTruthy();
    expect(within(sheet).getByText("Niv. 98")).toBeTruthy();
    expect(within(sheet).getByText("+20 a 30 a la fuerza")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("tab", { name: "Condiciones" }));
    expect(within(sheet).getByText("Fuerza > 150")).toBeTruthy();
    // Sin panoplia, su pestaña está deshabilitada.
    expect(
      within(sheet)
        .getByRole("tab", { name: "Panoplia" })
        .hasAttribute("data-disabled"),
    ).toBe(true);
  });

  it("HdvWindow ignores reorder requests", async () => {
    vi.useFakeTimers();
    try {
      const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
      const { rerender } = mount(makeState(withOffers()), onIntent);
      fireEvent.change(screen.getByRole("searchbox"), {
        target: { value: "anillo" },
      });
      fireEvent.change(
        screen.getByRole("combobox", {
          name: "Añadir un efecto a Características principales",
        }),
        { target: { value: "123" } },
      );
      const levelMax = screen.getByLabelText("Nivel máximo");
      fireEvent.change(levelMax, { target: { value: "50" } });
      fireEvent.blur(levelMax);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(optionNames()).toEqual(["Anillo del Aventurero"]);
      // Repintar con el mismo estado (o con una `EHL` reordenada) tampoco pide nada.
      rerender(
        ui(
          makeState({ ...withOffers(), templates: [...TEMPLATES].reverse() }),
          onIntent,
        ),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      expect(onIntent).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
