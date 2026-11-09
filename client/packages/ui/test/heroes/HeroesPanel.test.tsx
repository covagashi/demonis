import type { HeroesSnapshot } from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import {
  DEMO_HERO_CARDS,
  DEMO_HEROES_DISABLED,
  DEMO_HEROES_PREFERENCES,
  DEMO_HEROES_SNAPSHOT,
  HeroesPanel,
  type HeroesPanelProps,
} from "../../src/heroes";

function renderPanel(
  snapshot: HeroesSnapshot,
  extra: Partial<HeroesPanelProps> = {},
) {
  const callbacks = {
    onClose: vi.fn(),
    onSetEnabled: vi.fn(),
    onAddAccount: vi.fn(),
    onSetAutoSwitch: vi.fn(),
    onSetLocked: vi.fn(),
    onConnectTeam: vi.fn(),
    onSelect: vi.fn(),
    onConnect: vi.fn(),
    onDisconnect: vi.fn(),
    onRemove: vi.fn(),
    onEditAccount: vi.fn(),
    onPreferencesChange: vi.fn(),
  };
  const view = render(
    <ContextMenuProvider>
      <HeroesPanel
        snapshot={snapshot}
        cards={DEMO_HERO_CARDS}
        preferences={DEMO_HEROES_PREFERENCES}
        portraitModifier="Ctrl"
        {...callbacks}
        {...extra}
      />
    </ContextMenuProvider>,
  );
  return { ...view, ...callbacks };
}

function openConnections(): void {
  const trigger = screen.getByRole("button", { name: /Conexiones y ajustes/ });
  if (trigger.getAttribute("aria-expanded") !== "true")
    fireEvent.click(trigger);
}

// Base UI monta diálogos y menús con portales: con toda la suite en paralelo, más de 5 s.
describe("HeroesPanel", { timeout: 20000 }, () => {
  it("HeroesPanel: disabling asks confirmation", () => {
    // Dos filas bastan: la confirmación no depende de las tarjetas.
    const { onSetEnabled } = renderPanel({
      ...DEMO_HEROES_SNAPSHOT,
      sessions: DEMO_HEROES_SNAPSHOT.sessions.slice(0, 2),
    });
    openConnections();
    const toggle = screen.getByRole("checkbox", {
      name: "Activar modo héroes",
    });
    expect(toggle.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(toggle);
    expect(onSetEnabled).not.toHaveBeenCalled();
    let dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(
        "Se desconectarán las cuentas secundarias. El equipo se conserva.",
      ),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(onSetEnabled).not.toHaveBeenCalled();

    fireEvent.click(toggle);
    dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Desactivar" }));
    expect(onSetEnabled).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("HeroesPanel: enabling does not ask and the section starts open when off", () => {
    const { onSetEnabled } = renderPanel(DEMO_HEROES_DISABLED);
    const trigger = screen.getByRole("button", {
      name: /Conexiones y ajustes/,
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Activar modo héroes" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onSetEnabled).toHaveBeenCalledExactlyOnceWith(true);
    // Con el modo apagado no se añade ni se conecta a las secundarias.
    expect(
      screen
        .getByRole("button", { name: "Añadir una cuenta" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    const loot = screen.getByRole("article", { name: "Loot-Un" });
    expect(
      within(loot)
        .getByRole("button", { name: "Conectar" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("HeroesPanel: add account disabled at 8 sessions", () => {
    const full = renderPanel(DEMO_HEROES_SNAPSHOT);
    openConnections();
    const add = screen.getByRole("button", { name: "Añadir una cuenta" });
    expect(DEMO_HEROES_SNAPSHOT.sessions).toHaveLength(8);
    expect(add.getAttribute("aria-disabled")).toBe("true");
    expect(add.getAttribute("aria-description")).toBe(
      "Ya hay 8 cuentas, el máximo del equipo",
    );
    fireEvent.click(add);
    expect(full.onAddAccount).not.toHaveBeenCalled();
    full.unmount();

    const seven: HeroesSnapshot = {
      ...DEMO_HEROES_SNAPSHOT,
      sessions: DEMO_HEROES_SNAPSHOT.sessions.slice(0, 7),
    };
    const { onAddAccount } = renderPanel(seven);
    openConnections();
    const enabled = screen.getByRole("button", { name: "Añadir una cuenta" });
    expect(enabled.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(enabled);
    expect(onAddAccount).toHaveBeenCalledTimes(1);
  });

  it("HeroesPanel: notices newest first and tabs not built yet are disabled", () => {
    const { onClose, onSelect } = renderPanel(DEMO_HEROES_SNAPSHOT);
    const notices = screen.getByRole("region", { name: "Avisos" });
    expect(
      within(notices)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "Te toca: Loot-Un",
      "Error de conexión: Panda-Place (AlEf)",
      "Desconexión: Tank",
      "Combate empezado: Loot-Un",
    ]);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Equipo",
      "Inventarios",
      "Características",
      "Hechizos",
      "Atajos",
    ]);
    expect(
      tabs.map((tab) => tab.getAttribute("aria-disabled") === "true"),
    ).toEqual([false, true, true, true, false]);

    expect(screen.getAllByRole("article")).toHaveLength(8);
    fireEvent.click(
      within(screen.getByRole("article", { name: "Loot-Deux" })).getByRole(
        "button",
        { name: "Ver" },
      ),
    );
    expect(onSelect).toHaveBeenCalledExactlyOnceWith("h3");
    fireEvent.click(
      screen.getByRole("button", { name: "Cerrar el panel Héroes" }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("HeroesPanel: sheet tabs open the panel of each connected hero", () => {
    const onOpenPanel = vi.fn();
    renderPanel(DEMO_HEROES_SNAPSHOT, { onOpenPanel });
    const tab = screen.getByRole("tab", { name: "Hechizos" });
    expect(tab.getAttribute("aria-disabled")).not.toBe("true");
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
    const button = screen.getByRole("button", { name: "Hechizos de Loot-Un" });
    fireEvent.click(button);
    expect(onOpenPanel).toHaveBeenCalledWith(expect.any(String), "spells");
  });

  it("HeroesPanel: shortcuts and compositions slots", () => {
    renderPanel(DEMO_HEROES_SNAPSHOT, {
      compositionsSection: <section aria-label="Equipos guardados" />,
      shortcutsTab: <p>Contenido de atajos</p>,
      tab: "shortcuts",
    });
    expect(screen.getByText("Contenido de atajos")).toBeTruthy();
  });
});
