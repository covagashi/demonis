import {
  createInitialState,
  type Intent,
  type IntentResult,
  type InventoryQuickSet,
  type QuickSetSlot,
  type SessionState,
  selectQuickBar,
  selectQuickSets,
} from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { QuickBar, type QuickBarProps } from "../../src/hud/QuickBar";
import { QuickSetDialog, QuickSetStrip } from "../../src/panels/quick-sets";

function slots(
  sets: readonly InventoryQuickSet[],
  pending: ReadonlyMap<number, { action: "equip"; at: number }> = new Map(),
): QuickSetSlot[] {
  const base = createInitialState("s1");
  const state: SessionState = {
    ...base,
    inventory: {
      ...base.inventory,
      quickSets: new Map(sets.map((s) => [s.index, s])),
      quickSetPending: pending,
    },
  };
  return selectQuickSets(state, 0);
}

const OTRO: InventoryQuickSet = {
  index: 1,
  icon: 3,
  name: "Otro",
  items: null,
};

function dataTransfer(entries: Record<string, string>) {
  const data = new Map(Object.entries(entries));
  return {
    get types() {
      return [...data.keys()];
    },
    getData: (type: string) => data.get(type) ?? "",
    setData: (type: string, value: string) => {
      data.set(type, value);
    },
    dropEffect: "none",
    effectAllowed: "all",
  };
}

describe("QuickSetStrip", () => {
  it("QuickSetStrip equips on click", () => {
    const onEquip = vi.fn();
    const onOpen = vi.fn();
    render(
      <QuickSetStrip slots={slots([OTRO])} onEquip={onEquip} onOpen={onOpen} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Conjunto 2: Otro" }));
    expect(onEquip).toHaveBeenCalledWith(1);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("QuickSetStrip opens the dialog from an empty slot and by right click", () => {
    const onEquip = vi.fn();
    const onOpen = vi.fn();
    render(
      <QuickSetStrip slots={slots([OTRO])} onEquip={onEquip} onOpen={onOpen} />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(10);
    fireEvent.click(
      screen.getByRole("button", { name: "Crear el conjunto 1" }),
    );
    expect(onOpen).toHaveBeenLastCalledWith(0);
    fireEvent.contextMenu(
      screen.getByRole("button", { name: "Conjunto 2: Otro" }),
    );
    expect(onOpen).toHaveBeenLastCalledWith(1);
    expect(onEquip).not.toHaveBeenCalled();
  });

  it("QuickSetStrip is disabled while blocked and pending", () => {
    const onEquip = vi.fn();
    const { rerender } = render(
      <QuickSetStrip
        slots={slots([OTRO])}
        blocked="fight"
        onEquip={onEquip}
        onOpen={vi.fn()}
      />,
    );
    const button = screen.getByRole("button", { name: "Conjunto 2: Otro" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(onEquip).not.toHaveBeenCalled();

    rerender(
      <QuickSetStrip
        slots={slots([OTRO], new Map([[1, { action: "equip", at: 0 }]]))}
        onEquip={onEquip}
        onOpen={vi.fn()}
      />,
    );
    const pending = screen.getByRole("button", { name: "Conjunto 2: Otro" });
    expect(pending.getAttribute("data-pending")).toBe("true");
    fireEvent.click(pending);
    expect(onEquip).not.toHaveBeenCalled();
  });

  it("QuickSetStrip drag to quick bar calls setQuickSetShortcut", () => {
    const onIntent = vi.fn((_intent: Intent): IntentResult | undefined => ({
      ok: true,
    }));
    const state = createInitialState("s1");
    const props: QuickBarProps = {
      sessionId: "s1",
      tab: "items",
      page: 1,
      slots: selectQuickBar(state, "items", 1),
      onTabChange: vi.fn(),
      onPageChange: vi.fn(),
      onIntent,
    };
    const { container } = render(
      <>
        <QuickSetStrip
          slots={slots([OTRO])}
          onEquip={vi.fn()}
          onOpen={vi.fn()}
        />
        <QuickBar {...props} />
      </>,
    );
    const transfer = dataTransfer({});
    fireEvent.dragStart(
      screen.getByRole("button", { name: "Conjunto 2: Otro" }),
      { dataTransfer: transfer },
    );
    expect(transfer.getData("application/x-dc-quickset")).toBe("1");
    const target = container.querySelector<HTMLElement>('[data-position="5"]');
    fireEvent.dragOver(target as HTMLElement, { dataTransfer: transfer });
    fireEvent.drop(target as HTMLElement, { dataTransfer: transfer });
    expect(onIntent).toHaveBeenCalledWith({
      type: "setQuickSetShortcut",
      position: 5,
      index: 1,
    });
  });
});

function renderDialog(
  set: InventoryQuickSet | null,
  index = set?.index ?? 0,
  onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true })),
) {
  const onClose = vi.fn();
  render(
    <QuickSetDialog
      open
      index={index}
      set={set}
      onIntent={onIntent}
      onClose={onClose}
    />,
  );
  return { onIntent, onClose };
}

describe("QuickSetDialog", () => {
  it("QuickSetDialog validates name length", () => {
    const { onIntent, onClose } = renderDialog(null, 4);
    const field = screen.getByLabelText("Nombre");
    const accept = screen.getByRole("button", { name: "Aceptar" });
    expect(accept.getAttribute("aria-disabled")).toBe("true");

    fireEvent.change(field, { target: { value: "ab" } });
    expect(accept.getAttribute("aria-disabled")).toBe("true");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(
      screen.getByText("El nombre debe tener de 3 a 20 caracteres"),
    ).toBeTruthy();

    fireEvent.change(field, { target: { value: "x".repeat(21) } });
    expect(accept.getAttribute("aria-disabled")).toBe("true");

    fireEvent.change(field, { target: { value: "a<b" } });
    expect(accept.getAttribute("aria-disabled")).toBe("true");

    fireEvent.change(field, { target: { value: " Tierra " } });
    expect(accept.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Icono 12" }));
    fireEvent.click(accept);
    expect(onIntent).toHaveBeenCalledWith({
      type: "quickSetCreate",
      index: 4,
      icon: 12,
      name: "Tierra",
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("QuickSetDialog renames, saves, equips and deletes with confirmation", () => {
    const { onIntent } = renderDialog(OTRO);
    expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe(
      "Otro",
    );
    expect(screen.getAllByRole("radio")).toHaveLength(30);
    expect(
      screen
        .getByRole("radio", { name: "Icono 3" })
        .getAttribute("aria-checked"),
    ).toBe("true");

    fireEvent.click(
      screen.getByRole("button", { name: "Guardar equipo actual" }),
    );
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "quickSetSave",
      index: 1,
    });
    fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "quickSetEquip",
      index: 1,
    });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Agua" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "quickSetRename",
      index: 1,
      icon: 3,
      name: "Agua",
    });

    onIntent.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(onIntent).not.toHaveBeenCalled();
    expect(screen.getByText(/¿Borrar este conjunto\?/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sí, borrar" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "quickSetDelete", index: 1 });
  });

  it("QuickSetDialog shows a local rejection and stays open", () => {
    const onIntent = vi.fn(
      (_: Intent): IntentResult => ({ ok: false, reason: "occupied" }),
    );
    const { onClose } = renderDialog(null, 2, onIntent);
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Fuego" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(screen.getByText("Ese hueco ya tiene un conjunto")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
