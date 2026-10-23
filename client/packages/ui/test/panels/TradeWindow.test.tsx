import {
  createInitialState,
  type ExchangeState,
  type Intent,
  type IntentResult,
  type ItemInstance,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { memoryStore, WindowManager } from "../../src/components/Window";
import { TradePanel } from "../../src/panels/trade";

const LANG: LangData = {
  items: {
    I: {
      u: {
        "1": { n: "Anillo del Alba", t: 3, l: 5, g: 1, w: 1 },
        "2": { n: "Pan de Amakna", t: 12, l: 1, g: 2, w: 1 },
      },
      t: { "3": { n: "Anillo", t: 3 }, "12": { n: "Pan", t: 6 } },
    },
  },
} as unknown as LangData;

function item(guid: number, templateId: number, quantity = 1): ItemInstance {
  return {
    guid,
    templateId,
    quantity,
    position: -1,
    effects: [],
    rarity: { raw: 100, tier: 0 },
    raw: "",
  };
}

function exchange(over: Partial<ExchangeState> = {}): ExchangeState {
  return {
    type: 1,
    peerId: 40,
    phase: "open",
    local: { items: new Map(), kamas: 0 },
    distant: { items: new Map(), kamas: 0 },
    ready: { local: false, distant: false },
    lastError: null,
    ...over,
  };
}

function makeState(ex: ExchangeState | null): SessionState {
  const base = createInitialState("s1");
  const items = [item(10, 1), item(11, 2, 5)];
  return {
    ...base,
    phase: "world",
    character: {
      id: 39,
      name: "Dcos",
      level: 10,
      classId: 9,
      sex: 0,
      gfx: 90,
      colors: [-1, -1, -1],
      itemsWire: [],
      restrictions: 0,
    },
    inventory: {
      ...base.inventory,
      items: new Map(items.map((i) => [i.guid, i])),
      kamas: 1500,
    },
    exchange: ex,
  };
}

function mount(
  state: SessionState,
  onIntent: (i: Intent) => IntentResult = () => ({ ok: true }),
): void {
  render(
    <WindowManager store={memoryStore()}>
      <ContextMenuProvider>
        <TradePanel state={state} lang={LANG} onIntent={onIntent} />
      </ContextMenuProvider>
    </WindowManager>,
  );
}

describe("TradeWindow", () => {
  it("TradeWindow shows both ready states", () => {
    mount(makeState(exchange({ ready: { local: true, distant: false } })));
    const mine = screen.getByTestId("trade-mine");
    const theirs = screen.getByTestId("trade-theirs");
    expect(mine.hasAttribute("data-ready")).toBe(true);
    expect(within(mine).getByText("validado")).toBeTruthy();
    expect(theirs.hasAttribute("data-ready")).toBe(false);
    expect(within(theirs).queryByText("validado")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Anular validación" }),
    ).toBeTruthy();
  });

  it("TradeWindow shows both ready states for the other side", () => {
    mount(makeState(exchange({ ready: { local: false, distant: true } })));
    expect(screen.getByTestId("trade-theirs").hasAttribute("data-ready")).toBe(
      true,
    );
    expect(screen.getByTestId("trade-mine").hasAttribute("data-ready")).toBe(
      false,
    );
    expect(screen.getByRole("button", { name: "Validar" })).toBeTruthy();
  });

  it("TradeWindow asks quantity for stacks", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(() => ({ ok: true }));
    mount(makeState(exchange()), onIntent);
    // Un objeto suelto se ofrece directo.
    fireEvent.click(screen.getByRole("button", { name: "Anillo del Alba" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "offerItem",
      guid: 10,
      quantity: 1,
    });
    onIntent.mockClear();
    // Una pila pide la cantidad antes.
    fireEvent.click(screen.getByRole("button", { name: /Pan de Amakna/ }));
    expect(onIntent).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", {
      name: /Ofrecer Pan de Amakna/,
    });
    const input = within(dialog).getByRole("textbox");
    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.blur(input);
    fireEvent.click(within(dialog).getByRole("button", { name: "Ofrecer" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "offerItem",
      guid: 11,
      quantity: 3,
    });
  });

  it("TradePanel answers an incoming request", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(() => ({ ok: true }));
    mount(
      makeState(exchange({ phase: "requested", requestedBy: 40 })),
      onIntent,
    );
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "acceptTrade" });
  });

  it("TradePanel toasts a finished trade", () => {
    mount(makeState(exchange({ phase: "closing", result: "done" })));
    expect(screen.getByText("Intercambio realizado")).toBeTruthy();
  });
});
