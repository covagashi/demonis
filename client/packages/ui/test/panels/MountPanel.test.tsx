import type { MountBar, MountView, MountWindowView } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { isValidMountName, MountPanel } from "../../src/panels/mount";

const bar = (cur: number, max: number): MountBar => ({
  cur,
  max,
  percent: (cur / max) * 100,
});

export const MOUNT: MountView = {
  id: -6481,
  name: "Trotapavo",
  raceName: "Dragopavo ébano y marfil",
  raceColors: [0x1a1a1a, 0xe8e0c8, -1],
  raceGfx: 7002,
  sex: "male",
  level: 34,
  xp: { cur: 460, min: 0, max: 1000, percent: 46 },
  energy: bar(6420, 8000),
  maturity: bar(100, 100),
  love: bar(3400, 7500),
  stamina: bar(7500, 7500),
  tiredness: bar(120, 240),
  reproductions: { ...bar(0, 20), castrated: false },
  serenity: {
    value: 1800,
    min: -10000,
    max: 10000,
    percent: 59,
    zone: "balanced",
  },
  capacities: [
    { id: 4, name: "Sabia", description: "Gana más XP." },
    { id: 2, name: "Portadora", description: null },
  ],
  effects: [],
  bonuses: [],
  podsMax: 1340,
  mountable: true,
  wild: false,
  fecund: true,
  fecundHours: null,
  ancestors: Array.from({ length: 14 }, (_, i) =>
    i < 2
      ? { model: 10, raceName: "Dragopavo almendrado", raceColors: [1, 2, 3] }
      : { model: null, raceName: null, raceColors: null },
  ),
};

function view(over: Partial<MountWindowView> = {}): MountWindowView {
  return { mount: MOUNT, riding: false, xpShare: 40, canRide: true, ...over };
}

function setup(v: MountWindowView, over: Record<string, unknown> = {}) {
  const props = {
    onToggleRide: vi.fn(),
    onShare: vi.fn(),
    onRename: vi.fn(),
    onCastrate: vi.fn(),
    onFree: vi.fn(),
    onClose: vi.fn(),
  };
  render(
    <WindowManager store={memoryStore()}>
      <MountPanel view={v} {...props} {...over} />
    </WindowManager>,
  );
  return props;
}

describe("MountPanel", () => {
  it("confirms free", async () => {
    const props = setup(view());
    fireEvent.click(screen.getByRole("button", { name: "Liberar" }));
    expect(props.onFree).not.toHaveBeenCalled();
    const dialog = await screen.findByTestId("mount-free-dialog");
    expect(dialog.textContent).toContain("Trotapavo");
    fireEvent.click(
      Array.from(dialog.querySelectorAll("button")).find(
        (b) => b.textContent === "Liberar",
      ) as HTMLElement,
    );
    expect(props.onFree).toHaveBeenCalledTimes(1);
  });

  it("xp slider sends Rx on release", () => {
    const props = setup(view());
    const slider = screen.getByLabelText("XP donada a la montura");
    fireEvent.change(slider, { target: { value: "60" } });
    expect(screen.getByText("Le das el 60 % de tu XP")).toBeTruthy();
    expect(props.onShare).not.toHaveBeenCalled();
    fireEvent.pointerUp(slider);
    expect(props.onShare).toHaveBeenCalledWith(60);
  });

  it("shows the empty state without a mount", () => {
    setup(view({ mount: null, canRide: false }));
    expect(screen.getByText("No tienes montura equipada")).toBeTruthy();
  });

  it("only offers castrate to fecund mounts and rides", () => {
    const props = setup(view({ riding: true }));
    expect(screen.getByRole("button", { name: "Castrar" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Desmontar" }));
    expect(props.onToggleRide).toHaveBeenCalledTimes(1);
  });

  it("disables everything in a fight", () => {
    setup(view(), { inFight: true });
    expect(
      screen
        .getByRole("button", { name: "Liberar" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    expect(
      screen.getByText("No puedes gestionar la montura en pelea."),
    ).toBeTruthy();
  });

  it("MountPanel shows riding bonus", () => {
    setup(
      view({
        mount: {
          ...MOUNT,
          bonuses: [
            { effect: 125, value: 5, text: "+5 a la vitalidad" },
            { effect: 124, value: 2, text: "+2 a la sabiduría" },
          ],
        },
      }),
    );
    expect(screen.getByText("Bonus al montarla")).toBeTruthy();
    const list = screen.getByTestId("mount-bonuses");
    expect(list.textContent).toContain("+5 a la vitalidad");
    expect(list.textContent).toContain("+2 a la sabiduría");
  });

  it("validates names", () => {
    expect(isValidMountName("Trotapavo")).toBe(true);
    expect(isValidMountName("")).toBe(false);
    expect(isValidMountName("a".repeat(21))).toBe(false);
    expect(isValidMountName("a|b")).toBe(false);
    expect(isValidMountName("a:b")).toBe(false);
  });

  it("renames with Enter", () => {
    const props = setup(view());
    fireEvent.click(screen.getByRole("button", { name: "Renombrar" }));
    const input = screen.getByLabelText("Nombre de la montura");
    fireEvent.change(input, { target: { value: "Rayo" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(props.onRename).toHaveBeenCalledWith("Rayo");
  });
});
