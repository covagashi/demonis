import type { ContextHintData } from "@dc/game-core";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ContextHint } from "../../src/hud/ContextHint";

afterEach(cleanup);

function show(data: ContextHintData): HTMLElement {
  const { container } = render(<ContextHint data={data} x={100} y={200} />);
  const el = container.querySelector<HTMLElement>('[data-hud="context-hint"]');
  if (el === null) throw new Error("sin ContextHint");
  return el;
}

describe("ContextHint", () => {
  it("ContextHint: a player shows name, class and level, and the right-click options", () => {
    const el = show({
      kind: "player",
      name: "Ana",
      className: "Osamodas",
      level: 42,
      guild: "Los Jalatós",
    });
    expect(el.textContent).toContain("Ana");
    expect(el.textContent).toContain("Osamodas · Nv 42");
    expect(el.textContent).toContain("Los Jalatós");
    expect(el.textContent).toContain("Clic der.");
    expect(el.textContent).toContain("Intercambiar, desafiar");
    expect(screen.queryByText("Atacar")).toBeNull();
    expect(el.style.left).toBe("100px");
    expect(el.style.top).toBe("200px");
  });

  it("ContextHint: a player without a known level shows only the class", () => {
    const el = show({
      kind: "player",
      name: "Ana",
      className: "Osamodas",
      level: null,
      guild: null,
    });
    expect(el.textContent).toContain("Osamodas");
    expect(el.textContent).not.toContain("Nv");
  });

  it("ContextHint: an NPC offers to talk with a click", () => {
    const el = show({ kind: "npc", name: "Boro" });
    expect(el.textContent).toContain("Boro");
    expect(el.textContent).toContain("ClicHablar");
    expect(el.textContent).toContain("Clic der.Más opciones");
  });

  it("ContextHint: a monster group lists its members, total level and attack", () => {
    const el = show({
      kind: "monsterGroup",
      members: [
        { name: "Jalató", level: 12 },
        { name: "Tofu", level: 3 },
      ],
      totalLevel: 15,
      bonus: 20,
    });
    expect(el.textContent).toContain("Grupo de monstruos");
    expect(el.textContent).toContain("2 monstruos · nivel total 15");
    expect(el.textContent).toContain("Jalató · Nv 12");
    expect(el.textContent).toContain("Bonus de +20 %");
    expect(el.textContent).toContain("ClicAtacar");
  });

  it("ContextHint: a single monster uses the singular", () => {
    const el = show({
      kind: "monsterGroup",
      members: [{ name: "Tofu", level: 3 }],
      totalLevel: 3,
      bonus: 0,
    });
    expect(el.textContent).toContain("1 monstruo · nivel total 3");
    expect(el.textContent).not.toContain("Bonus");
  });

  it("ContextHint: an interactive object offers to use it", () => {
    const el = show({ kind: "object", name: "Fresno" });
    expect(el.textContent).toContain("Fresno");
    expect(el.textContent).toContain("ClicUsar");
  });

  it("ContextHint: other actors are read only", () => {
    const el = show({ kind: "other", lines: ["Mercader", "Los Jalatós"] });
    expect(el.textContent).toContain("Mercader");
    expect(el.textContent).toContain("Los Jalatós");
    expect(el.querySelector("kbd")).toBeNull();
  });
});
