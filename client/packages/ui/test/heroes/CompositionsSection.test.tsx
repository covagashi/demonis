import { EMPTY_HEROES_ROSTER, type HeroesSnapshot } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  CompositionsSection,
  DEMO_HEROES_PREFERENCES,
  DEMO_HEROES_ROSTER,
  DEMO_HEROES_SNAPSHOT,
} from "../../src/heroes";

function setup(snapshot: HeroesSnapshot, roster = EMPTY_HEROES_ROSTER) {
  const onRosterChange = vi.fn();
  const onConnectComposition = vi.fn();
  render(
    <CompositionsSection
      roster={roster}
      snapshot={snapshot}
      preferences={DEMO_HEROES_PREFERENCES}
      onRosterChange={onRosterChange}
      onConnectComposition={onConnectComposition}
      defaultOpen
    />,
  );
  return { onRosterChange, onConnectComposition };
}

function typeName(value: string): void {
  fireEvent.change(screen.getByLabelText("Nombre del equipo"), {
    target: { value },
  });
}

const SAVE = "Guardar el equipo actual";

// jsdom no maqueta: el virtualizador de `List` lee el tamaño de offsetWidth/offsetHeight.
const saved = new Map<string, PropertyDescriptor | undefined>();

describe("CompositionsSection", { timeout: 20000 }, () => {
  beforeAll(() => {
    for (const [prop, value] of Object.entries({
      offsetHeight: 300,
      offsetWidth: 400,
    })) {
      saved.set(
        prop,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop),
      );
      Object.defineProperty(HTMLElement.prototype, prop, {
        configurable: true,
        get: () => value,
      });
    }
  });
  afterAll(() => {
    for (const [prop, descriptor] of saved) {
      if (descriptor !== undefined)
        Object.defineProperty(HTMLElement.prototype, prop, descriptor);
    }
  });

  it("CompositionsSection: save refuses team without primary", () => {
    // La principal (h1) está desconectada: el equipo no la incluye.
    const sessions = DEMO_HEROES_SNAPSHOT.sessions.map((s) =>
      s.id === "h1"
        ? { ...s, status: "disconnected" as const, character: null }
        : s,
    );
    const { onRosterChange } = setup({ ...DEMO_HEROES_SNAPSHOT, sessions });
    typeName("Sin principal");
    fireEvent.click(screen.getByRole("button", { name: SAVE }));
    expect(onRosterChange).not.toHaveBeenCalled();
    expect(screen.getByText(/debe incluir la cuenta principal/)).toBeTruthy();
  });

  it("CompositionsSection: saves connected team with master and flags", () => {
    const { onRosterChange } = setup(DEMO_HEROES_SNAPSHOT);
    typeName("  Mi equipo ");
    fireEvent.click(screen.getByRole("button", { name: SAVE }));
    expect(onRosterChange).toHaveBeenCalledTimes(1);
    const roster = onRosterChange.mock.calls[0]?.[0];
    const saved = roster.compositions[0];
    expect(saved.name).toBe("Mi equipo");
    // Cuatro con personaje y conexión (h1 a h4); h5 está conectando sin personaje.
    expect(saved.members.map((m: { label: string }) => m.label)).toEqual([
      "Mully",
      "Loot-Un",
      "Loot-Deux",
      "Loot-Trois",
    ]);
    expect(saved.master.character).toBe("101");
    expect(saved.autoSwitch).toBe(true);
  });

  it("CompositionsSection: empty name is refused", () => {
    const { onRosterChange } = setup(DEMO_HEROES_SNAPSHOT);
    fireEvent.click(screen.getByRole("button", { name: SAVE }));
    expect(onRosterChange).not.toHaveBeenCalled();
    expect(screen.getByText(/de 1 a 60 caracteres/)).toBeTruthy();
  });

  it("CompositionsSection: empty state, connect and delete with confirmation", () => {
    const empty = render(
      <CompositionsSection
        roster={EMPTY_HEROES_ROSTER}
        snapshot={DEMO_HEROES_SNAPSHOT}
        preferences={DEMO_HEROES_PREFERENCES}
        onRosterChange={vi.fn()}
        onConnectComposition={vi.fn()}
        defaultOpen
      />,
    );
    expect(screen.getByText("Aún no hay equipos guardados")).toBeTruthy();
    empty.unmount();

    const { onRosterChange, onConnectComposition } = setup(
      DEMO_HEROES_SNAPSHOT,
      DEMO_HEROES_ROSTER,
    );
    expect(screen.getByText("4 miembros")).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Conectar este equipo",
      })[1] as HTMLElement,
    );
    expect(onConnectComposition.mock.calls[0]?.[0].name).toBe("Mazmorra");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Borrar" })[0] as HTMLElement,
    );
    expect(onRosterChange).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    fireEvent.click(
      Array.from(dialog.querySelectorAll("button")).find(
        (b) => b.textContent === "Borrar",
      ) as HTMLElement,
    );
    const next = onRosterChange.mock.calls[0]?.[0];
    expect(next.compositions.map((c: { name: string }) => c.name)).toEqual([
      "Mazmorra",
    ]);
  });
});
