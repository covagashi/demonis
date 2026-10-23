import type { HeroesPreferences, HeroSessionView } from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import {
  DEMO_HERO_CARDS,
  DEMO_HEROES_PREFERENCES,
  DEMO_HEROES_SNAPSHOT,
  HeroCard,
  type HeroCardProps,
  isPlannedMaster,
  withToggledMaster,
} from "../../src/heroes";

function session(id: string): HeroSessionView {
  const found = DEMO_HEROES_SNAPSHOT.sessions.find((s) => s.id === id);
  if (found === undefined) throw new Error(`sin fila ${id}`);
  return found;
}

function renderCard(id: string, extra: Partial<HeroCardProps> = {}) {
  const callbacks = {
    onSelect: vi.fn(),
    onConnect: vi.fn(),
    onDisconnect: vi.fn(),
    onRemove: vi.fn(),
    onSelectedChange: vi.fn(),
    onToggleMaster: vi.fn(),
    onEditAccount: vi.fn(),
  };
  const props: HeroCardProps = {
    session: session(id),
    card: DEMO_HERO_CARDS[id] ?? null,
    active: false,
    plannedMaster: false,
    selectedForActions: false,
    portraitModifier: "Ctrl",
    canConnect: true,
    ...callbacks,
    ...extra,
  };
  const view = render(
    <ContextMenuProvider>
      <HeroCard {...props} />
    </ContextMenuProvider>,
  );
  return { ...view, ...callbacks };
}

