import {
  createBatchRunner,
  createFakeClock,
  createInitialState,
  type ExchangeState,
  type Intent,
  type IntentResult,
  type ItemInstance,
  type LangData,
  type Session,
  type SessionState,
} from "@dc/game-core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { describe, expect, it } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { StorageWindow } from "../../src/panels/storage";

const LANG: LangData = {
  items: {
    I: {
      u: {
        "2": { n: "Pan de Amakna", t: 12, l: 1, g: 2, p: 250 },
        "421": { n: "Hierro", t: 38, l: 1, g: 4 },
        "289": { n: "Trigo", t: 38, l: 1, g: 5 },
      },
      t: {
        "12": { n: "Pan", t: 6 },
        "38": { n: "Recurso", t: 9 },
      },
      ss: {},
    },
  },
} as unknown as LangData;

function item(
  guid: number,
  templateId: number,
  quantity: number,
  position = -1,
): ItemInstance {
  return {
    guid,
    templateId,
    quantity,
    position,
    effects: [],
    rarity: { raw: 100, tier: 0 },
    raw: "",
  } as ItemInstance;
}

function baseState(): SessionState {
  const base = createInitialState("s1");
  const bag = new Map<number, ItemInstance>();
  for (let i = 1; i <= 6; i++) bag.set(i, item(i, i % 2 === 0 ? 2 : 421, i));
  bag.set(99, item(99, 289, 1, 1));
  return {
    ...base,
    phase: "world",
    inventory: { ...base.inventory, items: bag, kamas: 84436 },
    exchange: {
      type: 5,
      phase: "open",
      local: { items: new Map(), kamas: 0 },
      distant: { items: new Map(), kamas: 0 },
      ready: { local: false, distant: false },
      lastError: null,
      storage: { items: new Map([[500, item(500, 289, 12)]]), kamas: 1250000 },
    } as ExchangeState,
  };
}

/** Sesión falsa: `do` solo anota la orden; `confirm` aplica el depósito como lo haría `OQ`/`OR`. */
function fakeSession(initial: SessionState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const sent: Intent[] = [];
  const emit = (): void => {
    for (const cb of [...listeners]) cb();
  };
  const session = {
    getState: () => state,
    subscribe: (cb: () => void) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    do: (intent: Intent): IntentResult => {
      sent.push(intent);
      return { ok: true };
    },
  } as unknown as Pick<Session, "getState" | "subscribe" | "do">;
  const confirm = (guid: number): void => {
    const items = new Map(state.inventory.items);
    items.delete(guid);
    state = { ...state, inventory: { ...state.inventory, items } };
    emit();
  };
  return { session, sent, confirm };
}

function Harness({
  fake,
  onClose = () => {},
}: {
  fake: ReturnType<typeof fakeSession>;
  onClose?: () => void;
}) {
  const clock = createFakeClock(0);
  const state = useSyncExternalStore(
    fake.session.subscribe,
    fake.session.getState,
  );
  return (
    <WindowManager store={memoryStore()}>
      <StorageWindow
        state={state}
        lang={LANG}
        onIntent={fake.session.do}
        onClose={onClose}
        createRunner={(plan) =>
          createBatchRunner({ session: fake.session, clock, plan })
        }
      />
    </WindowManager>
  );
}

describe("StorageWindow", () => {
  it("StorageWindow runs transfer all with progress", () => {
    const fake = fakeSession(baseState());
    render(<Harness fake={fake} />);
    expect(screen.getByRole("dialog", { name: "Banco" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Transferir todo →" }));
    // Seis objetos de la mochila; el equipado (guid 99) no entra. Salen 4 a la vez.
    expect(screen.getByText("0/6")).toBeTruthy();
    expect(
      screen.getByRole("progressbar", { name: "Moviendo objetos" }),
    ).toBeTruthy();
    expect(fake.sent).toHaveLength(4);
    expect(fake.sent[0]).toEqual({ type: "storeItem", guid: 1, quantity: 1 });
    expect(
      screen.getByTestId("storage-grid-bag").getAttribute("aria-busy"),
    ).toBe("true");
    for (const g of [1, 2, 3, 4]) act(() => fake.confirm(g));
    expect(screen.getByText("4/6")).toBeTruthy();
    expect(fake.sent).toHaveLength(6);
    for (const g of [5, 6]) act(() => fake.confirm(g));
    expect(screen.getByText("Terminado: 6 de 6 movidos")).toBeTruthy();
    expect(
      screen.getByTestId("storage-grid-bag").getAttribute("aria-busy"),
    ).toBeNull();
  });

  it("StorageWindow transfer all respects the active filter", () => {
    const fake = fakeSession(baseState());
    render(<Harness fake={fake} />);
    fireEvent.change(screen.getByLabelText("Buscar por nombre"), {
      target: { value: "pan" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Transferir todo →" }));
    // Solo los guids pares son pan.
    expect(fake.sent.map((i) => (i as { guid: number }).guid)).toEqual([
      2, 4, 6,
    ]);
  });

  it("StorageWindow stops batch on abort", () => {
    const fake = fakeSession(baseState());
    render(<Harness fake={fake} />);
    fireEvent.click(screen.getByRole("button", { name: "Transferir todo →" }));
    expect(fake.sent).toHaveLength(4);
    act(() => fake.confirm(1));
    // Al confirmarse uno, el hueco libre se rellena con el quinto.
    expect(fake.sent).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Detener" }));
    expect(screen.getByText("Detenido: 1 de 6 movidos")).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
    // No se envía nada más aunque se confirmen los que iban en vuelo.
    act(() => fake.confirm(2));
    expect(fake.sent).toHaveLength(5);
    expect(
      screen.getByTestId("storage-grid-bag").getAttribute("aria-busy"),
    ).toBeNull();
  });

  it("StorageWindow moves one with click and all with shift", () => {
    const fake = fakeSession(baseState());
    render(<Harness fake={fake} />);
    // Hierro (guid 3, cantidad 3) de la mochila.
    const bag = screen.getByTestId("storage-grid-bag");
    const iron = bag.querySelectorAll('button[aria-label="Hierro"]')[1];
    fireEvent.click(iron as HTMLElement);
    fireEvent.click(iron as HTMLElement, { shiftKey: true });
    expect(fake.sent).toEqual([
      { type: "storeItem", guid: 3, quantity: 1 },
      { type: "storeItem", guid: 3, quantity: 3 },
    ]);
  });

  it("quest category is labelled as quest items, not search", () => {
    render(<Harness fake={fakeSession(baseState())} />);
    expect(screen.queryByRole("option", { name: "Búsqueda" })).toBeNull();
    expect(screen.getByRole("option", { name: "Misión" })).toBeTruthy();
  });

  it("StorageWindow shows loading, empty and chest title", () => {
    const loading = baseState();
    (loading.exchange as { storage?: unknown }).storage = undefined;
    const a = render(<Harness fake={fakeSession(loading)} />);
    expect(screen.getByText("Abriendo el banco...")).toBeTruthy();
    a.unmount();
    const empty = baseState();
    (empty.exchange as ExchangeState).storage = {
      items: new Map(),
      kamas: 0,
    };
    render(<Harness fake={fakeSession(empty)} />);
    expect(screen.getByText("El banco está vacío")).toBeTruthy();
  });
});
