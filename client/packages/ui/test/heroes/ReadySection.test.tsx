import { PLAN_STAGE_LABELS, translateServerMessage } from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  DEMO_PLAN,
  DEMO_PLANNER_IDLE,
  DEMO_PLANNER_RESULTS,
  DEMO_PLANNER_RUNNING,
  DEMO_TEAM_PREFERENCES,
  DEMO_TEAM_SNAPSHOT,
  ReadySection,
  type ReadySectionProps,
} from "../../src/heroes";

function renderReady(extra: Partial<ReadySectionProps> = {}) {
  const props: ReadySectionProps = {
    enabled: true,
    sessions: DEMO_TEAM_SNAPSHOT.sessions,
    preferences: DEMO_TEAM_PREFERENCES,
    onPreferencesChange: vi.fn(),
    planner: DEMO_PLANNER_IDLE,
    onPlan: vi.fn(() => ({ ok: true as const, plan: DEMO_PLAN })),
    onRun: vi.fn(),
    onCancelPlan: vi.fn(),
    now: () => 0,
    ...extra,
  };
  render(<ReadySection {...props} />);
  return props;
}

describe("ReadySection", () => {
  it("ReadySection: run disabled when every entry has problem", () => {
    const plan = {
      ...DEMO_PLAN,
      entries: DEMO_PLAN.entries.map((e) => ({
        ...e,
        problem: "Desconectado",
      })),
    };
    const props = renderReady({
      onPlan: vi.fn(() => ({ ok: true as const, plan })),
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Preparar la selección" }),
    );
    expect(props.onPlan).toHaveBeenCalledWith("prepare");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getAllByText("Desconectado")).toHaveLength(4);
    expect(within(dialog).getByText("Caduca en 60 s")).toBeTruthy();
    const run = within(dialog).getByRole("button", { name: "Ejecutar" });
    expect(run.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(run);
    expect(props.onRun).not.toHaveBeenCalled();
  });

  it("ReadySection: run enabled with one usable entry", () => {
    const props = renderReady();
    fireEvent.click(
      screen.getByRole("button", { name: "Preparar la selección" }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Ejecutar" }));
    expect(props.onRun).toHaveBeenCalledWith("demo-plan");
  });

  it("ReadySection: empty selection disables prepare with reason", () => {
    renderReady({ preferences: { ...DEMO_TEAM_PREFERENCES, selected: [] } });
    const button = screen.getByRole("button", {
      name: "Preparar la selección",
    });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(
      screen.getByText("Selecciona al menos un héroe y al maestro"),
    ).toBeTruthy();
  });

  it("ReadySection: shows translated results", () => {
    renderReady({ planner: DEMO_PLANNER_RESULTS });
    const table = screen.getByRole("table");
    // Mensaje del servidor traducido (no el francés) y etiqueta de etapa en español.
    expect(within(table).getByText("Se ha unido al grupo")).toBeTruthy();
    expect(
      within(table).getByText(
        translateServerMessage(
          "Téléportation non confirmée ; vérifier avant toute nouvelle action",
        ),
      ),
    ).toBeTruthy();
    expect(within(table).queryByText(/Groupe rejoint/)).toBeNull();
    expect(
      within(table).getAllByText(PLAN_STAGE_LABELS.travel).length,
    ).toBeGreaterThan(0);
    for (const label of ["Confirmado", "Ya hecho", "Rechazado", "Incierto"]) {
      expect(within(table).getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it("ReadySection: running shows stage and stop", () => {
    const onStop = vi.fn();
    renderReady({ planner: DEMO_PLANNER_RUNNING, onStop });
    expect(
      screen.getByText("Etapa 2 de 5: Ir al mapa del maestro (sin coste)"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Detener" }));
    expect(onStop).toHaveBeenCalled();
  });
});
