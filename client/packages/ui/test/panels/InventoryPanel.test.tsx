import {
  createFakeClock,
  createInitialState,
  type Intent,
  type IntentResult,
  type ItemInstance,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { ITEM_DRAG_TYPE } from "../../src/components/ItemSlot";
import { memoryStore, WindowManager } from "../../src/components/Window";
import { createSettingsStore, installSettingsStore } from "../../src/index";
import { InventoryPanel } from "../../src/panels";

const LANG: LangData = {
  items: {
    I: {
      u: {
        "1": { n: "Anillo del Alba", t: 3, l: 5, g: 1, w: 1 },
        "2": { n: "Pan de Amakna", t: 12, l: 1, g: 2, w: 1 },
        "3": { n: "Casco Lento", t: 10, l: 50, g: 3, w: 2 },
      },
      t: {
        "3": { n: "Anillo", t: 3 },
        "10": { n: "Sombrero", t: 10 },
        "12": { n: "Pan", t: 6 },
      },
      ss: { "3": [2, 4], "6": [], "10": [6] },
    },
  },
} as unknown as LangData;

function item(
  guid: number,
  templateId: number,
  tier: 0 | 1 | 2 | 3 = 0,
  position = -1,
  quantity = 1,
): ItemInstance {
  return {
    guid,
    templateId,
    quantity,
    position,
    effects: [],
    rarity: { raw: 100 + tier, tier },
    raw: "",
  };
}

function makeState(
  items: ItemInstance[],
  patch: Partial<SessionState> = {},
): SessionState {
  const base = createInitialState("s1");
  return {
    ...base,
    phase: "world",
    character: {
      id: 1,
      name: "Dcuno",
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
      pods: { used: 40, max: 1000 },
    },
    ...patch,
  };
}

function mount(
  state: SessionState,
  onIntent: (i: Intent) => IntentResult = () => ({ ok: true }),
): void {
  render(
    <WindowManager store={memoryStore()}>
      <ContextMenuProvider>
        <InventoryPanel
          state={state}
          lang={LANG}
          onIntent={onIntent}
          onClose={() => {}}
        />
      </ContextMenuProvider>
    </WindowManager>,
  );
}

function dragTransfer(guid: number) {
  const data = new Map([[ITEM_DRAG_TYPE, guid.toString(16)]]);
  return {
    types: [ITEM_DRAG_TYPE],
    getData: (k: string) => data.get(k) ?? "",
    setData: (k: string, v: string) => data.set(k, v),
    effectAllowed: "",
  };
}

describe("InventoryPanel", () => {
  it("InventoryPanel shows quickSetError in the error band and equips a set", () => {
    const base = makeState([]);
    const state: SessionState = {
      ...base,
      inventory: {
        ...base.inventory,
        quickSets: new Map([
          [0, { index: 0, icon: 1, name: "Tierra", items: null }],
        ]),
        quickSetError: "Este conjunto está vacío.",
      },
    };
    const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
    mount(state, onIntent);
    expect(screen.getByRole("alert").textContent).toBe(
      "Este conjunto está vacío.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Conjunto 1: Tierra" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "quickSetEquip", index: 0 });
  });

  it("quest tab is labelled as quest items, not search", () => {
    mount(makeState([item(10, 1, 0)]));
    expect(screen.queryByRole("tab", { name: "Búsqueda" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Misión" })).toBeTruthy();
  });

  it("InventoryPanel renders rarity frames and empty state", () => {
    mount(makeState([item(10, 1, 2), item(11, 2, 0, -1, 5)]));
    const ring = screen.getByRole("button", { name: "Anillo del Alba" });
    expect(ring.style.getPropertyValue("--slot-rarity")).toBe(
      "var(--c-rarity-epic)",
    );
    const bread = screen.getByRole("button", { name: "Pan de Amakna" });
    expect(bread.style.getPropertyValue("--slot-rarity")).toBe("");
    expect(bread.textContent).toContain("5");
    // Sin objetos de «Recursos»: estado vacío.
    fireEvent.click(screen.getByRole("tab", { name: "Recursos" }));
    expect(
      screen.getByText("No tienes objetos en esta categoría"),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pan de Amakna" })).toBeNull();
    // Pods y kamas.
    expect(screen.getByText(/40.*1\s?000/)).toBeTruthy();
    expect(screen.getByText(/1\s?500/)).toBeTruthy();
  });

  it("InventoryPanel calls equipItem on drop to valid slot", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(() => ({ ok: true }));
    mount(makeState([item(10, 1, 1)]), onIntent);
    const target = screen.getAllByRole("button", {
      name: "Anillo, vacío",
    })[0] as HTMLElement;
    const dataTransfer = dragTransfer(10);
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
    expect(onIntent).toHaveBeenCalledWith({
      type: "equipItem",
      guid: 10,
      position: 2,
    });
  });

  it("InventoryPanel shows the refusal reason of an intent", () => {
    mount(makeState([item(12, 3)]), () => ({ ok: false, reason: "level" }));
    fireEvent.doubleClick(screen.getByRole("button", { name: "Casco Lento" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "No tienes el nivel necesario",
    );
  });

  it("InventoryPanel disables drag in fight", () => {
    const base = makeState([item(10, 1, 1)]);
    const fight = { ...base, fight: {} } as unknown as SessionState;
    mount(base);
    expect(
      screen.getByRole("button", { name: "Anillo del Alba" }).draggable,
    ).toBe(true);
    expect(screen.queryByText("En combate")).toBeNull();
    cleanupAndMount(fight);
    expect(
      screen.getByRole("button", { name: "Anillo del Alba" }).draggable,
    ).toBe(false);
    expect(screen.getByText("En combate")).toBeTruthy();
  });

  it("confirmDropItem asks before OD", () => {
    const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    mount(makeState([item(11, 2, 0, -1, 1)]), onIntent);
    const bread = screen.getByRole("button", { name: "Pan de Amakna" });
    fireEvent.contextMenu(bread);
    fireEvent.click(screen.getByRole("menuitem", { name: "Tirar" }));
    // Con la confirmación (defecto) nada sale hasta confirmar.
    expect(onIntent).not.toHaveBeenCalled();
    expect(screen.getByText("Tirar Pan de Amakna")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tirar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "dropItem",
      guid: 11,
      quantity: 1,
    });
    installSettingsStore(undefined);
  });

  it("link entry sends Ol and flips to unlink with effect 987 (sprint 53, H38)", () => {
    const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
    mount(makeState([item(11, 2, 0, -1, 1)]), onIntent);
    fireEvent.contextMenu(
      screen.getByRole("button", { name: "Pan de Amakna" }),
    );
    expect(
      screen.queryByRole("menuitem", { name: "Desvincular del personaje" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Vincular a mi personaje" }),
    );
    expect(onIntent).toHaveBeenCalledWith({
      type: "obvi",
      action: "link",
      guid: 11,
    });
    document.body.innerHTML = "";
    const bound = { ...item(12, 2, 0, -1, 1), effects: [{ id: 987 }] };
    mount(makeState([bound as unknown as ItemInstance]), onIntent);
    fireEvent.contextMenu(
      screen.getByRole("button", { name: "Pan de Amakna" }),
    );
    expect(
      screen.getByRole("menuitem", { name: "Desvincular del personaje" }),
    ).toBeTruthy();
  });

  it("confirmDropItem off drops a single item without asking", () => {
    const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    store.set("general.confirmDropItem", false);
    mount(makeState([item(11, 2, 0, -1, 1)]), onIntent);
    fireEvent.contextMenu(
      screen.getByRole("button", { name: "Pan de Amakna" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Tirar" }));
    expect(screen.queryByText("Tirar Pan de Amakna")).toBeNull();
    expect(onIntent).toHaveBeenCalledWith({
      type: "dropItem",
      guid: 11,
      quantity: 1,
    });
    installSettingsStore(undefined);
  });
});

function cleanupAndMount(state: SessionState): void {
  document.body.innerHTML = "";
  mount(state);
}
