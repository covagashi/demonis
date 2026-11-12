/**
 * Capturas del HUD montado sobre el mundo real (sprint 16, T6) en modo réplica, sin servidor, con
 * `fixtures/scenarios/hud-world.jsonl` (entrada de `dctest1` en el mapa 7411, `SL`, `OrA`, mensajes
 * de `dctest2`, un `Im` y un `cs`, grabado con `tools/bot/scripts/record-hud-scenario.ts`). El reloj
 * de la sesión va congelado (`DC_TEST_CLOCK`) y la app para las animaciones del mundo.
 *
 * Las variantes «barra vacía» y «chat vacío» salen del mismo escenario sin las líneas `SL`/`OrA` o
 * sin los mensajes de chat. No hay captura de pelea: el reducer aún no recibe los paquetes de
 * combate (sprint 18), así que `state.fight` no se puede poblar en modo réplica; el estado en pelea
 * del banner se captura en el catálogo de `@dc/ui` (`pnpm --filter @dc/ui test:visual`).
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { cellPoint, expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/hud-world.jsonl",
);
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
/** Instante (ms) en que se congela el reloj de la sesión. */
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

/** Escenario sin las líneas de servidor que cumplan `drop`. */
function variant(drop: (line: string) => boolean): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-hud-"));
  temps.push(dir);
  const text = readFileSync(scenario, "utf8")
    .split("\n")
    .filter((raw) => {
      if (raw.trim() === "") return false;
      const record = JSON.parse(raw) as { dir: string; line: string };
      return !(record.dir === "in" && drop(record.line));
    })
    .join("\n");
  const file = join(dir, "variant.jsonl");
  writeFileSync(file, `${text}\n`, "utf8");
  return file;
}

async function open(file: string = scenario): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-hud-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  // El gestor de ventanas puede ajustar el tamaño: se insiste hasta que la página mide 1280×800.
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  // El chat sale plegado (sprint 54): se abre con el botón de la columna, como haría un jugador.
  await launched.page.getByRole("button", { name: "Chat" }).click();
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  // Los actores y los iconos cargan en segundo plano.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("hud: world with banner and chat", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    // La réplica termina con la respuesta del servidor a `.edge`.
    await expect(page.getByText("Navigation")).toBeVisible({ timeout: 15000 });
    await expect(
      page.locator('[data-slot="hud-bottom"] section'),
    ).toBeVisible();
    await expect(page.getByText("Astrub (Ciudad de Astrub)")).toBeVisible();
    await expect(page.getByText("4, -19", { exact: true })).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("hud-world.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("hud: empty quick bar", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(
      variant((line) => line.startsWith("SL") || line.startsWith("OrA")),
    );
    const { page } = launched;
    await expect(page.getByText("Navigation")).toBeVisible({ timeout: 15000 });
    await still(page);
    await expect(page).toHaveScreenshot("hud-empty-bar.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("hud: empty chat", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(
      variant(
        (line) =>
          line.startsWith("cMK") ||
          line.startsWith("Im") ||
          line.startsWith("cs"),
      ),
    );
    const { page } = launched;
    await expect(page.getByText("Astrub (Ciudad de Astrub)")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("hud-empty-chat.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("hud: right click on the other player opens the context menu", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await expect(page.getByText("Navigation")).toBeVisible({ timeout: 15000 });
    await still(page);
    // `dctest2` está en la celda 225 del mapa 7411.
    const other = await cellPoint(page, 225, 15, 17, 7, 40);
    await page.mouse.click(other.x, other.y, { button: "right" });
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu.getByText("Mensaje privado")).toBeVisible();
    await expect(menu.getByText("Invitar al grupo")).toBeVisible();
    await expect(
      menu.getByRole("menuitem", { name: /Intercambiar/ }),
    ).not.toHaveAttribute("aria-disabled", "true");
    await page.mouse.move(0, 0);
    await expect(page).toHaveScreenshot("hud-actor-menu.png", shot);
    // `Esc` cierra el menú y no toca nada más.
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    // «Mensaje privado» deja `/w <nombre> ` en la entrada del chat.
    await page.mouse.click(other.x, other.y, { button: "right" });
    await page.getByText("Mensaje privado").click();
    await expect(page.getByRole("textbox").last()).toHaveValue(/^\/w \S+ $/);
  } finally {
    await closeApp(launched);
  }
});
