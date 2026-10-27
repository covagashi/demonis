import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MapInfo } from "../../src/hud/MapInfo";

const info = { areaName: "Astrub", subareaName: "Ciudad", x: 4, y: -19 };

describe("MapInfo", () => {
  it("MapInfo: shows area, subarea and coordinates", () => {
    render(<MapInfo sessionId="s1" info={info} />);
    expect(screen.getByText("Astrub (Ciudad)")).toBeTruthy();
    expect(screen.getByText("Coordenadas: 4, -19")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("MapInfo: omits an empty area name (Frigost, area null in the lang)", () => {
    render(
      <MapInfo
        sessionId="s1"
        info={{ areaName: "", subareaName: "La Bourgade", x: -78, y: -41 }}
      />,
    );
    expect(screen.getByText("La Bourgade")).toBeTruthy();
    expect(screen.queryByText(/\(/)).toBeNull();
  });

  it("MapInfo: fight turn shows the pill", () => {
    render(<MapInfo sessionId="s1" info={info} fight="turn" />);
    expect(screen.getByRole("status").textContent).toBe(
      "En combate · tu turno",
    );
  });

  it("MapInfo: fight wait shows the plain pill", () => {
    render(<MapInfo sessionId="s1" info={info} fight="wait" />);
    expect(screen.getByRole("status").textContent).toBe("En combate");
  });

  it("MapInfo: null info shows no zone, only the fight pill", () => {
    const { container } = render(
      <MapInfo sessionId="s1" info={null} fight="turn" />,
    );
    expect(screen.queryByText(/Coordenadas/)).toBeNull();
    expect(screen.getByRole("status")).toBeTruthy();
    render(<MapInfo sessionId="s1" info={null} />);
    expect(container.textContent).toBe("En combate · tu turno");
  });

  it("showCoords hides MapInfo", () => {
    render(<MapInfo sessionId="s1" info={info} showCoords={false} />);
    expect(screen.queryByText("Astrub (Ciudad)")).toBeNull();
    expect(screen.queryByText("Coordenadas: 4, -19")).toBeNull();
  });

  it("showCoords off keeps the fight pill", () => {
    render(
      <MapInfo sessionId="s1" info={info} showCoords={false} fight="wait" />,
    );
    expect(screen.getByRole("status").textContent).toBe("En combate");
  });
});
