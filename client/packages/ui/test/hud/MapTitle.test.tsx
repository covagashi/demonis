import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MapTitle } from "../../src/hud/MapTitle";

afterEach(cleanup);

const info = { areaName: "Astrub", subareaName: "Ciudad", x: 4, y: -19 };

describe("MapTitle", () => {
  it("MapTitle: shows area, subarea and coordinates under the data-hud attribute", () => {
    const { container } = render(<MapTitle sessionId="s1" info={info} />);
    expect(container.querySelector('[data-hud="map-title"]')).not.toBeNull();
    expect(screen.getByText("Astrub (Ciudad)")).toBeTruthy();
    expect(screen.getByText("4, -19").getAttribute("title")).toBe(
      "Coordenadas: 4, -19",
    );
    expect(screen.getByText("N")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("MapTitle: omits an empty area name (Frigost, area null in the lang)", () => {
    render(
      <MapTitle
        sessionId="s1"
        info={{ areaName: "", subareaName: "La Bourgade", x: -78, y: -41 }}
      />,
    );
    expect(screen.getByText("La Bourgade")).toBeTruthy();
    expect(screen.queryByText(/\(/)).toBeNull();
  });

  it("MapTitle: a click on the name toggles the minimap", () => {
    const onToggle = vi.fn();
    render(<MapTitle sessionId="s1" info={info} onToggle={onToggle} />);
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("MapTitle: the key label follows the shortcut", () => {
    render(<MapTitle sessionId="s1" info={info} keyLabel="Mayús+N" />);
    expect(screen.getByText("Mayús+N")).toBeTruthy();
  });

  it("MapTitle: fight hides the name and shows the plain pill", () => {
    render(<MapTitle sessionId="s1" info={info} fight="wait" />);
    expect(screen.queryByText("Astrub (Ciudad)")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("En combate");
  });

  it("MapTitle: fight turn shows the turn pill", () => {
    render(<MapTitle sessionId="s1" info={info} fight="turn" />);
    expect(screen.getByRole("status").textContent).toBe(
      "En combate · tu turno",
    );
  });

  it("MapTitle: null info shows no zone, only the fight pill", () => {
    const { container } = render(
      <MapTitle sessionId="s1" info={null} fight="turn" />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.textContent).toBe("En combate · tu turno");
  });

  it("showCoords hides the MapTitle name and coordinates", () => {
    render(<MapTitle sessionId="s1" info={info} showCoords={false} />);
    expect(screen.queryByText("Astrub (Ciudad)")).toBeNull();
    expect(screen.queryByText("4, -19")).toBeNull();
  });

  it("showCoords off keeps the fight pill", () => {
    render(
      <MapTitle sessionId="s1" info={info} showCoords={false} fight="wait" />,
    );
    expect(screen.getByRole("status").textContent).toBe("En combate");
  });
});
