/**
 * Sprint 55 (T4): ventanas como hojas en el móvil. Con el descriptor del iPhone 14 en horizontal a
 * pantalla completa (844×390, márgenes seguros de la isla simulados), en modo réplica
 * (`fixtures/scenarios/hud-world.jsonl`, `dctest1` en Astrub) y con el reloj congelado:
 *
 * - el inventario se abre como hoja a pantalla completa del lienzo, en cristal, con cabecera de 52,
 *   cerrar de 44 y relleno de zona segura; sin arrastre;
 * - un objeto se elige con un toque (borde naranja, destinos resaltados, franja de acciones) y se
 *   equipa tocando el hueco resaltado: el mismo paquete `OM` que arrastrarlo en el PC;
 * - «A la barra» aparta la hoja y deja tocar una casilla de la barra (`ASK`/`OAKO` no cambian: el
 *   paquete es el de soltar en el PC, `OS`);
 * - Hechizos, Ficha, Mapa del mundo y Misiones se abren como hojas y se cierran con el ✕ de 44.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import {
  type BrowserContextOptions,
  devices,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, reportShot, requireAssets } from "./worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../fixtures/scenarios/hud-world.jsonl",
);
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
  scale: "css",
} as const;
const CLOCK = 1_000_000;
/** Márgenes seguros de un iPhone 14 en horizontal (maqueta v17 `.safe`). */
const IPHONE_SAFE = { left: 59, right: 59, bottom: 21, top: 0 };
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function device(
  name: string,
  override: BrowserContextOptions = {},
): BrowserContextOptions {
  const descriptor = devices[name];
  if (descriptor === undefined) throw new Error(`sin descriptor ${name}`);
  const { defaultBrowserType: _browser, ...options } = descriptor;
  return { ...options, ...override };
}

const IPHONE_FULL = device("iPhone 14 landscape", {
  viewport: { width: 844, height: 390 },
});

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s55w-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${scenario}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
    IPHONE_FULL,
  );
  const { page } = launched;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(page);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate((s) => {
    const root = document.documentElement.style;
    root.setProperty("--safe-left", `${s.left}px`);
    root.setProperty("--safe-right", `${s.right}px`);
    root.setProperty("--safe-top", `${s.top}px`);
    root.setProperty("--safe-bottom", `${s.bottom}px`);
  }, IPHONE_SAFE);
  await expect(page.getByText("Navigation")).toBeAttached({ timeout: 15000 });
  await page.waitForLoadState("networkidle");
  await expect(page.locator('[data-hud="chat-feed"]')).toHaveAttribute(
    "data-empty",
    "true",
    { timeout: 15000 },
  );
  await page.waitForTimeout(1500);
  // Lo que el cliente envía al servidor (la réplica no contesta, pero se ve el paquete).
  await page.evaluate(() => {
    const w = window as unknown as { __sent: string[] };
    w.__sent = [];
    const net = window.dc.net;
    const send = net.send.bind(net);
    net.send = (sessionId: string, line: string) => {
      w.__sent.push(line);
      return send(sessionId, line);
    };
  });
  return launched;
}

function sent(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __sent: string[] }).__sent,
  );
}

async function box(
  locator: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await locator.boundingBox();
  if (b === null) throw new Error("sin caja");
  return b;
}

/** Abre una ventana desde el menú del móvil (Inventario `inventory`, Hechizos `spells`...). */
async function openFromMenu(page: Page, entry: string): Promise<Locator> {
  await page.locator('[data-panel="phone-menu"]').tap();
  const menu = page.locator('[data-hud="phone-menu"]');
  await expect(menu).toBeVisible();
  await menu.locator(`[data-entry="${entry}"]`).tap();
  await expect(menu).toHaveCount(0);
  const win = page.locator('[role="dialog"][data-window-id]').last();
  await expect(win).toHaveAttribute("data-sheet", "true");
  await page.waitForTimeout(600);
  return win;
}

/** La hoja ocupa el lienzo entero, con cabecera de 52 y un ✕ de 44 dentro de la zona segura. */
async function expectSheet(page: Page, win: Locator): Promise<void> {
  const sheet = await box(win);
  expect(Math.round(sheet.x)).toBe(0);
  expect(Math.round(sheet.y)).toBe(0);
  expect(Math.round(sheet.width)).toBe(844);
  expect(Math.round(sheet.height)).toBe(390);
  const header = await box(win.locator("header"));
  expect(Math.round(header.height)).toBe(52);
  expect(header.x).toBeGreaterThanOrEqual(IPHONE_SAFE.left);
  const close = await box(win.getByRole("button", { name: "Cerrar" }));
  expect(Math.round(close.width)).toBe(44);
  expect(Math.round(close.height)).toBe(44);
  expect(close.x + close.width).toBeLessThanOrEqual(
    844 - IPHONE_SAFE.right + 1,
  );
  // La cabecera de 52 empieza bajo `--phone-top` (8 o la zona segura de arriba, T1), como el HUD.
  expect(close.y + close.height).toBeLessThanOrEqual(8 + 52);
  // Sin arrastre: tirar de la cabecera no mueve la hoja.
  await page.mouse.move(300, 20);
  await page.mouse.down();
  await page.mouse.move(500, 200, { steps: 4 });
  await page.mouse.up();
  const after = await box(win);
  expect(Math.round(after.x)).toBe(0);
  expect(Math.round(after.y)).toBe(0);
}

