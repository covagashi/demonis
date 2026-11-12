import type { TimelineRow } from "@dc/game-core";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TurnTimeline } from "../../src/fight";

function row(id: number, over: Partial<TimelineRow> = {}): TimelineRow {
  return {
    id,
    name: id > 0 ? "Aldebrand" : "Jalató",
    level: 20,
    team: id > 0 ? 0 : 1,
    kind: id > 0 ? "player" : "monster",
    gfxId: null,
    portraitPath: null,
    hp: 50,
    hpMax: 100,
    current: false,
    hidden: false,
    isPlayed: id > 0,
    controllable: id > 0,
    ...over,
  };
}

describe("TurnTimeline", () => {
  it("TurnTimeline: current has ring and accent border", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <TurnTimeline
        sessionId="h1"
        rows={[row(38, { current: true }), row(-1), row(-2)]}
        turnStartedAt={0}
        turnDurationMs={30000}
        now={() => 15000}
        onSelect={onSelect}
      />,
    );
    const cards = container.querySelectorAll("[data-fighter]");
    expect(cards).toHaveLength(3);
    const current = container.querySelector('[data-fighter="38"]');
    expect(current?.getAttribute("data-current")).toBe("true");
    expect(current?.getAttribute("aria-current")).toBe("step");
    expect(current?.getAttribute("data-played")).toBe("true");
    // Un solo anillo, el del actual, a la mitad del turno.
    const rings = container.querySelectorAll('[data-part="ring"]');
    expect(rings).toHaveLength(1);
    expect(current?.parentElement?.contains(rings[0] as Element)).toBe(true);
    const fill = rings[0]?.querySelectorAll("circle")[1];
    expect(fill?.getAttribute("stroke-dasharray")).toBe("50 100");
    // Los demás no son el actual.
    expect(
      container
        .querySelector('[data-fighter="-1"]')
        ?.getAttribute("data-current"),
    ).toBeNull();
    fireEvent.click(container.querySelector('[data-fighter="-2"]') as Element);
    expect(onSelect).toHaveBeenCalledWith(-2);
  });

  it("TurnTimeline: own team blue and rival red, by index without own team", () => {
    const sides = (ownTeam?: 0 | 1 | null) => {
      const { container, unmount } = render(
        <TurnTimeline
          sessionId="h1"
          rows={[row(38), row(-1)]}
          turnStartedAt={null}
          turnDurationMs={null}
          {...(ownTeam === undefined ? {} : { ownTeam })}
        />,
      );
      const out = Array.from(
        container.querySelectorAll<HTMLElement>("[data-fighter]"),
      ).map((el) => [el.dataset.fighter, el.dataset.side ?? null]);
      unmount();
      return out;
    };
    // Mi equipo es el 1: el luchador del equipo 0 es rival (rojo) aunque sea un personaje.
    expect(sides(1)).toEqual([
      ["38", "rival"],
      ["-1", "own"],
    ]);
    expect(sides(0)).toEqual([
      ["38", "own"],
      ["-1", "rival"],
    ]);
    // Espectador: sin lado, el color va por índice (`data-team`).
    expect(sides(null)).toEqual([
      ["38", null],
      ["-1", null],
    ]);
  });

  it("TurnTimeline: dead fighter disappears", () => {
    const props = {
      sessionId: "h1",
      turnStartedAt: null,
      turnDurationMs: null,
    };
    const { container, rerender } = render(
      <TurnTimeline {...props} rows={[row(38), row(-1), row(-2)]} />,
    );
    expect(container.querySelector('[data-fighter="-1"]')).not.toBeNull();
    // `selectTimeline` deja fuera a los muertos: la tarjeta sale de la franja.
    rerender(<TurnTimeline {...props} rows={[row(38), row(-2)]} />);
    expect(container.querySelector('[data-fighter="-1"]')).toBeNull();
    expect(container.querySelectorAll("[data-fighter]")).toHaveLength(2);
    // Vacía (antes de `GTL`): oculta.
    rerender(<TurnTimeline {...props} rows={[]} />);
    expect(container.querySelector('[data-fight="turn-timeline"]')).toBeNull();
  });

  it("TurnTimeline: invisible fighter shows a question mark", () => {
    const { container } = render(
      <TurnTimeline
        sessionId="h1"
        rows={[row(-3, { hidden: true, hp: null, hpMax: null })]}
        turnStartedAt={null}
        turnDurationMs={null}
      />,
    );
    const card = container.querySelector('[data-fighter="-3"]');
    expect(card?.getAttribute("data-hidden")).toBe("true");
    expect(card?.textContent).toContain("?");
  });

  it("TurnTimeline: round label, life ring and bonus pills", () => {
    const { container } = render(
      <TurnTimeline
        sessionId="h1"
        label="Ronda 3"
        rows={[row(38, { hp: 25, hpMax: 100 }), row(-1)]}
        turnStartedAt={null}
        turnDurationMs={null}
        buffCounts={new Map([[-1, { bonus: 1, malus: 2 }]])}
        ownTeam={0}
      />,
    );
    const timeline = container.querySelector('[data-fight="turn-timeline"]');
    expect(timeline?.textContent).toContain("Ronda 3");
    expect(timeline?.textContent).toContain("Aldebrand");
    // Anillo de vida a la cuarta parte: el trazo mide un 25 % de la circunferencia.
    const card = container.querySelector('[data-fighter="38"]');
    const [len, total] = (
      card?.querySelectorAll("circle")[1]?.getAttribute("stroke-dasharray") ??
      ""
    )
      .split(" ")
      .map(Number);
    expect((len ?? 0) / (total ?? 1)).toBeCloseTo(0.25, 3);
    const rival = container.querySelector('[data-fighter="-1"]');
    expect(rival?.textContent).toContain("+1");
    expect(rival?.textContent).toContain("−2");
  });

  it("TurnTimeline: a portrait that fails falls back to the next one, then to initials", () => {
    const { container } = render(
      <TurnTimeline
        sessionId="h1"
        rows={[row(38, { name: "Tofu Real" })]}
        turnStartedAt={null}
        turnDurationMs={null}
        portrait={() => ["a/faces/10.webp", "a/big/10.webp"]}
      />,
    );
    const img = (): HTMLImageElement | null =>
      container.querySelector('[data-fighter="38"] img');
    expect(img()?.getAttribute("src")).toBe("a/faces/10.webp");
    // La cara de un personaje se recorta en la cabeza.
    expect(img()?.getAttribute("data-crop")).toBe("face");
    fireEvent.error(img() as Element);
    expect(img()?.getAttribute("src")).toBe("a/big/10.webp");
    fireEvent.error(img() as Element);
    expect(img()).toBeNull();
    expect(
      container.querySelector('[data-fighter="38"]')?.textContent,
    ).toContain("TR");
  });

  it("TurnTimeline: many fighters scroll with the arrows", () => {
    const rows = Array.from({ length: 14 }, (_, i) => row(-(i + 1)));
    const { container } = render(
      <TurnTimeline
        sessionId="h1"
        rows={rows}
        turnStartedAt={null}
        turnDurationMs={null}
      />,
    );
    expect(container.querySelectorAll("[data-fighter]")).toHaveLength(12);
    const next = container.querySelector(
      'button[aria-label="Luchadores siguientes"]',
    ) as Element;
    fireEvent.click(next);
    fireEvent.click(next);
    fireEvent.click(next);
    // Al final: los 12 últimos.
    expect(
      container.querySelector("[data-fighter]")?.getAttribute("data-fighter"),
    ).toBe("-3");
    expect(next.getAttribute("aria-disabled")).toBe("true");
  });

  it("TurnTimeline: a controlled summon is marked", () => {
    const { container } = render(
      <TurnTimeline
        sessionId="h1"
        rows={[row(38), row(-7, { controllable: true })]}
        turnStartedAt={null}
        turnDurationMs={null}
      />,
    );
    expect(
      container
        .querySelector('[data-fighter="-7"]')
        ?.getAttribute("data-controllable"),
    ).toBe("true");
    // El jugado lleva su punto, no la marca de controlado.
    expect(
      container
        .querySelector('[data-fighter="38"]')
        ?.getAttribute("data-controllable"),
    ).toBeNull();
  });
});
