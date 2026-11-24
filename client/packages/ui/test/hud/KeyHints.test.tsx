/**
 * Sprint 63 (T4): las teclas de atajo del HUD no se ven siempre. Salen en el aviso del botón, con
 * `Alt` mantenida o con el ajuste `display.keyLabels`, y nunca en táctil.
 */
import { selectQuickBar } from "@dc/game-core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { publishDevice } from "../../src/device";
import { demoSpellInfo, demoState } from "../../src/hud/demoData";
import { MapTitle } from "../../src/hud/MapTitle";
import { QuickBar } from "../../src/hud/QuickBar";
import { SideMenu } from "../../src/hud/SideMenu";
import { setSetting } from "../../src/settings/useSettings";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];
const info = { areaName: "Astrub", subareaName: "Ciudad", x: 4, y: -19 };

afterEach(() => {
  cleanup();
  setSetting("display.keyLabels", false);
  publishDevice({ mode: "desktop", portrait: false });
  fireEvent.keyUp(window, { key: "Alt" });
});

function hud() {
  const state = demoState();
  return render(
    <>
      <MapTitle sessionId="s1" info={info} />
      <SideMenu
        availablePanels={["inventory", "spells", "character"]}
        onOpenPanel={vi.fn()}
        chat={{ unread: 0, onOpen: vi.fn() }}
      />
      <QuickBar
        sessionId={state.sessionId}
        tab="spells"
        page={1}
        slots={selectQuickBar(state, "spells", 1)}
        onTabChange={vi.fn()}
        onPageChange={vi.fn()}
        onIntent={vi.fn(() => ({ ok: true as const }))}
        spellInfo={demoSpellInfo(false)}
        slotKeys={KEYS}
      />
    </>,
  );
}

/** Teclas pintadas en las esquinas: casillas, botones de la columna y nombre del mapa. */
function labels(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      '[data-part="hotkey"], button > span[aria-hidden="true"], kbd',
    ),
  )
    .map((el) => el.textContent ?? "")
    .filter((text) => text !== "");
}

describe("teclas de atajo del HUD (sprint 63, T4)", () => {
  it("keyHints: hidden by default", () => {
    const { container } = hud();
    expect(labels(container)).toEqual([]);
    // La tecla sigue en el nombre accesible del atajo y en el `title` del nombre del mapa.
    expect(
      screen
        .getByRole("button", { name: "Inventario" })
        .getAttribute("aria-keyshortcuts"),
    ).toBe("I");
    expect(
      screen.getByRole("button", { name: /Astrub/ }).getAttribute("title"),
    ).toContain("(N)");
  });

  it("keyHints: shown while Alt is held and hidden on release", () => {
    const { container } = hud();
    fireEvent.keyDown(window, { key: "Alt", altKey: true });
    const shown = labels(container);
    expect(shown).toContain("N");
    expect(shown).toEqual(
      expect.arrayContaining(["I", "S", "C", "M", "Q", "Intro", ...KEYS]),
    );
    const release = new KeyboardEvent("keyup", {
      key: "Alt",
      cancelable: true,
    });
    act(() => {
      window.dispatchEvent(release);
    });
    expect(labels(container)).toEqual([]);
    // Soltar Alt sola no abre el menú del navegador.
    expect(release.defaultPrevented).toBe(true);
  });

  it("keyHints: a window blur forgets the held Alt", () => {
    const { container } = hud();
    fireEvent.keyDown(window, { key: "Alt", altKey: true });
    expect(labels(container)).not.toEqual([]);
    fireEvent.blur(window);
    expect(labels(container)).toEqual([]);
  });

  it("keyHints: the display.keyLabels option keeps them visible", () => {
    const { container } = hud();
    act(() => {
      setSetting("display.keyLabels", true);
    });
    expect(labels(container)).toEqual(
      expect.arrayContaining(["N", "I", "Intro", ...KEYS]),
    );
  });

  it("keyHints: never on touch, not even with the option or Alt", () => {
    publishDevice({ mode: "tablet", portrait: false });
    setSetting("display.keyLabels", true);
    const { container } = hud();
    fireEvent.keyDown(window, { key: "Alt", altKey: true });
    expect(container.querySelectorAll('[data-part="hotkey"]')).toHaveLength(0);
    expect(labels(container)).toEqual([]);
  });

  it("keyHints: the slot tooltip names its key", async () => {
    hud();
    const spell = document.querySelector<HTMLElement>(
      '[data-position="1"][data-kind="spell"]',
    );
    expect(spell).not.toBeNull();
    fireEvent.mouseEnter(spell as HTMLElement);
    fireEvent.focus(spell as HTMLElement);
    expect(await screen.findByText(/Tecla 1/)).toBeTruthy();
  });
});