test("sprint55: inventory sheet, pick an item and equip it with two taps", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = await openFromMenu(page, "inventory");
    await expect(win).toHaveAttribute("data-window-id", "inventory");
    await expectSheet(page, win);
    await expect(page).toHaveScreenshot("s55-sheet-inventory.png", shot);

    // Primer toque: elegir. Borde naranja, destinos resaltados y franja con las acciones.
    const bag = win.locator(
      '[data-testid="inventory-grid"] button:not([data-empty])',
    );
    const first = bag.first();
    await first.tap();
    await expect(first).toHaveAttribute("data-picked", "true");
    const targets = win.locator("[data-valid] button");
    expect(await targets.count()).toBeGreaterThan(0);
    const strip = win.locator('[data-testid="inventory-strip"]');
    await expect(strip.getByRole("button", { name: "Equipar" })).toBeVisible();
    for (const name of ["A la barra", "Tirar", "Más", "Equipar"]) {
      const b = await box(strip.getByRole("button", { name }));
      expect(Math.round(b.height)).toBe(44);
    }
    await expect(page).toHaveScreenshot("s55-sheet-inventory-pick.png", shot);

    // Segundo toque en el hueco resaltado: equipa (`OM<guid>|<posición>`).
    await targets.first().tap();
    await expect(first).not.toHaveAttribute("data-picked", "true");
    await expect
      .poll(async () => (await sent(page)).some((l) => l.startsWith("OM")))
      .toBe(true);

    // Elegir y volver a tocar el mismo objeto lo suelta; con la franja se equipa en un toque.
    await first.tap();
    await expect(first).toHaveAttribute("data-picked", "true");
    await first.tap();
    await expect(first).not.toHaveAttribute("data-picked", "true");

    await win.getByRole("button", { name: "Cerrar" }).tap();
    await expect(win).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

test("sprint55: inventory to the quick bar with 'A la barra'", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = await openFromMenu(page, "inventory");
    const first = win
      .locator('[data-testid="inventory-grid"] button:not([data-empty])')
      .first();
    await first.tap();
    await win.getByRole("button", { name: "A la barra" }).tap();
    // La hoja se aparta: la barra queda a la vista, con la pestaña de objetos y los destinos.
    await expect(win).toHaveAttribute("data-peek", "true");
    const bar = page.locator('[data-hud="spell-bar"]');
    await expect(bar.locator("[data-target]").first()).toBeVisible();
    await expect(page.getByText("Toca una casilla de la barra")).toBeVisible();
    await expect(page).toHaveScreenshot("s55-sheet-inventory-bar.png", shot);
    await bar.locator("[data-target]").first().tap();
    await expect
      .poll(async () => (await sent(page)).some((l) => l.startsWith("OrA")))
      .toBe(true);
    await expect(win).not.toHaveAttribute("data-peek", "true");
  } finally {
    await closeApp(launched);
  }
});

for (const [entry, name] of [
  ["spells", "hechizos"],
  ["character", "ficha"],
  ["worldMap", "mapa"],
  ["quests", "misiones"],
] as const) {
  test(`sprint55: ${name} opens as a sheet`, async () => {
    let launched: Launched | undefined;
    try {
      launched = await open();
      const { page } = launched;
      const win = await openFromMenu(page, entry);
      await expectSheet(page, win);
      await expect(page).toHaveScreenshot(`s55-sheet-${name}.png`, shot);
      await reportShot(page, `t4-iphone-${name}`, "sprint-55");
      await win.getByRole("button", { name: "Cerrar" }).tap();
      await expect(win).toHaveCount(0);
    } finally {
      await closeApp(launched);
    }
  });
}

test("sprint55: spells sheet, 'Elegir casilla' and tap a quick bar slot (C2)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = await openFromMenu(page, "spells");
    const pick = win.getByRole("button", { name: "Elegir casilla" });
    await expect(pick).toBeVisible();
    await pick.tap();
    // La hoja se aparta y la barra pasa a la pestaña de hechizos con los destinos resaltados.
    await expect(win).toHaveAttribute("data-peek", "true");
    const bar = page.locator('[data-hud="spell-bar"]');
    const targets = bar.locator("[data-target]");
    await expect(targets.first()).toBeVisible();
    await expect(page.getByText("Toca una casilla de la barra")).toBeVisible();
    await reportShot(page, "c2-iphone-hechizo-a-la-barra", "sprint-55");
    await targets.last().tap();
    await expect
      .poll(async () => (await sent(page)).some((l) => l.startsWith("SM")))
      .toBe(true);
    await expect(win).not.toHaveAttribute("data-peek", "true");
  } finally {
    await closeApp(launched);
  }
});
