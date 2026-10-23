import {
  createInitialState,
  type ExchangeState,
  type Intent,
  type IntentResult,
  type ItemInstance,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { NpcShop } from "../../src/panels/shop";

const LANG: LangData = {
  items: {
    I: {
      u: {
        "311": { n: "Agua", t: 15, l: 1, g: 26, p: 40 },
        "6857": { n: "Cerveza de Astrub", t: 37, l: 1, g: 4, p: 1000 },
        "2": { n: "Pan de Amakna", t: 12, l: 1, g: 2, p: 250 },
      },
      t: {
        "15": { n: "Material de alquimia", t: 15 },
        "37": { n: "Pócima", t: 7 },
        "12": { n: "Pan", t: 6 },
      },
      ss: {},
    },
  },
} as unknown as LangData;

function bagItem(guid: number, templateId: number, quantity: number) {
  return {
    guid,
    templateId,
    quantity,
    position: -1,
    effects: [],
    rarity: { raw: 100, tier: 0 },
    raw: "",
  } as ItemInstance;
}

function makeState(
  kamas: number,
  exchange: Partial<ExchangeState> = {},
): SessionState {
  const base = createInitialState("s1");
  return {
    ...base,
    phase: "world",
    inventory: {
      ...base.inventory,
      items: new Map([[77, bagItem(77, 2, 10)]]),
      kamas,
    },
    exchange: {
      type: 0,
      phase: "open",
      local: { items: new Map(), kamas: 0 },
      distant: { items: new Map(), kamas: 0 },
      ready: { local: false, distant: false },
      lastError: null,
      shop: [
        { templateId: 311, effects: [] },
        { templateId: 6857, effects: [] },
      ],
      ...exchange,
    } as ExchangeState,
  };
}

function mount(
  state: SessionState,
  onIntent: (i: Intent) => IntentResult = () => ({ ok: true }),
): void {
  render(
    <WindowManager store={memoryStore()}>
      <NpcShop
        state={state}
        lang={LANG}
        onIntent={onIntent}
        onClose={() => {}}
        npcName="Sotsiah Peh"
      />
    </WindowManager>,
  );
}

describe("NpcShop", () => {
  it("NpcShop disables buy without kamas", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    mount(makeState(500), onIntent);
    const water = screen.getByRole("button", { name: "Comprar Agua" });
    const beer = screen.getByRole("button", {
      name: "Comprar Cerveza de Astrub",
    });
    expect(water.getAttribute("aria-disabled")).toBeNull();
    expect(beer.getAttribute("aria-disabled")).toBe("true");
    expect(beer.getAttribute("title")).toBe("No tienes kamas suficientes");
    fireEvent.click(beer);
    expect(onIntent).not.toHaveBeenCalled();
    // La cantidad cuenta: 13 aguas cuestan 520 kamas y no alcanzan.
    fireEvent.change(screen.getByLabelText("Cantidad de Agua"), {
      target: { value: "13" },
    });
    expect(water.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(screen.getByLabelText("Cantidad de Agua"), {
      target: { value: "12" },
    });
    fireEvent.click(water);
    expect(onIntent).toHaveBeenCalledWith({
      type: "buy",
      templateId: 311,
      quantity: 12,
    });
  });

  it("NpcShop sells selected quantity", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    mount(makeState(500), onIntent);
    fireEvent.click(screen.getByRole("tab", { name: "Vender" }));
    // El PNJ paga prix / 10: 250 / 10 = 25 K por unidad.
    expect(screen.getByText("25 K")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Cantidad de Pan de Amakna"), {
      target: { value: "3" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Vender Pan de Amakna" }),
    );
    expect(onIntent).toHaveBeenCalledWith({
      type: "sell",
      guid: 77,
      quantity: 3,
    });
  });

  it("NpcShop shows loading, empty and error states", () => {
    mount(
      makeState(500, { shop: undefined } as unknown as Partial<ExchangeState>),
    );
    expect(screen.getByText("Abriendo la tienda...")).toBeTruthy();
    document.body.innerHTML = "";
    mount(makeState(500, { shop: [] }));
    expect(screen.getByText("Este PNJ no tiene nada a la venta")).toBeTruthy();
    document.body.innerHTML = "";
    mount(makeState(500, { shopResult: { kind: "buyError", count: 1 } }));
    expect(screen.getByRole("alert").textContent).toBe(
      "No se ha podido comprar",
    );
  });
});
