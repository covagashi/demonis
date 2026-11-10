import { cellToScreen } from "@dc/game-core/rules";
import { describe, expect, it } from "vitest";

import { Camera, clientFrame, fitStage } from "../src/camera";

describe("camera", () => {
  it("camera: client frame of the Flash container", () => {
    expect(clientFrame(15, 17)).toEqual({ offsetX: 0, offsetY: 0, zoom: 1 });
    expect(clientFrame(8, 12)).toEqual({
      offsetX: 185.5,
      offsetY: 67.5,
      zoom: 1,
    });
    // Más grande en los dos ejes y más alto que ancho: zoom por el ancho, centrado en alto
    // (`Container.as` `getZoomFactor` y `center`).
    const tall = clientFrame(20, 25);
    expect(tall.zoom).toBeCloseTo(742 / (53 * 19), 10);
    expect(tall.offsetX).toBeCloseTo(0, 10);
    expect(tall.offsetY).toBeCloseTo((432 - 27 * 24 * tall.zoom) / 2, 10);
    const wide = clientFrame(25, 20);
    expect(wide.zoom).toBeCloseTo(432 / (27 * 19), 10);
    expect(wide.offsetY).toBeCloseTo(0, 10);
  });

  it("camera: fit scale for 1280x800", () => {
    const fit = fitStage(1280, 800);
    expect(fit.scale).toBeCloseTo(Math.min(1280 / 742, 800 / 432), 10);
    expect(fit.scale).toBeCloseTo(1.7251, 4);
    expect(fit.originX).toBeCloseTo(0, 10);
    expect(fit.originY).toBeCloseTo(27.39, 2);
  });

  it("camera: screen to cell roundtrip at 3 zooms", () => {
    const cam = new Camera(1280, 800);
    cam.setMap(15, 17);
    const center = cellToScreen(250, 15, 7);
    for (const zoom of [1, 1.5, 3]) {
      cam.setZoom(zoom);
      expect(cam.zoom).toBe(zoom);
      const s = cam.mapToScreen(center.x, center.y);
      const back = cam.screenToMap(s.x, s.y);
      expect(back.x).toBeCloseTo(center.x, 9);
      expect(back.y).toBeCloseTo(center.y, 9);
    }
    // Con zoom 1 y sin paneo el centro de la celda 250 cae donde dice la fórmula del README.
    cam.reset();
    const s1 = cam.mapToScreen(center.x, center.y);
    expect(s1.x).toBeCloseTo(0 + center.x * 1.7251, 1);
    expect(s1.y).toBeCloseTo(27.39 + center.y * 1.7251, 1);
  });

  it("camera: wheel zoom keeps the map point under the cursor", () => {
    const cam = new Camera(1280, 800);
    cam.setMap(15, 17);
    const before = cam.screenToMap(400, 300);
    cam.wheel(400, 300, 3);
    expect(cam.zoom).toBeCloseTo(1.1 ** 3, 10);
    const after = cam.screenToMap(400, 300);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
    cam.wheel(400, 300, 100);
    expect(cam.zoom).toBe(3);
    cam.wheel(400, 300, -100);
    expect(cam.zoom).toBe(1);
  });

  it("camera: pan is clamped to mask", () => {
    const cam = new Camera(1280, 800);
    cam.setMap(15, 17);
    // Zoom 1: el ancho de la máscara (742 * 1.7251 = 1280) llena el lienzo y el alto (745) no.
    cam.panBy(500, 500);
    expect(cam.panX).toBeCloseTo(0, 9);
    expect(cam.panY).toBeCloseTo(0, 9);

    cam.setZoom(2);
    cam.panBy(10_000, 10_000);
    let r = cam.maskRect();
    expect(r.x).toBeCloseTo(0, 9);
    expect(r.y).toBeCloseTo(0, 9);
    cam.panBy(-100_000, -100_000);
    r = cam.maskRect();
    expect(r.x + r.width).toBeCloseTo(1280, 9);
    expect(r.y + r.height).toBeCloseTo(800, 9);

    // Mapa pequeño (8x12): en zoom 1 cabe entero y queda centrado en los dos ejes.
    cam.setMap(8, 12);
    cam.panBy(300, -300);
    r = cam.maskRect();
    expect(r.x + r.width / 2).toBeCloseTo(640, 9);
    expect(r.y + r.height / 2).toBeCloseTo(400, 9);
  });

  it("camera: middle double click resets zoom and pan", () => {
    const cam = new Camera(1280, 800);
    cam.setMap(15, 17);
    cam.wheel(100, 100, 5);
    cam.panBy(-50, -50);
    cam.reset();
    expect(cam.zoom).toBe(1);
    expect(cam.panX).toBe(0);
    expect(cam.panY).toBe(0);
  });

  it("camera: centerOn brings a map point to the middle when zoomed, and does nothing at zoom 1 (sprint 50, H42)", () => {
    const cam = new Camera(1280, 800);
    cam.setMap(15, 17);
    const before = { x: cam.panX, y: cam.panY };
    cam.centerOn(200, 150);
    expect({ x: cam.panX, y: cam.panY }).toEqual(before);
    cam.setZoom(3);
    cam.centerOn(371, 216);
    const p = cam.mapToScreen(371, 216);
    expect(p.x).toBeCloseTo(640, 6);
    expect(p.y).toBeCloseTo(400, 6);
    // Una esquina no deja huecos: el límite del paneo manda.
    cam.centerOn(0, 0);
    expect(cam.maskRect().x).toBeCloseTo(cam.mapToScreen(0, 0).x, 6);
    expect(cam.maskRect().x).toBeLessThanOrEqual(0);
  });
});
