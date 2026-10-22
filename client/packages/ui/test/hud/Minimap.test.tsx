import { selectMinimap } from "@dc/game-core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DEMO_LANG, demoState } from "../../src/hud/demoData";
import { Minimap } from "../../src/hud/Minimap";

describe("Minimap", () => {
  it("Minimap: highlights current cell", () => {
    const cells = selectMinimap(demoState(), DEMO_LANG, [
      { x: 6, y: -20, kind: "flag" },
    ]);
    const { container } = render(<Minimap sessionId="s1" cells={cells} />);
    expect(container.querySelectorAll("[data-current]")).toHaveLength(1);
    const current = screen.getByTitle("Mapa 4, -19");
    expect(current.getAttribute("data-current")).toBe("true");
    expect(current.getAttribute("aria-current")).toBe("location");
    // 35 casillas; la de la esquina sin mapa no existe y la bandera se marca.
    expect(container.querySelectorAll("i")).toHaveLength(35);
    expect(container.querySelectorAll("[data-exists]")).toHaveLength(33);
    expect(
      screen.getByTitle("Bandera en 6, -20").getAttribute("data-marker"),
    ).toBe("flag");
    expect(screen.getByText("4, -19")).toBeTruthy();
  });

  it("Minimap: without map renders an empty grid", () => {
    const { container } = render(<Minimap sessionId="s1" cells={null} />);
    expect(container.querySelectorAll("i")).toHaveLength(35);
    expect(container.querySelector("[data-current]")).toBeNull();
  });
});
