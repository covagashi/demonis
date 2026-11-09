import type { ParkMountRow, ParkView } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { ParkWindow } from "../../src/panels/park";

function mountRow(
  over: Partial<ParkMountRow> & Pick<ParkMountRow, "id" | "name">,
): ParkMountRow {
  return {
    raceName: "Dragopavo",
    raceColors: [0xff9900, -1, -1],
    level: 5,
    sex: "male",
    fecund: false,
    mountable: true,
    capacities: [],
    ...over,
  };
}

const VIEW: ParkView = {
  mapId: 8743,
  ownership: "owned",
  owner: 38,
  price: 785000,
  size: 10,
  maxObjects: 5,
  guild: null,
  occupancy: { used: 1, capacity: 10 },
  stable: [
    mountRow({
      id: -1,
      name: "Doradilla",
      level: 61,
      sex: "female",
      fecund: true,
    }),
    mountRow({ id: -2, name: "Bribón", level: 1 }),
  ],
  paddock: [mountRow({ id: -3, name: "Canela", level: 12, sex: "female" })],
  equipped: mountRow({ id: -4, name: "Trotapavo", level: 34 }),
  saleDialog: null,
  open: true,
};

function setup(view: ParkView = VIEW, over: Record<string, unknown> = {}) {
  const props = {
    onMoveStable: vi.fn(),
    onMovePark: vi.fn(),
    onClose: vi.fn(),
  };
  render(
    <WindowManager store={memoryStore()}>
      <ParkWindow
        view={view}
        certificates={[{ guid: 900, name: "Dragopavo pelirrojo" }]}
        {...props}
        {...over}
      />
    </WindowManager>,
  );
  return props;
}

const pick = (name: string): void => {
  fireEvent.click(screen.getByText(name).closest("button") as HTMLElement);
};

describe("ParkWindow", () => {
  it("moves mount to paddock", () => {
    const props = setup();
    pick("Bribón");
    fireEvent.click(screen.getByRole("button", { name: "Al cercado" }));
    expect(props.onMovePark).toHaveBeenCalledWith("toPark", -2);
  });

  it("moves with the arrows both ways", () => {
    const props = setup();
    pick("Doradilla");
    fireEvent.click(screen.getByRole("button", { name: "Pasar al cercado" }));
    expect(props.onMovePark).toHaveBeenLastCalledWith("toPark", -1);
    pick("Canela");
    fireEvent.click(screen.getByRole("button", { name: "Pasar al establo" }));
    expect(props.onMovePark).toHaveBeenLastCalledWith("toStable", -3);
  });

  it("uses the stable intents for equip, unequip, certificates", () => {
    const props = setup({ ...VIEW, equipped: null });
    pick("Doradilla");
    fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
    expect(props.onMoveStable).toHaveBeenLastCalledWith("equip", -1);
    pick("Bribón");
    fireEvent.click(screen.getByRole("button", { name: "Certificado" }));
    expect(props.onMoveStable).toHaveBeenLastCalledWith("toCertificate", -2);
    pick("Dragopavo pelirrojo");
    fireEvent.click(screen.getByRole("button", { name: "Al establo" }));
    expect(props.onMoveStable).toHaveBeenLastCalledWith("fromCertificate", 900);
  });

  it("blocks equip while another mount is equipped and unequips it", () => {
    const props = setup();
    pick("Doradilla");
    expect(
      screen
        .getByRole("button", { name: "Equipar" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    pick("Trotapavo");
    fireEvent.click(screen.getByRole("button", { name: "Al establo" }));
    expect(props.onMoveStable).toHaveBeenCalledWith("unequip", -4);
  });

  it("shows the fecund badge and the header", () => {
    setup();
    expect(screen.getAllByText("fecundable").length).toBeGreaterThan(0);
    expect(screen.getByText("1 de 10 monturas")).toBeTruthy();
    expect(screen.getByText("Tamaño: 10 monturas")).toBeTruthy();
  });

  it("disables moves in a fight", () => {
    setup(VIEW, { inFight: true });
    pick("Bribón");
    expect(
      screen
        .getByRole("button", { name: "Al cercado" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });
});
