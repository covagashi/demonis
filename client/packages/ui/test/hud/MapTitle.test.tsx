import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MapTitle } from "../../src/hud/MapTitle";
import { setSetting } from "../../src/settings/useSettings";

afterEach(() => {
  cleanup();
  setSetting("display.keyLabels", false);
});

const info = { areaName: "Astrub", subareaName: "Ciudad", x: 4, y: -19 };

describe("MapTitle", () => {
  it("MapTitle: shows area, subarea and coordinates under the data-hud attribute", () => {
    const { container } = render(<MapTitle sessionId="s1" info={info} />);
    expect(container.querySelector('[data-hud="map-title"]')).not.toBeNull();
    expect(screen.getByText("Astrub (Ciudad)")).toBeTruthy();
    expect(screen.getByText("4, -19").getAttribute("title")).toBe(
      "Coordenadas: 4, -19",
    );
    // Sprint 63 (T4): la tecla no se pinta sin `Alt` ni el ajuste; el `title` la dice.
    expect(screen.queryByText("N")).toBeNull();
    expect(screen.getByRole("button").getAttribute("title")).toBe(
      "Minimapa (N)",
    );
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
    setSetting("display.keyLabels", true);
    render(<MapTitle sessionId="s1" info={info} keyLabel="Mayús+N" />);
    expect(screen.getByText("Mayús+N")).toBeTruthy();
  });

  it("MapTitle: null info shows nothing (fight)", () => {
    const { container } = render(<MapTitle sessionId="s1" info={null} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("showCoords hides the MapTitle name and coordinates", () => {
    render(<MapTitle sessionId="s1" info={info} showCoords={false} />);
    expect(screen.queryByText("Astrub (Ciudad)")).toBeNull();
    expect(screen.queryByText("4, -19")).toBeNull();
  });
});
