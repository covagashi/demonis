import { createFakeClock } from "@dc/game-core";
import { describe, expect, it } from "vitest";
import { createSettingsStore, installSettingsStore } from "../src/index";
import {
  computeStageLayout,
  computeUiScale,
  getStageSize,
  resolveUiScale,
  startUiScale,
} from "../src/scale";

describe("scale", () => {
  it("scale: computes 1 at 1280x800", () => {
    expect(computeUiScale(1280, 800)).toBe(1);
    expect(computeUiScale(1920, 1200)).toBe(1.5);
    // Manda la dimensión más ajustada.
    expect(computeUiScale(1920, 800)).toBe(1);
  });

  it("scale: clamps to 0.75 and 2", () => {
    expect(computeUiScale(640, 400)).toBe(0.75);
    expect(computeUiScale(3840, 2400)).toBe(2);
    expect(computeUiScale(0, 0)).toBe(0.75);
  });

  it("uiScale overrides auto scale", () => {
    expect(resolveUiScale(1920, 1200, "auto")).toBe(1.5);
    expect(resolveUiScale(1920, 1200, 1.25)).toBe(1.25);
    expect(resolveUiScale(1920, 1200, 5)).toBe(2);
  });

  it("uiScale setting changes --ui-scale in place", () => {
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    const win = {
      innerWidth: 1920,
      innerHeight: 1200,
      document: { documentElement: document.documentElement },
      addEventListener: () => {},
      removeEventListener: () => {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    } as unknown as Window;
    const stop = startUiScale(win);
    const read = () =>
      document.documentElement.style.getPropertyValue("--ui-scale");
    expect(read()).toBe("1.5");
    store.set("display.uiScale", 1.25);
    expect(read()).toBe("1.25");
    store.set("display.uiScale", "auto");
    expect(read()).toBe("1.5");
    stop();
    installSettingsStore(undefined);
  });
});

describe("stage layout", () => {
  it("stage: desktop keeps 1280x800 and the old scale", () => {
    expect(computeStageLayout("desktop", 1920, 1200)).toEqual({
      mode: "desktop",
      scale: 1.5,
      width: 1280,
      height: 800,
    });
    expect(computeStageLayout("desktop", 1920, 1200, 1.25).scale).toBe(1.25);
    // Una ventana pequeña del PC sigue cortándose por debajo de 0,75, como antes.
    expect(computeStageLayout("desktop", 844, 390).scale).toBe(0.75);
  });

  it("stage: tablet keeps 1280 wide and grows the height", () => {
    const air = computeStageLayout("tablet", 1180, 820);
    expect(air.scale).toBeCloseTo(1180 / 1280, 6);
    expect(air.width).toBe(1280);
    expect(air.height).toBe(889.49);
    // Una tableta más ancha que 16:10 crece a lo ancho.
    const wide = computeStageLayout("tablet", 1366, 768);
    expect(wide.scale).toBeCloseTo(768 / 800, 6);
    expect(wide.height).toBe(800);
    expect(wide.width).toBe(1422.91);
    // `display.uiScale` no cuenta fuera del PC.
    expect(computeStageLayout("tablet", 1180, 820, 2).scale).toBeCloseTo(
      0.921875,
      6,
    );
  });

  it("stage: phone is 390 tall at scale 1 and never below 1", () => {
    expect(computeStageLayout("phone", 844, 390)).toEqual({
      mode: "phone",
      scale: 1,
      width: 844,
      height: 390,
    });
    const max = computeStageLayout("phone", 932, 430);
    expect(max.scale).toBeCloseTo(430 / 390, 6);
    expect(max.height).toBe(390);
    expect(max.width).toBe(845.3);
    // Android pequeño: escala 1 para que una casilla de 44 mida 44 px CSS; el lienzo es de 360.
    expect(computeStageLayout("phone", 780, 360)).toEqual({
      mode: "phone",
      scale: 1,
      width: 780,
      height: 360,
    });
    // En vertical la escala no cambia: el lado corto es el mismo.
    expect(computeStageLayout("phone", 430, 932).scale).toBeCloseTo(
      430 / 390,
      6,
    );
  });

  it("stage: startUiScale publishes data-device and the stage size", () => {
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    const root = document.documentElement;
    const coarse = {
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const win = {
      innerWidth: 844,
      innerHeight: 390,
      location: { search: "" },
      document: { documentElement: root },
      matchMedia: () => coarse,
      addEventListener: () => {},
      removeEventListener: () => {},
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
    } as unknown as Window;
    const stop = startUiScale(win);
    expect(root.dataset.device).toBe("phone");
    expect(root.style.getPropertyValue("--stage-w")).toBe("844");
    expect(root.style.getPropertyValue("--stage-h")).toBe("390");
    expect(getStageSize()).toEqual({ width: 844, height: 390 });
    // Forzado por el ajuste: vuelve el PC tal cual.
    store.set("display.device", "desktop");
    expect(root.dataset.device).toBe("desktop");
    expect(root.style.getPropertyValue("--stage-w")).toBe("1280");
    expect(root.style.getPropertyValue("--ui-scale")).toBe("0.75");
    stop();
    // `?device=` gana al ajuste.
    const forced = startUiScale({
      ...win,
      location: { search: "?device=tablet" },
    } as unknown as Window);
    expect(root.dataset.device).toBe("tablet");
    forced();
    installSettingsStore(undefined);
    delete root.dataset.device;
    delete root.dataset.orientation;
    root.style.removeProperty("--stage-w");
    root.style.removeProperty("--stage-h");
  });
});
