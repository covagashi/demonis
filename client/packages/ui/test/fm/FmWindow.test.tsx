import type { FmView, FmViewObject, FmViewRow, Intent } from "@dc/game-core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { FmWindow, formatModif } from "../../src/panels/fm";
import { pressShortcut } from "../shortcuts/press";

const COMMON: FmViewObject["rarity"] = {
  raw: 100,
  tier: 0,
  label: "Común",
  percent: 100,
  color: "#FFFFFF",
  reference: "7b#b#f#0#1d5+10,7d#b#f#0#1d5+10",
};

const CHANCE: FmViewRow = {
  effectId: 123,
  kind: "ref",
  min: 11,
  max: 15,
  value: 12,
  modif: null,
  runes: [
    { template: 1525, inventory: 1, bank: 2, available: true },
    { template: 1550, inventory: 2, bank: 0, available: true },
    { template: 1551, inventory: 0, bank: 0, available: false },
  ],
  text: "+12 a la suerte",
  selected: false,
};

const VITALITY: FmViewRow = {
  effectId: 125,
  kind: "ref",
  min: 11,
  max: 15,
  value: 17,
  modif: 2,
  runes: [null, null, null],
  text: "+17 a la vitalidad",
  selected: false,
};

function view(over: Partial<FmView> = {}): FmView {
  return {
    jobName: "Forjamago de cinturones",
    jobLevel: 10,
    phase: "ready",
    notice: null,
    object: {
      guid: 569096,
      templateId: 8124,
      name: "Cinturón del Boufcoul",
      iconRef: 8124,
      level: 15,
      puit: 0,
      rarity: COMMON,
    },
    rows: [CHANCE, VITALITY],
    selectedEffectId: null,
    runeLabel: null,
    signature: { guid: 569100, selected: false, available: true },
    runesGrid: [
      {
        template: 1525,
        name: "Runa Cha",
        iconRef: 1525,
        effectId: 123,
        inventory: 1,
        bank: 2,
        total: 3,
        selected: false,
      },
      {
        template: 1550,
        name: "Runa Pa Cha",
        iconRef: 1550,
        effectId: 123,
        inventory: 2,
        bank: 0,
        total: 2,
        selected: false,
      },
    ],
    equipmentGrid: [
      {
        guid: 569096,
        templateId: 8124,
        name: "Cinturón del Boufcoul",
        iconRef: 8124,
        rarity: COMMON,
        selected: true,
      },
    ],
    history: [],
    canAttempt: false,
    canSeries: false,
    seriesActive: false,
    seriesDone: 0,
    seriesStopReason: null,
    canNative: true,
    canModern: false,
    kamas: 84436,
    pods: { used: 340, max: 10126 },
    ...over,
  };
}

function mount(v: FmView) {
  const onIntent = vi.fn((_: Intent) => ({ ok: true }) as const);
  const onClose = vi.fn();
  render(
    <WindowManager store={memoryStore()}>
      <FmWindow view={v} onIntent={onIntent} onClose={onClose} />
    </WindowManager>,
  );
  const intents = (): Intent[] =>
    (onIntent.mock.calls as unknown as [Intent][]).map(([i]) => i);
  return { onIntent, onClose, intents };
}

const ready = (over: Partial<FmView> = {}): FmView =>
  view({
    runeLabel: "Runa Pa Cha",
    selectedEffectId: 123,
    rows: [{ ...CHANCE, selected: true }, VITALITY],
    runesGrid: view().runesGrid.map((r) => ({
      ...r,
      selected: r.template === 1550,
    })),
    canAttempt: true,
    canSeries: true,
    ...over,
  });

