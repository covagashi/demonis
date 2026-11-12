import { expect, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import {
  canvasCursor,
  cellPoint,
  cleanTempDirs,
  expectMapDrawn,
  expectStatus,
  hideHud,
  meanLuma,
  repoRoot,
  reportShot,
  requireAssets,
  scenario7411,
  scenarioActors,
  writeScenario,
} from "./worldHarness";

test.afterEach(cleanTempDirs);

const shot = { animations: "disabled", maxDiffPixelRatio: 0.02 } as const;

test("world-host: no world before entering", async () => {
  // Sprint 15: sin réplica hay una sesión en `idle` y la app enseña el login; el estado
  // «Sin personaje conectado» de `WorldHost` queda cubierto por test/WorldHost.test.tsx.
  let launched: Launched | undefined;
  try {
    launched = await launchApp();
    const { page } = launched;
    await expect(page.locator('[data-screen="login"]')).toBeVisible();
    await expect(page.locator(".world-host")).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

test("world-host: loading state while the map is not decoded", async () => {
  let launched: Launched | undefined;
  try {
    launched = await launchApp([
      `--replay=${await writeScenario("loading")}`,
      "--replay-speed=0",
    ]);
    const { page } = launched;
    await expectStatus(page, "loading");
    await hideHud(page);
    await expect(
      page.getByRole("status", { name: "Cargando el mapa" }),
    ).toBeVisible();
    await expect(page.locator(".world-host")).toHaveScreenshot(
      "world-host-loading.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("world-host: error state offers Reintentar", async () => {
  let launched: Launched | undefined;
  try {
    launched = await launchApp([
      `--replay=${await writeScenario("error")}`,
      "--replay-speed=0",
    ]);
    const { page } = launched;
    await expectStatus(page, "error");
    await hideHud(page);
    await expect(
      page.getByText("No se pudo cargar el mapa 7411"),
    ).toBeVisible();
    await expect(page.locator(".world-host")).toHaveScreenshot(
      "world-host-error.png",
      shot,
    );
    // `Reintentar` manda `GD` y quita el error: la pantalla vuelve a «cargando» hasta que
    // responda el servidor (la réplica no responde).
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expectStatus(page, "loading");
  } finally {
    await closeApp(launched);
  }
});

test("world-host: replay of map 7411 draws the map and highlights the zaap", async () => {
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launchApp([
      `--replay=${scenario7411}`,
      "--replay-speed=0",
    ]);
    const { page } = launched;
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") errors.push(m.text());
    });
    await expectMapDrawn(page);
    await hideHud(page);
    // StrictMode monta dos veces: solo puede haber una aplicación Pixi.
    await expect(page.locator("canvas")).toHaveCount(1);
    await reportShot(page, "t7-replay-7411");

    // Zaap: objeto 7000 en la celda 297, dibujado hacia arriba desde el centro del rombo.
    const zaap = await cellPoint(page, 297, 15, 17, 7, 40);
    const empty = await cellPoint(page, 250, 15, 17, 7, 0);
    const clip = { x: zaap.x - 70, y: zaap.y - 80, width: 140, height: 140 };

    await page.mouse.move(empty.x, empty.y);
    await expect.poll(() => canvasCursor(page)).not.toBe("pointer");
    const before = await meanLuma(page, await page.screenshot({ clip }));

    await page.mouse.move(zaap.x, zaap.y, { steps: 4 });
    await expect.poll(() => canvasCursor(page)).toBe("pointer");
    const after = await meanLuma(page, await page.screenshot({ clip }));
    await reportShot(page, "t7-replay-7411-zaap-hover");
    // El filtro de hover (x0,6 + 80) cambia el brillo del zaap.
    expect(Math.abs(after - before)).toBeGreaterThan(1);

    // `toggleGrid` (`Mayús+5`, sprint 30; sustituye al `Ctrl+G` de desarrollo) alterna la rejilla.
    await page.mouse.move(empty.x, empty.y);
    const area = { x: empty.x - 120, y: empty.y - 80, width: 240, height: 160 };
    const noGrid = await meanLuma(page, await page.screenshot({ clip: area }));
    await page.keyboard.press("Shift+Digit5");
    await expect
      .poll(async () => meanLuma(page, await page.screenshot({ clip: area })))
      .not.toBeCloseTo(noGrid, 1);
    await reportShot(page, "t7-replay-7411-grid");
    await page.keyboard.press("Shift+Digit5");
    await expect
      .poll(async () => meanLuma(page, await page.screenshot({ clip: area })))
      .toBeCloseTo(noGrid, 0);

    expect(errors).toEqual([]);
    expect(repoRoot).not.toBe("");
  } finally {
    await closeApp(launched);
  }
});

test("world-host: replay of the actors showcase draws actors and names on hover", async () => {
  requireAssets();
  let launched: Launched | undefined;
  try {
    launched = await launchApp(
      [`--replay=${scenarioActors}`, "--replay-speed=0"],
      { DC_PERF: "1" },
    );
    const { page } = launched;
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await expectMapDrawn(page);
    const scene = page.getByTestId("perf-scene");
    await expect(scene).toContainText("8 actores", { timeout: 30000 });
    await reportShot(page, "t6-app-showcase", "sprint-13");

    // Jinete (celda 225, otro jugador): el puntero sobre el actor pone el cursor de mano y muestra su
    // nombre. Desde el sprint 54 es un aviso contextual sobre la cabeza (antes, una etiqueta debajo) y
    // el propio personaje (Dcuno, celda 255) ya no lo lleva: su nombre está en el retrato.
    const dcuno = await cellPoint(page, 225, 15, 17, 7, 25);
    const label = await cellPoint(page, 225, 15, 17, 7, 70);
    const clip = {
      x: label.x - 130,
      y: dcuno.y - 190,
      width: 260,
      height: label.y - dcuno.y + 220,
    };
    const empty = await cellPoint(page, 400, 15, 17, 7, 0);
    await page.mouse.move(empty.x, empty.y);
    const before = await meanLuma(page, await page.screenshot({ clip }));
    await page.mouse.move(dcuno.x, dcuno.y, { steps: 4 });
    await expect.poll(() => canvasCursor(page)).toBe("pointer");
    await expect
      .poll(async () => meanLuma(page, await page.screenshot({ clip })))
      .not.toBeCloseTo(before, 0);
    await reportShot(page, "t6-app-showcase-hover", "sprint-13");
    expect(errors).toEqual([]);
  } finally {
    await closeApp(launched);
  }
});