describe("HeroCard", () => {
  it("HeroCard: primary has no remove button", () => {
    renderCard("h1", { active: true });
    const card = screen.getByRole("article", { name: "Mully" });
    expect(within(card).queryByRole("button", { name: "Quitar" })).toBeNull();
    expect(within(card).getByRole("button", { name: "Ver" })).toBeTruthy();
    expect(
      within(card).getByRole("button", { name: "Desconectar" }),
    ).toBeTruthy();
    expect(
      within(card).getByText(/Cuenta principal · Personaje consultado/),
    ).toBeTruthy();

    // Una secundaria sí lo tiene, y quitar pide confirmación antes de llamar.
    const secondary = renderCard("h3");
    const remove = within(
      screen.getByRole("article", { name: "Loot-Deux" }),
    ).getByRole("button", { name: "Quitar" });
    fireEvent.click(remove);
    expect(secondary.onRemove).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Quitar" }));
    expect(secondary.onRemove).toHaveBeenCalledTimes(1);
  });

  it("HeroCard: disconnected shows connect", () => {
    const { onConnect, container } = renderCard("h8");
    const card = screen.getByRole("article", { name: "Tank" });
    expect(card.getAttribute("data-mode")).toBe("disconnected");
    const connect = within(card).getByRole("button", { name: "Conectar" });
    expect(connect.getAttribute("data-variant")).toBe("primary");
    fireEvent.click(connect);
    expect(onConnect).toHaveBeenCalledTimes(1);
    expect(within(card).queryByRole("button", { name: "Ver" })).toBeNull();
    expect(
      within(card).queryByRole("button", { name: "Desconectar" }),
    ).toBeNull();
    expect(within(card).getByRole("button", { name: "Quitar" })).toBeTruthy();
    // Barras ocultas y estado «Desconectado».
    expect(container.querySelectorAll('[role="meter"]')).toHaveLength(0);
    expect(within(card).getByText("Desconectado")).toBeTruthy();

    // Con error de conexión: el motivo en rojo hasta el siguiente intento.
    renderCard("h7");
    const failed = screen.getByRole("article", { name: "Panda-Place" });
    expect(within(failed).getByRole("alert").textContent).toBe(
      "Error de conexión: AlEf",
    );
  });

  it("HeroCard: turn active uses accent border", () => {
    renderCard("h2");
    const card = screen.getByRole("article", { name: "Loot-Un" });
    expect(card.getAttribute("data-state")).toBe("turnActive");
    const label = within(card).getByText("Turno activo");
    expect(label.className).toMatch(/turnActive/);
    // Las tres barras con sus cifras (espacio fino en los miles).
    const meters = within(card).getAllByRole("meter");
    expect(meters.map((m) => m.getAttribute("aria-valuetext"))).toEqual([
      "PV 512 / 770",
      "Energía 10 000 / 10 000",
      "Pods 115 / 9 979",
    ]);

    renderCard("h3");
    const waiting = screen.getByRole("article", { name: "Loot-Deux" });
    expect(waiting.getAttribute("data-state")).toBe("turnWaiting");
    expect(within(waiting).getByText("Turno en espera").className).not.toMatch(
      /turnActive/,
    );
  });

  it("HeroCard: master button toggles planned master", () => {
    const row = session("h3");
    function Harness(): ReactElement {
      const [prefs, setPrefs] = useState<HeroesPreferences>(
        DEMO_HEROES_PREFERENCES,
      );
      return (
        <ContextMenuProvider>
          <HeroCard
            session={row}
            card={DEMO_HERO_CARDS.h3 ?? null}
            active={false}
            plannedMaster={isPlannedMaster(prefs, row)}
            selectedForActions={false}
            portraitModifier="Ctrl"
            canConnect
            onSelect={() => {}}
            onConnect={() => {}}
            onDisconnect={() => {}}
            onRemove={() => {}}
            onSelectedChange={() => {}}
            onToggleMaster={() => setPrefs((p) => withToggledMaster(p, row))}
            onEditAccount={() => {}}
          />
          <output data-testid="master">
            {prefs.master === null
              ? "none"
              : `${prefs.master.profile}:${prefs.master.character}`}
          </output>
        </ContextMenuProvider>
      );
    }
    render(<Harness />);
    const master = screen.getByRole("button", { name: "Maestro" });
    expect(master.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByTestId("master").textContent).toBe("primary-1:101");

    fireEvent.click(master);
    expect(master.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("master").textContent).toBe("secondary-3:103");
    expect(screen.getByText(/Maestro previsto/)).toBeTruthy();

    fireEvent.click(master);
    expect(master.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByTestId("master").textContent).toBe("none");
  });

  it("HeroCard: portrait click selects only with the modifier and never propagates", () => {
    const outer = vi.fn();
    const onSelect = vi.fn();
    render(
      // biome-ignore lint/a11y/noStaticElementInteractions: hace de mundo bajo el panel
      // biome-ignore lint/a11y/useKeyWithClickEvents: solo cuenta los clics que escapan
      <div onClick={outer} onMouseDown={outer}>
        <ContextMenuProvider>
          <HeroCard
            session={session("h2")}
            card={DEMO_HERO_CARDS.h2 ?? null}
            active={false}
            plannedMaster={false}
            selectedForActions={false}
            portraitModifier="Ctrl"
            canConnect
            onSelect={onSelect}
            onConnect={() => {}}
            onDisconnect={() => {}}
            onRemove={() => {}}
            onSelectedChange={() => {}}
            onToggleMaster={() => {}}
            onEditAccount={() => {}}
          />
        </ContextMenuProvider>
      </div>,
    );
    const portrait = screen.getByRole("button", { name: "Retrato de Loot-Un" });
    fireEvent.mouseDown(portrait, { ctrlKey: true });
    fireEvent.click(portrait);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(portrait, { ctrlKey: true, altKey: true });
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(portrait, { ctrlKey: true });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });

  it("HeroCard: waiting for the user highlights view", () => {
    renderCard("h5");
    const card = screen.getByRole("article", { name: "Loot-Quatre" });
    expect(card.getAttribute("data-mode")).toBe("waitingCharacter");
    expect(within(card).getByText("Elige personaje")).toBeTruthy();
    expect(
      within(card)
        .getByRole("button", { name: "Ver" })
        .getAttribute("data-variant"),
    ).toBe("primary");

    const { onDisconnect } = renderCard("h6");
    const connecting = screen.getByRole("article", { name: "Loot-Cinq" });
    expect(within(connecting).getByText("Conectando…")).toBeTruthy();
    fireEvent.click(
      within(connecting).getByRole("button", { name: "Cancelar" }),
    );
    expect(onDisconnect).toHaveBeenCalledTimes(1);
  });

  it("HeroCard: suspended shows resume", () => {
    const onResume = vi.fn();
    const onMemberChange = vi.fn();
    renderCard("h2", {
      follow: {
        status: {
          kind: "suspended",
          reason: "rejected",
          text: "Suspendido: desplazamiento rechazado",
        },
        member: true,
        onMemberChange,
        onResume,
      },
    });
    const card = screen.getByRole("article", { name: "Loot-Un" });
    expect(
      within(card).getByText("Suspendido: desplazamiento rechazado"),
    ).toBeTruthy();
    fireEvent.click(within(card).getByRole("button", { name: "Reanudar" }));
    expect(onResume).toHaveBeenCalledTimes(1);
    const follows = within(card).getByRole("checkbox", { name: "Sigue" });
    expect(follows.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(follows);
    expect(onMemberChange).toHaveBeenCalledWith(false);
  });

  it("HeroCard: following has no resume", () => {
    renderCard("h3", {
      follow: {
        status: { kind: "following", reason: null, text: "Sigue al maestro" },
        member: false,
        onMemberChange: vi.fn(),
        onResume: vi.fn(),
      },
    });
    const card = screen.getByRole("article", { name: "Loot-Deux" });
    expect(within(card).getByText("Sigue al maestro")).toBeTruthy();
    expect(within(card).queryByRole("button", { name: "Reanudar" })).toBeNull();
  });
});