describe("FmWindow", () => {
  it("FmWindow selects rune from tier cell", () => {
    const { intents } = mount(view());
    const rows = screen.getAllByTestId("fm-row");
    const chance = rows[0] as HTMLElement;
    fireEvent.click(
      within(chance).getByRole("button", {
        name: "Runa Pa Cha, 2 disponibles",
      }),
    );
    // La celda elige su runa exacta y no selecciona además la fila por burbujeo.
    expect(intents()).toEqual([{ type: "fmSelectRune", template: 1550 }]);
    // La celda sin existencias sale con «-» y deshabilitada.
    const out = within(chance).getAllByRole("button")[2] as HTMLElement;
    expect(out.getAttribute("aria-disabled")).toBe("true");
    expect(out.textContent).toBe("-");
  });

  it("FmWindow special components button sends fmToNative per canNative", () => {
    const first = mount(ready({ canNative: true }));
    fireEvent.click(
      screen.getByRole("button", { name: "Componentes especiales" }),
    );
    expect(first.intents()).toEqual([{ type: "fmToNative" }]);
    cleanup();
    const locked = mount(ready({ canNative: false }));
    const button = screen.getByRole("button", {
      name: "Componentes especiales",
    });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(locked.intents()).toEqual([]);
  });

  it("FmWindow row click does not attempt", () => {
    const { intents } = mount(ready());
    fireEvent.click(screen.getByText("+17 a la vitalidad"));
    expect(intents()).toEqual([{ type: "fmSelectEffect", effectId: 125 }]);
    expect(intents().some((i) => i.type === "fmAttempt")).toBe(false);
    // Modif en positivo y fila elegida resaltada.
    expect(screen.getByText("+2")).toBeTruthy();
    expect(
      screen.getAllByTestId("fm-row")[0]?.hasAttribute("data-selected"),
    ).toBe(true);
  });

  it("FmWindow series button turns into stop", () => {
    const first = mount(ready());
    fireEvent.click(screen.getByRole("button", { name: "Fusionar todo" }));
    expect(first.intents()).toEqual([{ type: "fmSeriesStart" }]);
    cleanup();

    const { intents } = mount(
      ready({
        phase: "attempting",
        canAttempt: false,
        canSeries: false,
        seriesActive: true,
        seriesDone: 2,
      }),
    );
    expect(screen.queryByRole("button", { name: "Fusionar todo" })).toBeNull();
    const stop = screen.getByRole("button", { name: "Detener (2)" });
    expect(stop.getAttribute("data-variant")).toBe("danger");
    // «Fusionar una vez» queda bloqueado con el indicador de espera.
    const once = screen.getByRole("button", { name: /Fusionar una vez/u });
    expect(once.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(stop);
    expect(intents()).toEqual([{ type: "fmSeriesStop" }]);
  });

  it("FmWindow uncertain leaves only close", () => {
    const notice =
      "Resultado no confirmado. No relanzar ; reconecta tras la reconciliación.";
    const { intents, onClose } = mount(
      ready({
        phase: "uncertain",
        notice,
        canAttempt: false,
        canSeries: false,
        canNative: false,
        history: [
          {
            id: 0,
            outcome: null,
            runeTemplate: null,
            title: "Rechazado",
            lines: [notice],
            tone: "refused",
          },
        ],
      }),
    );
    const veil = screen.getByRole("alertdialog", {
      name: "Resultado sin confirmar",
    });
    expect(within(veil).getByText(notice)).toBeTruthy();
    const active = screen
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-disabled") !== "true")
      .map((b) => b.getAttribute("aria-label") ?? b.textContent);
    // Solo «Cerrar» del velo y la «x» de la ventana.
    expect(active.sort()).toEqual(["Cerrar", "Cerrar"]);
    for (const b of screen.getAllByRole("button")) fireEvent.click(b);
    fireEvent.click(screen.getByText("+17 a la vitalidad"));
    expect(intents()).toEqual([]);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("FmWindow signature disabled under level 100", () => {
    const { intents } = mount(
      ready({
        signature: {
          guid: 569100,
          selected: false,
          available: false,
          reason: "level",
        },
      }),
    );
    const slot = screen.getByRole("button", { name: "Firma" });
    expect(slot.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(slot);
    expect(intents()).toEqual([]);
    cleanup();

    const ok = mount(ready());
    fireEvent.click(screen.getByRole("button", { name: "Firma" }));
    expect(ok.intents()).toEqual([{ type: "fmSelectSignature", guid: 569100 }]);
  });

  it("FmWindow history newest first", () => {
    mount(
      ready({
        history: [
          {
            id: 0,
            outcome: "SC",
            runeTemplate: 1525,
            title: "SC · Runa Cha",
            lines: ["+1 Suerte (11 → 12)", "Pozo: 0 → 0 · Inventario"],
            tone: "sc",
          },
          {
            id: 1,
            outcome: "SN",
            runeTemplate: 1550,
            title: "SN · Runa Pa Cha",
            lines: [
              "+5 Suerte (12 → 17)",
              "-1 Vitalidad (13 → 12)",
              "Pozo: 0 → 0 · Inventario",
            ],
            tone: "sn",
          },
          {
            id: 2,
            outcome: "EC",
            runeTemplate: 1550,
            title: "EC · Runa Pa Cha",
            lines: ["-2 Suerte (17 → 15)", "Pozo: 0 → 0 · Inventario"],
            tone: "ec",
          },
        ],
      }),
    );
    const entries = screen.getAllByTestId("fm-history-entry");
    expect(entries.map((e) => e.querySelector("b")?.textContent)).toEqual([
      "EC · Runa Pa Cha",
      "SN · Runa Pa Cha",
      "SC · Runa Cha",
    ]);
    expect(entries.map((e) => e.getAttribute("data-tone"))).toEqual([
      "ec",
      "sn",
      "sc",
    ]);
    const lines = (entries[1] as HTMLElement).querySelectorAll("p");
    expect([...lines].map((p) => p.getAttribute("data-tone"))).toEqual([
      "gain",
      "loss",
      "muted",
    ]);
  });

  it("FmWindow mergeRune key merges once and escape closes", () => {
    const { intents, onClose } = mount(ready());
    const root = document.querySelector("[data-fm-root]") as HTMLElement;
    expect(document.activeElement).toBe(root);
    expect(root.dataset.shortcutContext).toBe("fm");
    // `Enter` (defecto de `mergeRune`) con el foco en el taller fusiona una vez, como en el sprint 26.
    act(() => void pressShortcut("mergeRune", { key: "Enter" }, root));
    expect(intents()).toEqual([{ type: "fmAttempt" }]);
    fireEvent.keyDown(root, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("FmWindow mergeRune leaves Enter to its controls and to the rest of the app", () => {
    const { intents } = mount(ready());
    const button = screen.getByRole("button", { name: "Fusionar una vez" });
    expect(pressShortcut("mergeRune", { key: "Enter" }, button)).toBe(false);
    expect(pressShortcut("mergeRune", { key: "Enter" }, document.body)).toBe(
      false,
    );
    expect(pressShortcut("mergeRune", { key: "Enter" })).toBe(false);
    expect(intents()).toEqual([]);
  });

  it("FmWindow shows the states without object, rune or equipment", () => {
    mount(
      view({
        object: null,
        rows: [],
        equipmentGrid: [],
      }),
    );
    expect(
      screen.getAllByText("No tienes equipamientos para este taller").length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("Elige una runa")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Fusionar una vez" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    expect(
      screen.getByText("Runas leídas del inventario y del banco"),
    ).toBeTruthy();
    expect(screen.getByTestId("fm-kamas").textContent).toBe("84\u202f436 K");
  });

  it("FmWindow footer explains why the series stopped", () => {
    mount(ready({ seriesStopReason: "exhausted" }));
    expect(screen.getByTestId("fm-footer").textContent).toBe(
      "Serie detenida · Runa agotada",
    );
    cleanup();
    mount(
      ready({ seriesStopReason: "refused", notice: "Nivel insuficiente." }),
    );
    expect(screen.getByTestId("fm-footer").textContent).toBe(
      "Serie detenida · Rechazado: Nivel insuficiente.",
    );
  });

  it("formatModif signs and dashes", () => {
    expect([formatModif(3), formatModif(-2), formatModif(null)]).toEqual([
      "+3",
      "-2",
      "-",
    ]);
  });
});
