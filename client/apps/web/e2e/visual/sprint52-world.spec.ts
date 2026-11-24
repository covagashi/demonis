/**
 * Capturas del sprint 52 (mundo y contenido) en modo réplica, sin servidor. Mundo:
 * `fixtures/scenarios/sprint21-character.jsonl` (Dcuno, MJ, id 38, mapa 10298) tras `GDD`, con
 * líneas añadidas.
 *
 * - `sprint52-tutorial.png`: `TC21|7001010000` (Tofu smash): el maestro del juego en el mapa y el
 *   texto centrado «Tofu smash» (el reloj de la réplica está parado: el guion se queda en la
 *   primera espera).
 * - `sprint52-places.png`: mapa del mundo con la capa «Lugares» y el nombre del lugar bajo el ratón.
 * - `sprint52-gm-console.png`: herramientas de MJ (Ctrl + º) con respuestas `BAT`.
 * - `sprint52-direction.png`: flechas de orientación del menú del personaje.
 * - `sprint52-cinematic.png`: el teleférico (`GA;2;38;4`): desde el 11-nov-2026, la pantalla de
 *   carga en lugar del vídeo. La réplica no manda el mapa nuevo, así que se quita por el plazo máximo.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenarios = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios",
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

function variant(extra: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s52-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(
    resolve(scenarios, "sprint21-character.jsonl"),
    "utf8",
  ).split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { dir: string; line: string };
    out.push(raw);
    if (record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of extra) out.push(JSON.stringify({ ...record, line }));
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "sprint52.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(file: string, drawn = true): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s52-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
  );
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  // `GA;2` vacía el mapa: con la cinemática el mundo no llega a dibujarse.
  if (drawn) await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint52: paid NPC minigame", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(variant(["TC21|7001010000"]));
    const { page } = launched;
    const overlay = page.getByTestId("tutorial-overlay");
    await expect(overlay.getByRole("status")).toHaveText("Tofu smash", {
      timeout: 20000,
    });
    // Sin `canCancel` y con cuenta de MJ el Flash enseña el botón de salir.
    await expect(
      overlay.getByRole("button", { name: "Salir del modo guía" }),
    ).toBeVisible();
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint52-tutorial.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint52: world map places and GM tools", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(
      variant([
        "BAT0|0||<u>Lista de jugadores en línea :</u>",
        "BAT0|0||Dcuno (38) Iop M 200 10298(-1/2)",
        "BAT1|0||Comando desconocido",
      ]),
    );
    const { page } = launched;
    await page.keyboard.press("m");
    const canvas = page.getByTestId("worldmap-canvas");
    await expect(canvas).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("worldmap-places")).toContainText("Talleres");
    // Zaap de Astrub (4, -19): el nombre sale al pasar el ratón. Sprint 63 (T7): a zoom 50 con
    // casillas de 40 × 23 queda fuera de la vista desde Incarnam; se centra antes con «Ver».
    await page.getByLabel("Coordenada x", { exact: true }).fill("4");
    await page.getByLabel("Coordenada y", { exact: true }).fill("-19");
    await page.getByRole("button", { name: "Ver", exact: true }).click();
    await expect(canvas).toHaveAttribute("data-center", "4,-19");
    const box = await canvas.boundingBox();
    const [cx, cy] = ((await canvas.getAttribute("data-center")) ?? "0,0")
      .split(",")
      .map(Number);
    const zoom = Number(await canvas.getAttribute("data-zoom"));
    if (box === null || cx === undefined || cy === undefined)
      throw new Error("sin lienzo");
    // Sprint 63 (T7): casillas de 40 × 23 a zoom 100, como el Flash.
    const k = zoom * (box.width / 776);
    const w = Number(await canvas.getAttribute("data-cell-w")) * k;
    const h = Number(await canvas.getAttribute("data-cell-h")) * k;
    await page.mouse.move(
      box.x + box.width / 2 + (4 - cx) * w,
      box.y + box.height / 2 + (-19 - cy) * h,
    );
    await expect(page.getByTestId("worldmap-hint").first()).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint52-places.png", shot);
    // El campo de coordenadas tiene el foco: se cierra con el botón de la ventana.
    await page
      .getByRole("button", { name: /Cerrar/ })
      .first()
      .click();
    await expect(canvas).toBeHidden();

    await page.keyboard.press("Control+Backquote");
    await expect(page.getByTestId("gm-console-log")).toContainText(
      "Comando desconocido",
    );
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint52-gm-console.png", shot);
    await page.keyboard.press("Control+Backquote");
    await expect(page.getByTestId("gm-console-log")).toBeHidden();
  } finally {
    await closeApp(launched);
  }
});

test("sprint52: direction chooser", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(variant([]));
    const { page } = launched;
    const at = await page.evaluate(() => window.__dcTest?.actorToPage(38));
    if (at == null) throw new Error("sin actor 38");
    await page.mouse.click(at.x, at.y - 20, { button: "right" });
    // El menú se abre sobre el personaje, pegado al banner: la entrada no llega a estar «estable».
    await page
      .getByRole("menuitem", { name: "Cambiar su orientación" })
      .dispatchEvent("click");
    await expect(page.getByTestId("direction-chooser")).toBeVisible();
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint52-direction.png", shot);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("direction-chooser")).toBeHidden();
  } finally {
    await closeApp(launched);
  }
});

test("sprint52: cable car shows the loading screen", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(variant(["GA;2;38;4"]), false);
    const { page } = launched;
    const loading = page.getByTestId("cinematic");
    await expect(loading).toBeVisible({ timeout: 20000 });
    await expect(loading.getByRole("status")).toBeVisible();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(500);
    await expect(page).toHaveScreenshot("sprint52-cinematic.png", shot);
    // Sin mapa nuevo (réplica), la pantalla se quita a los 15 s.
    await expect(loading).toBeHidden({ timeout: 20000 });
  } finally {
    await closeApp(launched);
  }
});
