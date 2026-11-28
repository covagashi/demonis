import { selectQuickBar } from "@dc/game-core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { demoSpellInfo, demoState } from "../../src/hud/demoData";
import { FloatingHud } from "../../src/hud/FloatingHud";
import { demoFloatingHud } from "../../src/hud/FloatingHud/demo";
import { QuickBar, type QuickBarProps } from "../../src/hud/QuickBar";
import {
  SpellWheel,
  type SpellWheelEntry,
  spellWheelEntries,
} from "../../src/hud/SpellWheel";
import { setSetting } from "../../src/settings/useSettings";

afterEach(() => {
  cleanup();
  setSetting("display.keyLabels", false);
});

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

function bar(extra: Partial<QuickBarProps> = {}) {
  const state = demoState();
  const props: QuickBarProps = {
    sessionId: state.sessionId,
    tab: "spells",
    page: 1,
    slots: selectQuickBar(state, "spells", 1),
    onTabChange: vi.fn(),
    onPageChange: vi.fn(),
    onIntent: vi.fn(() => ({ ok: true as const })),
    spellInfo: demoSpellInfo(false),
    slotKeys: KEYS,
    ...extra,
  };
  return { props, ...render(<QuickBar {...props} />) };
}

describe("QuickBar de una fila (sprint 54, T3)", () => {
  it("QuickBar row: slots 1 to 20 are consecutive in one row", () => {
    const { container } = bar();
    const slots = Array.from(
      container.querySelectorAll<HTMLElement>("[data-position]"),
    );
    expect(slots.map((s) => Number(s.dataset.position))).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
    expect(new Set(slots.map((s) => s.parentElement)).size).toBe(1);
    expect(container.querySelector('[data-hud="spell-bar"]')).not.toBeNull();
  });

  it("QuickBar row: page 2 keeps the order 21 to 31 (the rest is not enabled)", () => {
    const state = demoState();
    const { container } = bar({
      page: 2,
      slots: selectQuickBar(state, "spells", 2),
    });
    const positions = Array.from(
      container.querySelectorAll<HTMLElement>("[data-position]"),
    ).map((s) => Number(s.dataset.position));
    expect(positions).toEqual(Array.from({ length: 11 }, (_, i) => i + 21));
  });

  it("QuickBar row: access keys only on the first 10 slots", () => {
    // Sprint 63 (T4): las teclas se pintan con el ajuste fijo (o con `Alt` mantenida).
    setSetting("display.keyLabels", true);
    const { container } = bar();
    const keys = Array.from(
      container.querySelectorAll<HTMLElement>('[data-part="hotkey"]'),
    );
    expect(keys.map((k) => k.textContent)).toEqual(KEYS);
    const slots = Array.from(
      container.querySelectorAll<HTMLElement>("[data-position]"),
    );
    expect(slots[9]?.querySelector('[data-part="hotkey"]')?.textContent).toBe(
      "0",
    );
    expect(slots[10]?.querySelector('[data-part="hotkey"]')).toBeNull();
  });

  it("QuickBar row: no keys without slotKeys", () => {
    const { container } = bar({ slotKeys: [] });
    expect(container.querySelector('[data-part="hotkey"]')).toBeNull();
  });

  it("QuickBar row: spells show their AP cost in a pill", () => {
    const { container } = bar();
    const cost = container.querySelector(
      '[data-kind="spell"] [data-part="cost"]',
    );
    expect(cost?.textContent).toBe("3");
  });

  it("QuickBar fight: the first slot is the weapon and it fires only on my turn", () => {
    const onActivate = vi.fn();
    const { container, rerender, props } = bar({
      mode: "fight",
      weapon: { active: false, myTurn: true, onActivate },
    });
    const first = container.querySelector<HTMLElement>(
      '[data-hud="spell-bar"] [data-island="left"] > *:first-child',
    );
    expect(first?.getAttribute("data-weapon")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Arma" }));
    expect(onActivate).toHaveBeenCalledOnce();
    rerender(
      <QuickBar
        {...props}
        mode="fight"
        weapon={{ active: false, myTurn: false, onActivate }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Arma" }));
    expect(onActivate).toHaveBeenCalledOnce();
  });

  it("QuickBar fight: no weapon slot without the prop, and the chosen spell is marked", () => {
    const state = demoState();
    const slots = selectQuickBar(state, "spells", 1);
    const first = slots.find((s) => s.content?.kind === "spell");
    const spellId =
      first?.content?.kind === "spell" ? first.content.spellId : 0;
    const { container } = bar({ mode: "fight", selectedSpellId: spellId });
    expect(screen.queryByRole("button", { name: "Arma" })).toBeNull();
    expect(
      container.querySelectorAll('[data-kind="spell"][data-selected]'),
    ).toHaveLength(1);
  });
});

const entry = (i: number): SpellWheelEntry => ({
  spellId: 100 + i,
  name: `Hechizo ${i}`,
  icon: null,
  ap: i + 1,
});

describe("SpellWheel (sprint 54, T3)", () => {
  it("SpellWheel: draws 8 slots with the first spell in the centre", () => {
    const entries = Array.from({ length: 10 }, (_, i) => entry(i));
    const { container } = render(
      <SpellWheel entries={entries} onActivate={vi.fn()} onClose={vi.fn()} />,
    );
    expect(container.querySelector('[data-hud="spell-wheel"]')).not.toBeNull();
    expect(screen.getAllByRole("menuitem")).toHaveLength(8);
    expect(container.querySelector('[data-part="center"]')?.textContent).toBe(
      "Hechizo 01 PA",
    );
  });

  it("SpellWheel: hovering highlights a slot and shows its name and cost", () => {
    const { container } = render(
      <SpellWheel
        entries={Array.from({ length: 8 }, (_, i) => entry(i))}
        onActivate={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.mouseEnter(screen.getByRole("menuitem", { name: "Hechizo 3" }));
    expect(
      screen
        .getByRole("menuitem", { name: "Hechizo 3" })
        .hasAttribute("data-selected"),
    ).toBe(true);
    expect(container.querySelectorAll("[data-selected]")).toHaveLength(1);
    expect(container.querySelector('[data-part="center"]')?.textContent).toBe(
      "Hechizo 34 PA",
    );
  });

  it("SpellWheel: click casts that spell", () => {
    const onActivate = vi.fn();
    render(
      <SpellWheel
        entries={[entry(0), entry(1)]}
        onActivate={onActivate}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Hechizo 1" }));
    expect(onActivate).toHaveBeenCalledWith(101);
  });

  it("SpellWheel: Escape and a press outside close it, a press inside does not", () => {
    const onClose = vi.fn();
    render(
      <SpellWheel
        entries={[entry(0)]}
        onActivate={vi.fn()}
        onClose={onClose}
      />,
    );
    fireEvent.pointerDown(screen.getByRole("menuitem"));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("spellWheelEntries: the first 8 spells of the page in bar order", () => {
    const state = demoState();
    const slots = selectQuickBar(state, "spells", 1);
    const ids = slots.flatMap((s) =>
      s.content?.kind === "spell" ? [s.content.spellId] : [],
    );
    const entries = spellWheelEntries({
      slots,
      spellInfo: demoSpellInfo(false),
    });
    expect(entries.map((e) => e.spellId)).toEqual(ids.slice(0, 8));
    expect(entries[0]?.ap).toBe(3);
  });
});

describe("FloatingHud: rueda de hechizos", () => {
  it("opens from the prop and a click uses the bar's spell action, then closes", () => {
    const props = demoFloatingHud(demoState());
    const onSpellActivate = vi.fn();
    const onClose = vi.fn();
    const { container } = render(
      <FloatingHud
        {...props}
        quickBar={{ ...props.quickBar, onSpellActivate }}
        spellWheel={{ open: true, onClose }}
      />,
    );
    expect(container.querySelector('[data-hud="spell-wheel"]')).not.toBeNull();
    const wheel = container.querySelector('[data-hud="spell-wheel"]');
    const item = wheel?.querySelector<HTMLElement>('[role="menuitem"]');
    expect(item).not.toBeNull();
    if (item !== null && item !== undefined) fireEvent.click(item);
    expect(onSpellActivate).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays out of the way when closed", () => {
    const props = demoFloatingHud(demoState());
    const { container } = render(
      <FloatingHud {...props} spellWheel={{ open: false, onClose: vi.fn() }} />,
    );
    expect(container.querySelector('[data-hud="spell-wheel"]')).toBeNull();
  });
});
