import { DEFAULT_SETTINGS } from "@dc/game-core";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { installSettingsStore, setLanguage } from "../../src/index";
import { loadedStore, renderOptions } from "./helpers";

describe("OptionsWindow", () => {
  afterEach(() => {
    installSettingsStore(undefined);
    setLanguage("es");
  });

  it("OptionsWindow game menu switches character and asks before disconnecting", async () => {
    await loadedStore();
    const gameMenu = {
      canSwitch: true,
      switchCharacter: vi.fn(),
      disconnect: vi.fn(),
    };
    renderOptions({ gameMenu });
    fireEvent.click(
      screen.getByRole("button", { name: "Cambiar de personaje" }),
    );
    expect(gameMenu.switchCharacter).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Desconectar" }));
    expect(gameMenu.disconnect).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "¿Desconectar?" });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Desconectar" }),
    );
    expect(gameMenu.disconnect).toHaveBeenCalledTimes(1);
  });

  it("OptionsWindow toggles setting immediately", async () => {
    const store = await loadedStore();
    renderOptions();
    const box = screen.getByRole("checkbox", {
      name: "Pedir confirmación al tirar un objeto al suelo",
    });
    expect(box.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(box);
    expect(store.get().general.confirmDropItem).toBe(false);
    expect(box.getAttribute("aria-checked")).toBe("false");
  });

  it("OptionsWindow fullscreen row only when the page can ask for it (sprint 39)", async () => {
    await loadedStore();
    const toggle = vi.fn();
    const view = renderOptions({ fullscreen: { active: false, toggle } });
    fireEvent.click(screen.getByRole("tab", { name: "Gráficos" }));
    const row = screen.getByRole("checkbox", { name: "Pantalla completa" });
    expect(row.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(row);
    expect(toggle).toHaveBeenCalledTimes(1);
    view.unmount();
    renderOptions();
    fireEvent.click(screen.getByRole("tab", { name: "Gráficos" }));
    expect(
      screen.queryByRole("checkbox", { name: "Pantalla completa" }),
    ).toBeNull();
  });

  it("OptionsWindow audio slider updates bus", async () => {
    const store = await loadedStore();
    const playUi = vi.fn();
    renderOptions({ audio: { playUi } });
    fireEvent.click(screen.getByRole("tab", { name: "Sonido" }));
    const slider = within(
      screen.getByRole("tabpanel", { name: "Sonido" }),
    ).getByRole("slider", { name: "Música" });
    fireEvent.change(slider, { target: { value: "35" } });
    expect(store.get().audio.music).toBe(35);
    fireEvent.click(screen.getByRole("button", { name: "Probar sonido" }));
    expect(playUi).toHaveBeenCalledWith("CLICK");
    expect(screen.queryByText("No hay salida de audio")).toBeNull();
  });

  it("OptionsWindow shows no audio output without an AudioManager", async () => {
    await loadedStore();
    renderOptions();
    fireEvent.click(screen.getByRole("tab", { name: "Sonido" }));
    expect(screen.getByText("No hay salida de audio")).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Probar sonido" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("OptionsWindow reset section restores defaults", async () => {
    const store = await loadedStore();
    store.set("combat.creaturesMode", 12);
    store.set("combat.hideFightResult", true);
    store.set("chat.timestamps", true);
    renderOptions();
    fireEvent.click(screen.getByRole("tab", { name: "Combate" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Restablecer esta sección" }),
    );
    expect(store.get().combat).toEqual(DEFAULT_SETTINGS.combat);
    // Solo la sección activa vuelve a sus valores por defecto.
    expect(store.get().chat.timestamps).toBe(true);
  });

  it("OptionsWindow corrupt banner", async () => {
    await loadedStore({ corrupt: true });
    renderOptions();
    expect(screen.getByRole("alert").textContent).toBe(
      "No se pudieron leer tus ajustes; se usan los de por defecto y el fichero se conserva",
    );
  });

  it("OptionsWindow has no corrupt banner with a healthy file", async () => {
    await loadedStore();
    renderOptions();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("OptionsWindow language select switches the interface language", async () => {
    const store = await loadedStore();
    renderOptions();
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: "Idioma" }));
    await user.click(await screen.findByRole("option", { name: "Français" }));
    expect(store.get().general.language).toBe("fr");
    expect(screen.getByRole("tab", { name: "Son" })).toBeTruthy();
  });

  it("OptionsWindow chat opacity and self cast key live in their sections", async () => {
    const store = await loadedStore();
    renderOptions();
    fireEvent.click(screen.getByRole("tab", { name: "Chat" }));
    fireEvent.change(
      screen.getByRole("slider", { name: "Opacidad del chat (%)" }),
      { target: { value: "40" } },
    );
    expect(store.get().chat.opacity).toBe(40);
    expect(screen.queryByText("chat.generalWarned")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Combate" }));
    expect(
      screen.getByRole("combobox", { name: "Tecla para lanzarse un hechizo" }),
    ).toBeTruthy();
  });

  it("OptionsWindow shortcuts tab lists the registry read-only", async () => {
    await loadedStore();
    renderOptions();
    fireEvent.click(screen.getByRole("tab", { name: "Atajos" }));
    const row = document.querySelector('[data-action="openInventory"]');
    expect(row?.textContent).toContain("Inventario");
    expect(row?.textContent).toContain("I");
  });

  it("OptionsWindow Escape closes through the window manager", async () => {
    await loadedStore();
    const onClose = vi.fn();
    renderOptions({ onClose });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("OptionsWindow Gráficos and Combate show the wired rows and hide the ones without consumer", async () => {
    await loadedStore();
    renderOptions();
    const rows = () =>
      [...document.querySelectorAll("[data-row]")].map((el) =>
        el.getAttribute("data-row"),
      );
    fireEvent.click(screen.getByRole("tab", { name: "Gráficos" }));
    // Sprint 38 (T2): nivel gráfico, resolución del mundo, memoria de texturas y decorado.
    expect(rows()).toEqual([
      "quality",
      "uiScale",
      // Sprint 55 (T6): modo de dispositivo.
      "device",
      "fpsCap",
      "renderScale",
      "textureMemory",
      "decorAnimations",
      "showGrid",
      "showCoords",
      // Sprint 51 (H46 y H31): transparencia y barra móvil.
      "transparentPlayers",
      "showAllMonsters",
      "dayNight",
      // Sprint 53 (H76): barra de objetos de bonificación.
      "buffBar",
      "movableBar",
      // Sprint 54 (T3): rueda de hechizos.
      "spellWheel",
      // Sprint 54 (T5): avisos contextuales.
      "contextHints",
      // Sprint 63 (T4): teclas de atajo siempre a la vista.
      "keyLabels",
      "movableBarSize",
    ]);
    fireEvent.click(screen.getByRole("tab", { name: "Combate" }));
    expect(rows()).toEqual([
      "spellEffects",
      "creaturesMode",
      // Sprint 51 (H46): animaciones de pelea.
      "fightAnimations",
      "hideFightResult",
      "lightEndFight",
      "colorfulTactic",
      // Sprint 47 (H41): ya hay ventana de subida de nivel.
      "hideLevelPopup",
      "showMoveRange",
      "highlightTargets",
      "turnStartSound",
      "chatFightInfo",
      "turnIllustration",
      "selfCastKey",
    ]);
  });
});
