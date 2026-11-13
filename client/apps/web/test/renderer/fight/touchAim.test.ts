import { describe, expect, it } from "vitest";

import {
  type AimContext,
  type AimState,
  NO_AIM,
  stepTouchAim,
} from "../../../src/renderer/fight/touchAim";

/**
 * Sprint 55 (T3): apuntado de dos toques en combate (maqueta v17, estados `move` y `spell`). Sin
 * ratón por encima, el primer toque en una casilla enseña la vista previa (camino o zona con su
 * coste) y el segundo en la misma casilla, o el botón «Ir» / «Lanzar», la confirma. Tocar otra
 * casilla cambia la vista previa; fuera del mapa o ✕ cancela (con un hechizo, también el hechizo);
 * sin hechizo, el toque en un luchador enseña su ficha.
 */
const move = (over: Partial<AimContext> = {}): AimContext => ({
  mode: "move",
  fighterAt: null,
  previewable: true,
  ...over,
});
const spell = (over: Partial<AimContext> = {}): AimContext => ({
  mode: "spell",
  fighterAt: null,
  previewable: true,
  ...over,
});
const tap = (cell: number | null) => ({ type: "tap" as const, cell });

describe("moverse con dos toques", () => {
  it("el primer toque enseña el camino y el segundo en la misma casilla mueve", () => {
    const first = stepTouchAim(NO_AIM, tap(120), move());
    expect(first).toEqual({ state: { kind: "cell", cell: 120 }, effect: null });
    const second = stepTouchAim(first.state, tap(120), move());
    expect(second).toEqual({
      state: NO_AIM,
      effect: { type: "commit", cell: 120 },
    });
  });

  it("tocar otra casilla cambia la vista previa sin mover", () => {
    const first = stepTouchAim(NO_AIM, tap(120), move());
    const other = stepTouchAim(first.state, tap(150), move());
    expect(other).toEqual({ state: { kind: "cell", cell: 150 }, effect: null });
  });

  it("«Ir» confirma la vista previa", () => {
    const state: AimState = { kind: "cell", cell: 120 };
    expect(stepTouchAim(state, { type: "confirm" }, move())).toEqual({
      state: NO_AIM,
      effect: { type: "commit", cell: 120 },
    });
  });

  it("«Ir» sin vista previa no hace nada", () => {
    expect(stepTouchAim(NO_AIM, { type: "confirm" }, move())).toEqual({
      state: NO_AIM,
      effect: null,
    });
  });

  it("una casilla fuera del alcance quita la vista previa", () => {
    const state: AimState = { kind: "cell", cell: 120 };
    expect(stepTouchAim(state, tap(400), move({ previewable: false }))).toEqual(
      {
        state: NO_AIM,
        effect: null,
      },
    );
  });

  it("tocar fuera del mapa y ✕ cancelan sin salir del modo", () => {
    const state: AimState = { kind: "cell", cell: 120 };
    expect(stepTouchAim(state, tap(null), move())).toEqual({
      state: NO_AIM,
      effect: null,
    });
    expect(stepTouchAim(state, { type: "cancel" }, move())).toEqual({
      state: NO_AIM,
      effect: null,
    });
  });

  it("sin hechizo, el toque en un luchador enseña su ficha y el segundo la cierra", () => {
    const first = stepTouchAim(NO_AIM, tap(77), move({ fighterAt: 5 }));
    expect(first).toEqual({ state: { kind: "fighter", id: 5 }, effect: null });
    const second = stepTouchAim(first.state, tap(77), move({ fighterAt: 5 }));
    expect(second).toEqual({ state: NO_AIM, effect: null });
  });

  it("con la ficha abierta, tocar una casilla libre enseña el camino", () => {
    const state: AimState = { kind: "fighter", id: 5 };
    expect(stepTouchAim(state, tap(120), move())).toEqual({
      state: { kind: "cell", cell: 120 },
      effect: null,
    });
  });

  it("con el camino enseñado, tocar un luchador enseña su ficha", () => {
    const state: AimState = { kind: "cell", cell: 120 };
    expect(stepTouchAim(state, tap(77), move({ fighterAt: 5 }))).toEqual({
      state: { kind: "fighter", id: 5 },
      effect: null,
    });
  });
});

describe("hechizo con dos toques", () => {
  it("el primer toque enseña la zona y el segundo lanza", () => {
    const first = stepTouchAim(NO_AIM, tap(200), spell({ fighterAt: 9 }));
    // Con un hechizo, tocar un luchador apunta a su casilla (no enseña su ficha).
    expect(first).toEqual({ state: { kind: "cell", cell: 200 }, effect: null });
    const second = stepTouchAim(first.state, tap(200), spell({ fighterAt: 9 }));
    expect(second).toEqual({
      state: NO_AIM,
      effect: { type: "commit", cell: 200 },
    });
  });

  it("«Lanzar» confirma", () => {
    const state: AimState = { kind: "cell", cell: 200 };
    expect(stepTouchAim(state, { type: "confirm" }, spell())).toEqual({
      state: NO_AIM,
      effect: { type: "commit", cell: 200 },
    });
  });

  it("tocar fuera del alcance cancela el hechizo", () => {
    const state: AimState = { kind: "cell", cell: 200 };
    expect(
      stepTouchAim(state, tap(300), spell({ previewable: false })),
    ).toEqual({ state: NO_AIM, effect: { type: "cancelMode" } });
    expect(
      stepTouchAim(NO_AIM, tap(300), spell({ previewable: false })),
    ).toEqual({ state: NO_AIM, effect: { type: "cancelMode" } });
  });

  it("tocar fuera del mapa y ✕ cancelan el hechizo", () => {
    const state: AimState = { kind: "cell", cell: 200 };
    expect(stepTouchAim(state, tap(null), spell())).toEqual({
      state: NO_AIM,
      effect: { type: "cancelMode" },
    });
    expect(stepTouchAim(state, { type: "cancel" }, spell())).toEqual({
      state: NO_AIM,
      effect: { type: "cancelMode" },
    });
  });

  it("tocar otra casilla del alcance cambia la zona", () => {
    const state: AimState = { kind: "cell", cell: 200 };
    expect(stepTouchAim(state, tap(201), spell())).toEqual({
      state: { kind: "cell", cell: 201 },
      effect: null,
    });
  });
});

describe("otros modos", () => {
  it("en la colocación, la bandera o sin turno, el toque va directo", () => {
    for (const mode of ["direct", "idle"] as const) {
      expect(stepTouchAim(NO_AIM, tap(10), { ...move(), mode })).toEqual({
        state: NO_AIM,
        effect: { type: "direct", cell: 10 },
      });
    }
  });

  it("sin turno, el toque en un luchador enseña su ficha", () => {
    expect(
      stepTouchAim(NO_AIM, tap(10), {
        ...move({ fighterAt: 3 }),
        mode: "idle",
      }),
    ).toEqual({ state: { kind: "fighter", id: 3 }, effect: null });
  });

  it("un modo nuevo empieza sin vista previa", () => {
    const state: AimState = { kind: "cell", cell: 200 };
    expect(stepTouchAim(state, { type: "reset" }, spell())).toEqual({
      state: NO_AIM,
      effect: null,
    });
  });
});
