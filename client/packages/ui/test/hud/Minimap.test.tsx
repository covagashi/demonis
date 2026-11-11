import { selectMinimap } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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

  it("Minimap: group member flag from IH carries the member name", () => {
    const cells = selectMinimap(demoState(), DEMO_LANG, [
      { x: 5, y: -19, kind: "group", label: "Dcdos" },
    ]);
    render(<Minimap sessionId="s1" cells={cells} />);
    expect(
      screen.getByTitle("Dcdos en 5, -19").getAttribute("data-marker"),
    ).toBe("group");
  });

  it("Minimap: double click on another cell asks for the autopilot", () => {
    const cells = selectMinimap(demoState(), DEMO_LANG, []);
    const onCellDoubleClick = vi.fn();
    render(
      <Minimap
        sessionId="s1"
        cells={cells}
        onCellDoubleClick={onCellDoubleClick}
      />,
    );
    // La casilla actual no hace nada; una vecina que existe pide el Autopilot.
    fireEvent.doubleClick(screen.getByTitle("Mapa 4, -19"));
    expect(onCellDoubleClick).not.toHaveBeenCalled();
    fireEvent.doubleClick(screen.getByTitle("Mapa 5, -19"));
    expect(onCellDoubleClick).toHaveBeenCalledWith(5, -19);
  });

  it("Minimap: without map renders an empty grid", () => {
    const { container } = render(<Minimap sessionId="s1" cells={null} />);
    expect(container.querySelectorAll("i")).toHaveLength(35);
    expect(container.querySelector("[data-current]")).toBeNull();
  });
});
