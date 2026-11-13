import {
  type QuickBarTab,
  type SessionState,
  selectQuickBar,
} from "@dc/game-core";
import { act, createEvent, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ITEM_DRAG_TYPE, setPick } from "../../src/components/ItemSlot";
import { publishDevice } from "../../src/device";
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
    sessionId: state.sessionId,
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

  it("QuickBar: spell with an atlas icon draws the crop, not initials", () => {
    const state = demoState();
    const { container } = renderBar("spells", state, {
      spellInfo: (spellId) => ({
        name: `Hechizo ${spellId}`,
        icon: {
          image: "atlas.webp",
          atlasWidth: 640,
          x: 64,
          y: 128,
          size: 64,
          colors: [0x6d3a1a, 0x7f4700],
        },
      }),
    });
    const crops = container.querySelectorAll("[data-atlas-icon]");
    expect(crops.length).toBeGreaterThan(0);
    const style = (crops[0] as HTMLElement).style;
    expect(style.backgroundImage).toContain("atlas.webp");
    // Fondo del lang (`i.bc`), como el panel de Hechizos: el dibujo del atlas es blanco.
    expect(style.backgroundImage).toContain("radial-gradient");
    expect(container.querySelector('[class*="initials"]')).toBeNull();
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
        sessionId="s1"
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

  it("QuickBar: dropping a spell on its own slot does nothing", () => {
    const { slot, onIntent } = renderBar("spells");
    fireEvent.drop(slot(4), {
      dataTransfer: dataTransfer({ [SPELL_DRAG_TYPE]: "145" }),
    });
    expect(onIntent).not.toHaveBeenCalled();
    expect(slot(4).getAttribute("data-pending")).toBeNull();
  });

  describe("dragEnd", () => {
    const rect = {
      left: 100,
      right: 400,
      top: 100,
      bottom: 200,
      width: 300,
      height: 100,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    } as DOMRect;

    function bar(tab: QuickBarTab) {
      const view = renderBar(tab);
      const group = view.container.querySelector(
        '[role="group"]',
      ) as HTMLElement;
      group.getBoundingClientRect = () => rect;
      return view;
    }
    // jsdom no tiene `DragEvent`: el evento genérico ignora `clientX`, así que se fijan a mano.
    const end = (
      el: HTMLElement,
      clientX: number,
      clientY: number,
      dropEffect = "none",
    ) => {
      const event = createEvent.dragEnd(el, {
        dataTransfer: { dropEffect },
      });
      Object.defineProperty(event, "clientX", { value: clientX });
      Object.defineProperty(event, "clientY", { value: clientY });
      fireEvent(el, event);
    };

    it("QuickBar: spell dropped outside the bar calls removeSpellShortcut", () => {
      const { slot, onIntent } = bar("spells");
      end(slot(4), 600, 50);
      expect(onIntent).toHaveBeenCalledWith({
        type: "removeSpellShortcut",
        position: 4,
      });
      expect(slot(4).getAttribute("data-pending")).toBe("true");
    });

    it("QuickBar: item dropped outside the bar calls removeItemShortcut", () => {
      const { slot, onIntent } = bar("items");
      end(slot(1), 600, 50);
      expect(onIntent).toHaveBeenCalledWith({
        type: "removeItemShortcut",
        position: 1,
      });
    });

    it("QuickBar: dropped inside the bar removes nothing", () => {
      const spells = bar("spells");
      end(spells.slot(4), 150, 150);
      expect(spells.onIntent).not.toHaveBeenCalled();
      spells.unmount();
      const items = bar("items");
      end(items.slot(1), 150, 150);
      expect(items.onIntent).not.toHaveBeenCalled();
    });

    it("QuickBar: a drop accepted by a target (move) removes nothing", () => {
      const { slot, onIntent } = bar("spells");
      end(slot(4), 600, 50, "move");
      expect(onIntent).not.toHaveBeenCalled();
    });

    it("QuickBar: Esc cancel at (0, 0) removes nothing", () => {
      const { slot, onIntent } = bar("spells");
      end(slot(4), 0, 0);
      expect(onIntent).not.toHaveBeenCalled();
    });
  });

  it("QuickBar quick set slot equips", () => {
    const base = demoState();
    const state: SessionState = {
      ...base,
      inventory: {
        ...base.inventory,
        quickSets: new Map([
          [0, { index: 0, icon: 7, name: "Tierra", items: null }],
        ]),
      },
    };
    const { slot, onIntent, getByLabelText } = renderBar("items", state, {
      quickSetIcon: (icon) => `/icons/${icon}.svg`,
    });
    expect(getByLabelText("Conjunto 1: Tierra")).toBe(slot(2));
    expect(slot(2).querySelector("img")?.getAttribute("src")).toBe(
      "/icons/7.svg",
    );
    fireEvent.click(slot(2));
    expect(onIntent).toHaveBeenCalledWith({ type: "quickSetEquip", index: 0 });
  });

  it("QuickBar quick set slot is disabled while blocked", () => {
    const { slot, onIntent } = renderBar("items", demoState(), {
      quickSetBlock: "exchange",
    });
    expect(slot(2).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(slot(2));
    expect(onIntent).not.toHaveBeenCalled();
  });

  it("QuickBar: spells page 2 enables positions 21 to 31 only", () => {
    const view = render(
      <QuickBar
        sessionId="s1"
        tab="spells"
        page={2}
        slots={selectQuickBar(demoState(), "spells", 2)}
        onTabChange={vi.fn()}
        onPageChange={vi.fn()}
        onIntent={vi.fn()}
      />,
    );
    const positions = Array.from(
      view.container.querySelectorAll<HTMLElement>("[data-position]"),
    ).map((el) => Number(el.getAttribute("data-position")));
    expect(positions).toEqual(Array.from({ length: 11 }, (_, i) => 21 + i));
  });
});

describe("QuickBar en táctil con un hechizo elegido (sprint 55, C2)", () => {
  afterEach(() => {
    act(() => {
      setPick(null);
      publishDevice({ mode: "desktop", portrait: false });
    });
  });

  it("pasa a la pestaña de hechizos y lo suelta en la casilla tocada", () => {
    publishDevice({ mode: "phone", portrait: false });
    act(() => setPick({ type: SPELL_DRAG_TYPE, data: "150", peek: true }));
    const first = renderBar("items");
    expect(first.props.onTabChange).toHaveBeenCalledWith("spells");
    first.unmount();
    const { slot, onIntent } = renderBar("spells");
    expect(slot(15).dataset.target).toBe("true");
    fireEvent.click(slot(15));
    expect(onIntent).toHaveBeenCalledWith({
      type: "moveSpellShortcut",
      spellId: 150,
      position: 15,
    });
  });
});
