/**
 * Capturas del sprint 53 (huecos de interfaz H76, H77 y H79) en modo réplica, sin servidor:
 *
 * - H76: barra de objetos de bonificación (`fixtures/scenarios/sprint21-character.jsonl` con tres
 *   objetos en las posiciones 20, 21 y 66), con el globo del primero y la ficha al pulsarlo.
 * - H77: hechizos de la clase en la creación de personaje, con la ficha compacta del elegido.
 * - H79: «Bonus de retos» en el resultado completo y en el compacto (`fight-pvm.jsonl` cortado
 *   en el `GE`, con el reto 18 cumplido).
 *
 * Mismo reloj congelado y misma ventana de 1280×800 que `hud.spec.ts`.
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
  timeout: 20000,
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

/** Líneas no vacías de un escenario. */
function linesOf(name: string): string[] {
  return readFileSync(join(scenarios, name), "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "");
}

async function size(page: Page): Promise<void> {
  await expect(async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const dims = await page.evaluate(() => [innerWidth, innerHeight]);
    expect(dims).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
}

async function openReplay(
  file: string,
  extra: string[] = [],
): Promise<Launched> {
  requireAssets();
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${tempDir("dc-s53-ud-")}`, ...extra],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  await size(launched.page);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(2000);
}

test("sprint53 H76: bonus object bar with tooltip and item sheet", async () => {
  // Tres objetos tras el `ASK`: una maldición (pos. 20), el caramelo del sabio (21) y un tónico
  // (66). Guid, plantilla, cantidad y posición van en hexadecimal.
  const lines = linesOf("sprint21-character.jsonl");
  const at = lines.findIndex((l) => JSON.parse(l).line.startsWith("ASK|"));
  const extra = [
    "OAKO1000~268c~1~14~~100",
    "OAKO1001~1e7a~1~15~~100",
    "OAKO1002~3e82~1~42~~100",
  ].map((line) =>
    JSON.stringify({ t: 781, dir: "in", s: "h1", ch: "game", line }),
  );
  lines.splice(at + 1, 0, ...extra);
  const file = join(tempDir("dc-s53-buff-"), "buff.jsonl");
  writeFileSync(file, `${lines.join("\n")}\n`, "utf8");
  let launched: Launched | undefined;
  try {
    launched = await openReplay(file);
    const { page } = launched;
    await expectMapDrawn(page);
    await page.evaluate(() => document.fonts.ready);
    const bar = page.locator('[data-hud="buff-bar"]');
    await expect(bar).toBeVisible();
    await expect(bar.getByRole("button")).toHaveCount(3);
    await expect(
      bar.getByRole("button", { name: "Caramelo del sabio" }),
    ).toBeVisible();
    // Globo con el nombre al pasar el ratón.
    await bar.getByRole("button", { name: "Maldición" }).hover();
    await expect(page.getByText("Pulsa para ver la ficha")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);
    await expect(page).toHaveScreenshot("sprint53-buff-bar.png", shot);
    // La ficha del objeto al pulsarlo.
    await bar.getByRole("button", { name: "Caramelo del sabio" }).click();
    await expect(
      page.getByRole("dialog", { name: /Caramelo del sabio/ }),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-buff-sheet.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint53 H77: class spells on the character creation", async () => {
  requireAssets();
  const launched = await launchApp(
    [
      `--replay=${join(scenarios, "ui-pregame-create-error.jsonl")}`,
      "--replay-interactive",
      `--dc-user-data=${tempDir("dc-s53-create-ud-")}`,
    ],
    {},
  );
  try {
    const { page } = launched;
    await size(page);
    await page.locator('[data-screen="login"]').waitFor();
    await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
    await page.getByRole("textbox", { name: "Contraseña" }).fill("dctest");
    await page.getByRole("button", { name: "Conectar" }).click();
    await page.locator('[data-screen="servers"]').waitFor();
    await page.getByRole("button", { name: "Jugar" }).click();
    await page
      .locator('[data-screen="characters"] [data-state="empty"]')
      .waitFor();
    await page.getByRole("button", { name: "Crear personaje" }).first().click();
    await page.getByRole("heading", { name: "Crea tu personaje" }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    const spells = page.getByTestId("create-spells");
    await expect(spells).toBeVisible();
    // Yopuka: 14 hechizos de clase; el primero está elegido y el segundo se elige a mano.
    const buttons = spells.getByRole("button");
    expect(await buttons.count()).toBeGreaterThan(3);
    await buttons.nth(1).click();
    await expect(buttons.nth(1)).toHaveAttribute("aria-pressed", "true");
    // Sprint 63 (T2): la ficha sale como aviso flotante al pasar el ratón, sin mover la tarjeta.
    await page.mouse.move(0, 0);
    await buttons.nth(1).hover();
    await expect(page.getByTestId("spell-sheet")).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page).toHaveScreenshot("sprint53-create-spells.png", shot);
    // Una clase moderna de Demonis (Pícaro, 21) trae sus hechizos del catálogo moderno.
    await page.mouse.move(0, 0);
    await page.locator('[data-class-id="21"]').click();
    await expect(buttons.first()).toBeVisible();
    await expect.poll(() => buttons.count()).toBeGreaterThanOrEqual(21);
    await buttons.nth(2).hover();
    await expect(page.getByTestId("spell-sheet")).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page).toHaveScreenshot(
      "sprint63-create-modern-spells.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("sprint53 H79: challenge bonus on the fight result", async () => {
  // `fight-pvm.jsonl` hasta el `GE`: el reto 18 llega con `Gd18` y se cumple con `GdOK18`.
  const lines: string[] = [];
  for (const raw of linesOf("fight-pvm.jsonl")) {
    lines.push(raw);
    const record = JSON.parse(raw) as { dir: string; line: string };
    if (record.dir === "in" && record.line.startsWith("GE")) break;
  }
  const file = join(tempDir("dc-s53-result-"), "result.jsonl");
  writeFileSync(file, `${lines.join("\n")}\n`, "utf8");
  let launched: Launched | undefined;
  try {
    launched = await openReplay(file);
    const { page } = launched;
    const full = page.locator('[data-fight="result-window"]');
    await expect(full).toBeVisible({ timeout: 30000 });
    await page.evaluate(() => document.fonts.ready);
    const challenges = full.locator('[data-fight="result-challenges"]');
    await expect(challenges).toBeVisible();
    await expect(challenges.getByText("Bonus de retos:")).toBeVisible();
    await expect(challenges.locator('[data-status="ok"]')).toHaveCount(1);
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-result-full.png", shot);
    await page.getByRole("button", { name: "Resultado compacto" }).click();
    const compact = page.locator('[data-fight="result-compact"]');
    await expect(compact).toBeVisible();
    await expect(
      compact.locator('[data-fight="result-challenges"] [data-status="ok"]'),
    ).toHaveCount(1);
    // Sprint 56: las líneas del combate en el chat flotante duran 9 s; con la máquina rápida la
    // captura llegaba antes de que se fueran (la referencia no las tiene).
    await expect(
      page.locator('[data-hud="chat-feed"][data-empty]'),
    ).toHaveCount(1, { timeout: 15_000 });
    await still(page);
    await expect(page).toHaveScreenshot("sprint53-result-compact.png", shot);
  } finally {
    await closeApp(launched);
  }
});
