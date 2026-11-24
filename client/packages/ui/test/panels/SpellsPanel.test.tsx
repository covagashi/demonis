import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { getPick, setPick } from "../../src/components/ItemSlot";
import { memoryStore, WindowManager } from "../../src/components/Window";
import { publishDevice } from "../../src/device";
import { SPELL_DRAG_TYPE } from "../../src/hud/QuickBar";
import { SpellsPanel } from "../../src/panels";
import { detailOf, makeBook, spellRow } from "./fixtures";

function mount(book: ReturnType<typeof makeBook> | null) {
  const handlers = {
    onUpgrade: vi.fn(),
    onDowngrade: vi.fn(),
    onToBar: vi.fn(),
  };
  render(
    <WindowManager store={memoryStore()}>
      <SpellsPanel
        book={book}
        className="Yopuka"
        detailOf={detailOf}
        onClose={() => {}}
        {...handlers}
      />
    </WindowManager>,
  );
  return handlers;
}

describe("SpellsPanel", () => {
  it("SpellsPanel disables plus when not upgradable", () => {
    // Nivel 5 con 4 puntos: la subida cuesta 5.
    const h = mount(
      makeBook(
        [
          spellRow({
            id: 1,
            name: "Presión",
            level: 5,
            upgrade: { ok: false, reason: "points" },
          }),
        ],
        { spellPoints: 4 },
      ),
    );
    const plus = screen.getByRole("button", { name: "Subir a nivel 6" });
    expect(plus.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Necesitas 5 puntos")).toBeTruthy();
    fireEvent.click(plus);
    expect(h.onUpgrade).not.toHaveBeenCalled();
  });

  it("SpellsPanel: upgrade, to bar and downgrade call the intents", () => {
    const h = mount(
      makeBook([
        spellRow({
          id: 7,
          name: "Salto",
          level: 3,
          upgrade: { ok: true, cost: 3, nextLevel: 4 },
          downgradeRefund: 2,
        }),
      ]),
    );
    fireEvent.click(screen.getByRole("button", { name: "Subir a nivel 4" }));
    expect(h.onUpgrade).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByRole("button", { name: "A la barra" }));
    expect(h.onToBar).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByRole("button", { name: "Bajar a nivel 2" }));
    expect(h.onDowngrade).toHaveBeenCalledWith(7);
  });

  it("SpellsPanel (sprint 63, T6): shows the points and the cost next to the upgrade button", () => {
    mount(
      makeBook(
        [
          spellRow({
            id: 7,
            name: "Salto",
            level: 3,
            upgrade: { ok: true, cost: 3, nextLevel: 4 },
          }),
        ],
        { spellPoints: 9 },
      ),
    );
    expect(screen.getByTestId("upgrade-info").textContent).toBe(
      "Puntos de hechizo: 9 · Subir a nivel 4 cuesta 3",
    );
  });

  it("SpellsPanel (sprint 63, T6): a blocked upgrade keeps the cost and says why", () => {
    mount(
      makeBook(
        [
          spellRow({
            id: 7,
            name: "Salto",
            level: 5,
            upgrade: { ok: false, reason: "points" },
          }),
        ],
        { spellPoints: 4 },
      ),
    );
    expect(screen.getByTestId("upgrade-info").textContent).toBe(
      "Puntos de hechizo: 4 · Subir a nivel 6 cuesta 5",
    );
    expect(screen.getByText("Necesitas 5 puntos")).toBeTruthy();
  });

  it("SpellsPanel (sprint 63, T6): an automatic spell explains it instead of hiding the upgrade", () => {
    mount(
      makeBook([
        spellRow({
          id: 1,
          name: "Zobal",
          level: 2,
          upgrade: { ok: false, reason: "automatic" },
        }),
      ]),
    );
    expect(screen.queryByTestId("upgrade-info")).toBeNull();
    expect(screen.getByTestId("upgrade-auto").textContent).toBe(
      "Los hechizos de tu clase suben solos con tu nivel: no gastan puntos.",
    );
  });

  it("SpellsPanel: hides upgrade for automatic spells and locks unlearned ones", () => {
    mount(
      makeBook([
        spellRow({
          id: 1,
          name: "Zobal",
          level: 2,
          upgrade: { ok: false, reason: "automatic" },
        }),
        spellRow({
          id: 2,
          name: "Ira",
          level: 0,
          learnLevel: 100,
          upgrade: { ok: false, reason: "unlearned" },
        }),
      ]),
    );
    expect(screen.queryByRole("button", { name: /Subir a nivel/ })).toBeNull();
    expect(
      screen.getAllByText("Sube solo con tu nivel").length,
    ).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("option", { name: /Ira/ }));
    expect(
      screen.getAllByText("Se aprende a nivel 100").length,
    ).toBeGreaterThan(0);
    expect(
      screen
        .getByRole("button", { name: "A la barra" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("SpellsPanel: shows the loading state without book", () => {
    mount(null);
    expect(screen.getByText("Cargando el grimorio…")).toBeTruthy();
  });
});

describe("SpellsPanel en táctil (sprint 55, C2)", () => {
  afterEach(() => {
    act(() => {
      setPick(null);
      publishDevice({ mode: "desktop", portrait: false });
    });
  });

  it("«Elegir casilla» elige el hechizo para soltarlo en la barra", () => {
    publishDevice({ mode: "phone", portrait: false });
    mount(makeBook([spellRow({ id: 7, name: "Salto", level: 3 })]));
    fireEvent.click(screen.getByRole("button", { name: "Elegir casilla" }));
    expect(getPick()).toEqual({ type: SPELL_DRAG_TYPE, data: "7", peek: true });
  });

  it("en el PC no sale «Elegir casilla»", () => {
    mount(makeBook([spellRow({ id: 7, name: "Salto", level: 3 })]));
    expect(screen.queryByRole("button", { name: "Elegir casilla" })).toBeNull();
  });
});
