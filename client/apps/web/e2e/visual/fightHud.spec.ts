/**
 * Capturas del HUD de pelea montado sobre el mundo real (sprint 18, T5) en modo réplica, sin
 * servidor, con `fixtures/scenarios/fight-pvm.jsonl` (`dctest1` contra una larva en el mapa
 * 10000) cortado en tres puntos: tras el `GM` de la colocación, tras el `GTS` del rival y tras el
 * `GTS` propio. El reloj de la sesión va congelado (`DC_TEST_CLOCK`), así que la cuenta atrás y
 * el reloj del turno no se mueven.
 *
 * `fight-hud-controlled` (cabecera «Juegas: …» con `AI`/`Aa`) no sale de este escenario: no hay
 * entidad controlada grabada. Se captura en el catálogo de `@dc/ui` (`fight--hud--controlled`).
 * Desde el merge con T4 las capturas llevan también las marcas de celdas (colocación, alcance de
 * movimiento) y los círculos de equipo del render del mundo.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/fight-pvm.jsonl",
);
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

/** Escenario hasta la primera línea de servidor que cumpla `stop` (incluida). */
function cutAt(stop: (line: string) => boolean): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-fight-"));
  temps.push(dir);
  const kept: string[] = [];
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    kept.push(raw);
    const record = JSON.parse(raw) as { dir: string; line: string };
    if (record.dir === "in" && stop(record.line)) break;
  }
  const file = join(dir, "cut.jsonl");
  writeFileSync(file, `${kept.join("\n")}\n`, "utf8");
  return file;
}

async function open(file: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-fight-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  // Los textos centrales efímeros duran 2 s («¡Que empiece el combate!») y 1,2 s («¡Te toca!»).
  for (const text of ["¡Que empiece el combate!", "¡Te toca!"]) {
    await expect(page.getByText(text)).toBeHidden({ timeout: 5000 });
  }
  // Los actores cargan en segundo plano.
  await page.waitForTimeout(1500);
}

test("fight hud: placement", async () => {
  let launched: Launched | undefined;
  try {
    // Hasta el `GM` con los dos luchadores (antes de que el cliente mande `Gp`).
    launched = await open(cutAt((line) => line.startsWith("GM|+82;")));
    const { page } = launched;
    await expect(page.locator('[data-fight="placement-bar"]')).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByRole("button", { name: "Listo" })).toBeVisible();
    await still(page);
    // Con la máquina cargada el sprite del luchador y las franjas del `Backdrop` llegan después de
    // `still` (su indicador de carga gira): 30 s para que dos capturas seguidas coincidan (sprint 55).
    await expect(page).toHaveScreenshot("fight-hud-placement.png", {
      ...shot,
      timeout: 30_000,
    });
  } finally {
    await closeApp(launched);
  }
});

test("fight hud: turn of the other team", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(cutAt((line) => line.startsWith("GTS-1|")));
    const { page } = launched;
    await expect(
      page.locator('[data-fight="turn-controls"][data-turn="other"]'),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-fight="turn-timeline"]')).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("fight-hud-turn-other.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("fight hud: my turn", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(cutAt((line) => line.startsWith("GTS38|")));
    const { page } = launched;
    await expect(
      page.locator('[data-fight="turn-controls"][data-turn="mine"]'),
    ).toBeVisible({ timeout: 20000 });
    await still(page);
    await expect(page).toHaveScreenshot("fight-hud-turn-mine.png", shot);
  } finally {
    await closeApp(launched);
  }
});
