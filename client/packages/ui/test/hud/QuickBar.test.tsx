import {
  type QuickBarTab,
  type SessionState,
  selectQuickBar,
} from "@dc/game-core";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ITEM_DRAG_TYPE } from "../../src/components/ItemSlot";
import { demoSpellInfo, demoState } from "../../src/hud/demoData";
import {
  QUICK_BAR_PENDING_MS,
  QUICK_ITEM_DRAG_TYPE,
  QuickBar,
  type QuickBarProps,
  SPELL_DRAG_TYPE,
} from "../../src/hud/QuickBar";

function dataTransfer(entries: Record<string, string>) {
  return {
    types: Object.keys(entries),
    getData: (type: string) => entries[type] ?? "",
    dropEffect: "none",
  };
}

function renderBar(
  tab: QuickBarTab,
  state: SessionState = demoState(),
  extra: Partial<QuickBarProps> = {},
) {
  const onIntent = vi.fn(() => ({ ok: true as const }));
  const props: QuickBarProps = {
    tab,
    page: 1,
    slots: selectQuickBar(state, tab, 1),
    onTabChange: vi.fn(),
    onPageChange: vi.fn(),
    onIntent,
    spellInfo: demoSpellInfo(false),
    ...extra,
  };
  const view = render(<QuickBar {...props} />);
  const slot = (position: number) =>
    view.container.querySelector<HTMLElement>(
      `[data-position="${position}"]`,
    ) as HTMLElement;
  return { ...view, props, onIntent, slot };
}

describe("QuickBar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("QuickBar: drop spell on slot calls moveSpellShortcut", () => {
    const { slot, onIntent } = renderBar("spells");
    // Libro de hechizos (o hueco 3) a un hueco vacío de la segunda fila.
    fireEvent.drop(slot(15), {
      dataTransfer: dataTransfer({ [SPELL_DRAG_TYPE]: "150" }),
    });
    expect(onIntent).toHaveBeenCalledTimes(1);
    expect(onIntent).toHaveBeenCalledWith({
      type: "moveSpellShortcut",
      spellId: 150,
      position: 15,
    });
  });

  it("QuickBar: drop item from inventory converts payload", () => {
    const { slot, onIntent } = renderBar("items");
    // El inventario trae el guid en hex; la intención lo lleva en decimal.
    fireEvent.drop(slot(7), {
      dataTransfer: dataTransfer({ [ITEM_DRAG_TYPE]: "1a2b" }),
    });
    expect(onIntent).toHaveBeenCalledWith({
      type: "setItemShortcut",
      position: 7,
      guid: 0x1a2b,
    });
    // De un hueco a otro es un movimiento de la barra.
    fireEvent.drop(slot(9), {
      dataTransfer: dataTransfer({ [QUICK_ITEM_DRAG_TYPE]: "1" }),
    });
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "moveItemShortcut",
      from: 1,
      to: 9,
    });
  });

  it("QuickBar: pending slot reverts after 3s without ack", () => {
    const { slot } = renderBar("spells");
    fireEvent.drop(slot(15), {
      dataTransfer: dataTransfer({ [SPELL_DRAG_TYPE]: "150" }),
    });
    expect(slot(15).getAttribute("data-pending")).toBe("true");
    act(() => {
      vi.advanceTimersByTime(QUICK_BAR_PENDING_MS - 1);
    });
    expect(slot(15).getAttribute("data-pending")).toBe("true");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(slot(15).getAttribute("data-pending")).toBeNull();
  });

  it("QuickBar: pending slot clears when the server confirms", () => {
    const state = demoState();
    const { slot, rerender, props } = renderBar("spells", state);
    fireEvent.drop(slot(15), {
      dataTransfer: dataTransfer({ [SPELL_DRAG_TYPE]: "150" }),
    });
    expect(slot(15).getAttribute("data-pending")).toBe("true");
    // Llega `SM`/`SL`: el hueco 15 pasa a tener el hechizo.
    const confirmed = demoState();
    const shortcuts = new Map(confirmed.spells.shortcuts);
    shortcuts.set(15, 150);
    rerender(
      <QuickBar
        {...props}
        slots={selectQuickBar(
          { ...confirmed, spells: { ...confirmed.spells, shortcuts } },
          "spells",
          1,
        )}
      />,
    );
    expect(slot(15).getAttribute("data-pending")).toBeNull();
  });

  it("QuickBar: refused intent does not mark the slot pending", () => {
    const onIntent = vi.fn(() => ({
      ok: false as const,
      reason: "invalid" as const,
    }));
    const { slot } = renderBar("spells", demoState(), { onIntent });
    fireEvent.drop(slot(15), {
      dataTransfer: dataTransfer({ [SPELL_DRAG_TYPE]: "150" }),
    });
    expect(onIntent).toHaveBeenCalled();
    expect(slot(15).getAttribute("data-pending")).toBeNull();
  });

  it("QuickBar: spell click calls onSpellActivate", () => {
    const onSpellActivate = vi.fn();
    const { slot } = renderBar("spells", demoState(), { onSpellActivate });
    fireEvent.click(slot(4));
    expect(onSpellActivate).toHaveBeenCalledWith(145);
  });

  it("QuickBar: empty slots are dashed and page 2 hides missing positions", () => {
    const view = renderBar("spells", demoState({ emptyBar: true }));
    expect(view.container.querySelectorAll("[data-empty]")).toHaveLength(20);
    view.unmount();
    const page2 = render(
      <QuickBar
        tab="items"
        page={2}
        slots={selectQuickBar(demoState(), "items", 2)}
        onTabChange={vi.fn()}
        onPageChange={vi.fn()}
        onIntent={vi.fn()}
      />,
    );
    // Objetos: posiciones 21 a 30 existen y 31 a 40 no.
    expect(page2.container.querySelectorAll("[data-position]")).toHaveLength(
      10,
    );
  });
});
