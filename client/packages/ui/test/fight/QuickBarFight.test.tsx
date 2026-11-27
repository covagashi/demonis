import { selectQuickBar } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { demoSpellInfo, demoState } from "../../src/hud/demoData";
import {
  QuickBar,
  type QuickBarAvailability,
  type QuickBarProps,
} from "../../src/hud/QuickBar";

function renderFightBar(extra: Partial<QuickBarProps> = {}) {
  const state = demoState();
  const slots = selectQuickBar(state, "spells", 1);
  const spells = slots
    .map((s) => (s.content?.kind === "spell" ? s.content.spellId : null))
    .filter((id): id is number => id !== null);
  const onSpellActivate = vi.fn();
  const onSpellSelfCast = vi.fn();
  const onTabChange = vi.fn();
  const props: QuickBarProps = {
    sessionId: state.sessionId,
    tab: "items",
    page: 1,
    slots,
    onTabChange,
    onPageChange: vi.fn(),
    onIntent: vi.fn(() => ({ ok: true as const })),
    spellInfo: demoSpellInfo(false),
    mode: "fight",
    onSpellActivate,
    onSpellSelfCast,
    ...extra,
  };
  const view = render(<QuickBar {...props} />);
  const slotOf = (spellId: number) => {
    const position = slots.find(
      (s) => s.content?.kind === "spell" && s.content.spellId === spellId,
    )?.position;
    return view.container.querySelector<HTMLElement>(
      `[data-position="${position}"]`,
    ) as HTMLElement;
  };
  return {
    ...view,
    spells,
    slotOf,
    onSpellActivate,
    onSpellSelfCast,
    onTabChange,
  };
}

describe("QuickBar fight", () => {
  it("QuickBar fight: availability styles and cooldown number", () => {
    const table = new Map<number, QuickBarAvailability>();
    const probe = renderFightBar();
    const [a, b, c, d] = probe.spells;
    probe.unmount();
    expect(d).toBeDefined();
    table.set(a as number, { availability: "ap", cooldownTurns: 0 });
    table.set(b as number, { availability: "cooldown", cooldownTurns: 3 });
    table.set(c as number, { availability: "notMyTurn", cooldownTurns: 0 });
    const { slotOf, onTabChange, container } = renderFightBar({
      availability: (id) => table.get(id),
      controlledName: "Arakne",
    });
    expect(slotOf(a as number).dataset.availability).toBe("ap");
    expect(slotOf(a as number).getAttribute("aria-description")).toBe(
      "No tienes PA suficientes",
    );
    const cooldown = slotOf(b as number);
    expect(cooldown.dataset.availability).toBe("cooldown");
    expect(cooldown.querySelector('[data-part="cooldown"]')?.textContent).toBe(
      "3",
    );
    expect(slotOf(c as number).dataset.availability).toBe("notMyTurn");
    // Sin entrada = `ok`.
    expect(slotOf(d as number).dataset.availability).toBe("ok");
    expect(
      slotOf(d as number).querySelector('[data-part="cooldown"]'),
    ).toBeNull();
    // Pestaña «Hechizos» fija aunque la vista pida «Objetos».
    expect(
      screen
        .getByRole("button", { name: "Hechizos" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Objetos" }));
    expect(onTabChange).not.toHaveBeenCalled();
    // Cabecera de la entidad controlada.
    expect(
      container.querySelector('[data-part="controlled"]')?.textContent,
    ).toBe("Juegas: Arakne");
  });

  it("QuickBar fight: splits into two islands with a central gap (sprint 65, T5)", () => {
    const { container } = renderFightBar();
    expect(container.querySelector('[data-island="left"]')).not.toBeNull();
    expect(container.querySelector('[data-island="right"]')).not.toBeNull();
    expect(container.querySelector('[data-part="island-gap"]')).not.toBeNull();
  });

  it("QuickBar fight: self cast key casts on own cell", () => {
    const { spells, slotOf, onSpellActivate, onSpellSelfCast } = renderFightBar(
      { selfCastKey: "Alt" },
    );
    const spell = spells[0] as number;
    fireEvent.click(slotOf(spell), { altKey: true });
    expect(onSpellSelfCast).toHaveBeenCalledWith(spell);
    expect(onSpellActivate).not.toHaveBeenCalled();
    fireEvent.click(slotOf(spell));
    expect(onSpellActivate).toHaveBeenCalledWith(spell);
    expect(onSpellSelfCast).toHaveBeenCalledTimes(1);
  });
});
