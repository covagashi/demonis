/**
 * Sprint 55 (T1): disposición adaptable. El modo sale de `pointer: coarse` y del tamaño de la
 * pantalla (`data-device` en la raíz). Con los descriptores de Playwright de un iPhone y un Pixel en
 * horizontal y de un iPad en horizontal, en modo réplica (`fixtures/scenarios/hud-world.jsonl`,
 * `dctest1` en Astrub) y con el reloj de la sesión congelado:
 *
 * - móvil: lienzo de 390 de alto lógico (o el de la ventana si es menor), mapa ajustado al alto con
 *   las franjas desenfocadas a los lados, HUD del estado `world` de la maqueta v17 y el menú;
 * - tableta: el HUD del PC con botones de 52 y el lienzo de 1280 de ancho que crece hacia abajo;
 * - en vertical, el aviso de girar el dispositivo, con la sesión en marcha debajo.
 *
 * El iPhone se prueba dos veces: con la ventana de Safari del descriptor (750×340) y a pantalla
 * completa (844×390, la app instalada, el tamaño de la maqueta) con los márgenes seguros de la isla
 * simulados (59 a los lados y 21 abajo), porque Chromium no los emula. Las capturas van a escala CSS
 * (`scale: "css"`) para que no dependan de la densidad de cada pantalla.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
const fightScenario = resolve(
  import.meta.dirname,
  "../../../fixtures/scenarios/fight-pvm.jsonl",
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

/** Descriptor de Playwright sin el navegador por defecto (aquí siempre es Chromium). */
function device(
  name: string,
  override: BrowserContextOptions = {},
): BrowserContextOptions {
  const descriptor = devices[name];
  if (descriptor === undefined) throw new Error(`sin descriptor ${name}`);
  const { defaultBrowserType: _browser, ...options } = descriptor;
  return { ...options, ...override };
}

const IPHONE = device("iPhone 14 landscape");
const IPHONE_FULL = device("iPhone 14 landscape", {
  viewport: { width: 844, height: 390 },
});
const IPHONE_PORTRAIT = device("iPhone 14");
const PIXEL = device("Pixel 7 landscape");
const IPAD = device("iPad Pro 11 landscape");

/** Escenario de pelea hasta la primera línea de servidor que cumpla `stop` (incluida). */
function cutFight(stop: (line: string) => boolean): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s55-fight-"));
  temps.push(dir);
  const kept: string[] = [];
  for (const raw of readFileSync(fightScenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    kept.push(raw);
    const record = JSON.parse(raw) as { dir: string; line: string };
    if (record.dir === "in" && stop(record.line)) break;
  }
  const file = join(dir, "cut.jsonl");
  writeFileSync(file, `${kept.join("\n")}\n`, "utf8");
  return file;
}

async function open(
  options: BrowserContextOptions,
  file: string = scenario,
  env: Record<string, string> = {},
): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s55-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), ...env },
    options,
  );
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await expectMapDrawn(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

/** Simula `env(safe-area-inset-*)` reescribiendo las variables de `tokens.css`. */
async function simulateSafeArea(
  page: Page,
  safe: typeof IPHONE_SAFE,
): Promise<void> {
  await page.evaluate((s) => {
    const root = document.documentElement.style;
    root.setProperty("--safe-left", `${s.left}px`);
    root.setProperty("--safe-right", `${s.right}px`);
    root.setProperty("--safe-top", `${s.top}px`);
    root.setProperty("--safe-bottom", `${s.bottom}px`);
  }, safe);
}

/** Mundo quieto: actores e iconos cargados y el registro suelto vacío (sus líneas duran 9 s). */
async function still(page: Page): Promise<void> {
  await expect(page.getByText("Navigation")).toBeAttached({ timeout: 15000 });
  await page.waitForLoadState("networkidle");
  await expect(page.locator('[data-hud="chat-feed"]')).toHaveAttribute(
    "data-empty",
    "true",
    { timeout: 15000 },
  );
  await page.waitForTimeout(1500);
}

async function box(
  locator: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const b = await locator.boundingBox();
  if (b === null) throw new Error("sin caja");
  return b;
}

/**
 * Todos los botones de `locator` miden 44 px CSS o más y caben en la zona segura. Con `scroll`, cada
 * uno se lleva antes a la vista (rejillas que se desplazan, como el menú del móvil).
 */
async function expectTouchTargets(
  page: Page,
  locator: Locator,
  safe = { left: 0, right: 0, top: 0, bottom: 0 },
  scroll = false,
): Promise<void> {
  const viewport = page.viewportSize();
  if (viewport === null) throw new Error("sin viewport");
  const count = await locator.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    if (scroll) await locator.nth(i).scrollIntoViewIfNeeded();
    const b = await box(locator.nth(i));
    expect(Math.round(b.width)).toBeGreaterThanOrEqual(44);
    expect(Math.round(b.height)).toBeGreaterThanOrEqual(44);
    expect(b.x).toBeGreaterThanOrEqual(safe.left);
    expect(b.y).toBeGreaterThanOrEqual(safe.top);
    expect(b.x + b.width).toBeLessThanOrEqual(viewport.width - safe.right);
    expect(b.y + b.height).toBeLessThanOrEqual(viewport.height - safe.bottom);
  }
}

/** Comprobaciones del HUD del móvil fuera de combate: lienzo, botones de 44 y borde inferior libre. */
async function expectPhoneHud(
  page: Page,
  stage: { width: number; height: number },
  safe = { left: 0, right: 0, top: 0, bottom: 0 },
): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("data-device", "phone");
  const canvas = await box(page.locator(".world-canvas"));
  expect(Math.round(canvas.width)).toBe(stage.width);
  expect(Math.round(canvas.height)).toBe(stage.height);
  // Sin la columna ni el grupo de sistema del PC: Inventario, Chat y Menú arriba a la derecha.
  await expect(page.locator('[data-hud="side-menu"]')).toHaveCount(0);
  await expect(page.locator('[data-hud="system"]')).toHaveCount(0);
  await expectTouchTargets(
    page,
    page.locator('[data-hud="phone-top"] button'),
    safe,
  );
  // Fuera de combate no hay barra inferior tapando el mapa: solo el botón de objetos rápidos.
  await expect(page.locator('[data-hud="spell-bar"]')).toHaveCount(0);
  const bottomCenterHitsCanvas = await page.evaluate(
    ([w, h]) => {
      const el = document.elementFromPoint(w / 2, h - 18);
      return (
        el instanceof HTMLCanvasElement && el.closest(".world-canvas") !== null
      );
    },
    [stage.width, stage.height] as const,
  );
  expect(bottomCenterHitsCanvas).toBe(true);
  await expectTouchTargets(
    page,
    page.locator('[data-hud="quick-items-button"]'),
    safe,
  );
}

test("sprint55: iPhone full screen world and menu (844x390, safe area)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(IPHONE_FULL);
    const { page } = launched;
    await simulateSafeArea(page, IPHONE_SAFE);
    await still(page);
    await expectPhoneHud(page, { width: 844, height: 390 }, IPHONE_SAFE);
    // Retrato compacto (sprint 65 T3) en la esquina segura (62, 8) y a 0,58 (72 * 0,58 = 42).
    const portrait = await box(page.locator('[data-hud="portrait"]'));
    expect(Math.round(portrait.x)).toBe(62);
    expect(Math.round(portrait.y)).toBe(8);
    expect(Math.round(portrait.width)).toBe(42);
    await expect(page).toHaveScreenshot("s55-iphone-world.png", shot);

    await page.locator('[data-panel="phone-menu"]').click();
    const menu = page.locator('[data-hud="phone-menu"]');
    await expect(menu).toBeVisible();
    // Columna, «+» y sistema: 5 + Amigos, Gremio, Oficios, Montura, Héroes + 7 + 4 (sin la pantalla
    // completa, que Chromium sin gesto del usuario sí ofrece: se cuenta aparte).
    for (const id of [
      "inventory",
      "spells",
      "character",
      "worldMap",
      "quests",
      "friends",
      "guild",
      "jobs",
      "mount",
      "achievements",
      "encyclopedia",
      "dualClass",
      "league",
      "pointsShop",
      "support",
      "commands",
      "options",
      "sound",
      "exit",
    ]) {
      await expect(menu.locator(`[data-entry="${id}"]`)).toHaveCount(1);
    }
    // La rejilla se desplaza: con los interruptores de vista de la T6 no cabe entera en 390 de alto.
    // El menú queda en la zona segura y cada botón, al llevarlo a la vista, también.
    const menuBox = await box(menu);
    expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(
      390 - IPHONE_SAFE.bottom,
    );
    await expectTouchTargets(
      page,
      menu.locator("button[data-entry]"),
      {
        ...IPHONE_SAFE,
        left: IPHONE_SAFE.left - 3,
        right: IPHONE_SAFE.right - 3,
      },
      true,
    );
    await menu.locator("button[data-entry]").first().scrollIntoViewIfNeeded();
    await expect(page).toHaveScreenshot("s55-iphone-menu.png", shot);

    // Una entrada abre su ventana con la acción del PC y cierra el menú; la ventana se puede cerrar.
    await menu.locator('[data-entry="spells"]').click();
    await expect(menu).toHaveCount(0);
    const win = page.locator('[role="dialog"][data-window-id]');
    await expect(win).toHaveCount(1);
    const winBox = await box(win);
    expect(winBox.width).toBeLessThanOrEqual(844);
    expect(winBox.height).toBeLessThanOrEqual(390);
    await reportShot(page, "t1-iphone-ventana", "sprint-55");
    await win.getByRole("button", { name: "Cerrar" }).click();
    await expect(win).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

test("sprint55: iPhone in Safari (descriptor 750x340)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(IPHONE);
    const { page } = launched;
    await still(page);
    // 340 de alto: escala 1 (una casilla de 44 mide 44 px CSS) y lienzo de 750×340.
    await expectPhoneHud(page, { width: 750, height: 340 });
    await expect(page).toHaveScreenshot("s55-iphone-safari-world.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint55: Pixel landscape world and menu (863x360)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(PIXEL);
    const { page } = launched;
    await still(page);
    await expectPhoneHud(page, { width: 863, height: 360 });
    // El mapa se ajusta al alto: las franjas de los lados llevan la copia desenfocada, no negro.
    await expect(page).toHaveScreenshot("s55-pixel-world.png", shot);
    // Objetos rápidos: se despliegan en isla con casillas de 44 y se vuelven a plegar.
    const quickBtn = page.locator('[data-hud="quick-items-button"]');
    await quickBtn.click();
    const island = page.locator('[data-hud="quick-items"]');
    await expect(island).toBeVisible();
    const islandSlot = await box(island.locator("[data-position]").first());
    expect(Math.round(islandSlot.width)).toBeGreaterThanOrEqual(44);
    await quickBtn.click();
    await expect(island).toHaveCount(0);
    await page.locator('[data-panel="phone-menu"]').click();
    await expect(page.locator('[data-hud="phone-menu"]')).toBeVisible();
    await expect(page).toHaveScreenshot("s55-pixel-menu.png", shot);
    // Tocar el velo cierra el menú.
    await page.mouse.click(5, 5);
    await expect(page.locator('[data-hud="phone-menu"]')).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

test("sprint55: iPad landscape keeps the PC HUD with touch sizes", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(IPAD);
    const { page } = launched;
    await still(page);
    await expect(page.locator("html")).toHaveAttribute("data-device", "tablet");
    // 1194×834: escala 1194 / 1280 y lienzo de 1280 × 894 lógicos (el alto que sobra).
    const canvas = await box(page.locator(".world-canvas"));
    expect(Math.round(canvas.width)).toBe(1194);
    expect(Math.round(canvas.height)).toBe(834);
    await expect(page.locator('[data-hud="side-menu"]')).toBeVisible();
    await expectTouchTargets(
      page,
      page.locator('[data-hud="side-menu"] button[data-panel]'),
    );
    await expectTouchTargets(
      page,
      page.locator('[data-hud="system"] button[data-panel]'),
    );
    // Fuera de combate sin barra inferior: botón de objetos rápidos con tamaño táctil.
    await expect(page.locator('[data-hud="spell-bar"]')).toHaveCount(0);
    await expectTouchTargets(
      page,
      page.locator('[data-hud="quick-items-button"]'),
    );
    // Sin teclas en las esquinas ni en las casillas.
    await expect(
      page.locator(
        '[data-hud="side-menu"] [data-panel="inventory"] span[aria-hidden="true"]',
      ),
    ).toBeHidden();
    await expect(page.locator('[data-part="hotkey"]')).toHaveCount(0);
    await expect(page).toHaveScreenshot("s55-ipad-world.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint55: portrait asks to rotate and keeps the session", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(IPHONE_PORTRAIT);
    const { page } = launched;
    const notice = page.locator('[data-hud="rotate-notice"]');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("Gira el móvil para jugar");
    await expect(notice).toContainText(
      "Pippop se juega en horizontal. La partida sigue en marcha mientras tanto.",
    );
    await expect(page.locator("html")).toHaveAttribute(
      "data-orientation",
      "portrait",
    );
    await still(page);
    await expect(page).toHaveScreenshot("s55-iphone-portrait.png", shot);
    // Al girar, el aviso se va y el mismo mundo sigue ahí (no se ha vuelto a cargar nada).
    await page.setViewportSize({ width: 750, height: 340 });
    await expect(notice).toHaveCount(0);
    await expect(page.locator('[data-hud="portrait"]')).toBeVisible();
    await expect(page.locator(".world-canvas canvas")).toHaveCount(1);
  } finally {
    await closeApp(launched);
  }
});

test("sprint55: phone fight keeps working and the menu has the fight row", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(
      IPHONE_FULL,
      cutFight((line) => line.startsWith("GTS38|")),
    );
    const { page } = launched;
    await simulateSafeArea(page, IPHONE_SAFE);
    await expect(
      page.locator('[data-fight="turn-controls"][data-turn="mine"]'),
    ).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(2500);
    // El combate en el móvil es de las T3 y T4: aquí solo se mira que no se rompa (captura para el
    // informe, sin aprobar).
    await reportShot(page, "t1-iphone-pelea", "sprint-55");
    await page.locator('[data-panel="phone-menu"]').click();
    const menu = page.locator('[data-hud="phone-menu"]');
    const fight = menu.locator('[data-group="fight"]');
    for (const id of [
      "fight-leave",
      "fight-tactic",
      "fight-grid",
      "fight-info",
    ]) {
      await expect(fight.locator(`[data-entry="${id}"]`)).toHaveCount(1);
    }
    await reportShot(page, "t1-iphone-pelea-menu", "sprint-55");
    // Rejilla: interruptor que deja el menú abierto y cambia el ajuste del PC.
    await fight.locator('[data-entry="fight-grid"]').click();
    await expect(fight.locator('[data-entry="fight-grid"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await menu.locator('[data-part="close"]').click();
    await expect(menu).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

/** Celdas pintadas ahora con la clave `key` (`window.__dcTest.highlights`). */
async function drawnCells(page: Page, key: string): Promise<number[]> {
  return page.evaluate(
    (k) =>
      (window.__dcTest?.highlights() ?? [])
        .filter((h) => h.key === k)
        .flatMap((h) => [...h.cells]),
    key,
  );
}

/**
 * La celda de `cells` más cercana al centro de la ventana cuyo centro cae en el lienzo y no bajo el
 * HUD, con su punto de la página.
 */
async function tappableCell(
  page: Page,
  cells: readonly number[],
): Promise<{ cell: number; x: number; y: number }> {
  const hit = await page.evaluate((list) => {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    let best: { cell: number; x: number; y: number; d: number } | null = null;
    for (const cell of list) {
      const p = window.__dcTest?.cellToScreen(cell) ?? null;
      if (p === null) continue;
      const el = document.elementFromPoint(p.x, p.y);
      if (!(el instanceof HTMLCanvasElement)) continue;
      if (el.closest(".world-canvas") === null) continue;
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (best === null || d < best.d) best = { cell, x: p.x, y: p.y, d };
    }
    return best;
  }, cells);
  if (hit === null) throw new Error("ninguna celda del alcance se puede tocar");
  return { cell: hit.cell, x: hit.x, y: hit.y };
}

test("sprint55: phone fight two-tap move preview with a crystal card (T3)", async () => {
  let launched: Launched | undefined;
  try {
    // `NODE_ENV=test`: `window.__dcTest` (marcas pintadas y celdas en px de la página).
    launched = await open(
      IPHONE_FULL,
      cutFight((line) => line.startsWith("GTS38|")),
      { NODE_ENV: "test" },
    );
    const { page } = launched;
    await simulateSafeArea(page, IPHONE_SAFE);
    await expect(
      page.locator('[data-fight="turn-controls"][data-turn="mine"]'),
    ).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(1500);
    const reach = await drawnCells(page, "move.reach");
    expect(reach.length).toBeGreaterThan(0);
    const target = await tappableCell(page, reach);
    const card = page.locator('[data-world="touch-aim"]');

    // Primer toque: camino y tarjeta de cristal con el coste, sin moverse.
    await page.touchscreen.tap(target.x, target.y);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-kind", "move");
    await expect(card.getByRole("heading")).toHaveText("Ir aquí");
    expect(await drawnCells(page, "move.path")).toContain(target.cell);
    const glass = await card.evaluate((el) => {
      const s = getComputedStyle(el);
      return s.backdropFilter || s.getPropertyValue("-webkit-backdrop-filter");
    });
    expect(glass).toContain("blur");
    await expectTouchTargets(page, card.locator("button"), IPHONE_SAFE);
    await reportShot(page, "t3-iphone-mover-tarjeta", "sprint-55");

    // ✕ quita la vista previa.
    await card.locator("button").first().tap();
    await expect(card).toHaveCount(0);
    expect(await drawnCells(page, "move.path")).toEqual([]);

    // Dos toques en la misma casilla: la tarjeta se va (se pidió moverse).
    await page.touchscreen.tap(target.x, target.y);
    await expect(card).toBeVisible();
    await page.touchscreen.tap(target.x, target.y);
    await expect(card).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

/** Lo que el cliente envía al servidor desde ahora (la réplica no contesta, pero se ve el paquete). */
async function recordSent(page: Page): Promise<() => Promise<string[]>> {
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
  return () =>
    page.evaluate(() => (window as unknown as { __sent: string[] }).__sent);
}

/** El panel es de cristal translúcido: desenfoque y fondo con transparencia (sprint 65). */
async function expectCrystal(locator: Locator): Promise<void> {
  const style = await locator.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      filter: s.backdropFilter || s.getPropertyValue("-webkit-backdrop-filter"),
      background: s.backgroundColor,
    };
  });
  expect(style.filter).toContain("blur");
  expect(style.background).toMatch(/^rgba\(/);
}

test("sprint55: phone fight casts a spell with two taps (C2)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(
      IPHONE_FULL,
      cutFight((line) => line.startsWith("GTS38|")),
      { NODE_ENV: "test" },
    );
    const { page } = launched;
    await simulateSafeArea(page, IPHONE_SAFE);
    await expect(
      page.locator('[data-fight="turn-controls"][data-turn="mine"]'),
    ).toBeVisible({ timeout: 20000 });
    await page.waitForTimeout(1500);
    const sent = await recordSent(page);

    // Un hechizo de la barra con casillas a tiro que se puedan tocar.
    const spells = page.locator(
      '[data-hud="spell-bar"] [data-part="scroller"] button[data-position]:not([data-empty])',
    );
    const count = await spells.count();
    expect(count).toBeGreaterThan(0);
    let target: { cell: number; x: number; y: number } | null = null;
    for (let i = 0; i < count && target === null; i++) {
      const slot = spells.nth(i);
      if (await slot.isDisabled()) continue;
      await slot.tap();
      await page.waitForTimeout(300);
      const range = await drawnCells(page, "spell.range");
      if (range.length === 0) continue;
      try {
        target = await tappableCell(page, range);
      } catch {
        target = null;
      }
    }
    if (target === null) throw new Error("ningún hechizo con casillas a tiro");
    const card = page.locator('[data-world="touch-aim"]');

    // Primer toque: la zona y la tarjeta de cristal con el coste; no se lanza nada.
    await page.touchscreen.tap(target.x, target.y);
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute("data-kind", "spell");
    expect(await drawnCells(page, "spell.zone")).toContain(target.cell);
    expect((await sent()).some((l) => l.startsWith("GA300"))).toBe(false);
    await expectCrystal(card);
    await expectTouchTargets(page, card.locator("button"), IPHONE_SAFE);
    await reportShot(page, "c2-iphone-hechizo-tarjeta", "sprint-55");

    // Segundo toque en la misma casilla: `GA300<hechizo>;<celda>`.
    await page.touchscreen.tap(target.x, target.y);
    await expect
      .poll(async () =>
        (await sent()).some(
          (l) => l.startsWith("GA300") && l.endsWith(`;${target.cell}`),
        ),
      )
      .toBe(true);
    await expect(card).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

test("sprint55: phone chat stays above the emulated system keyboard (C2)", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(IPHONE_FULL);
    const { page } = launched;
    await simulateSafeArea(page, IPHONE_SAFE);
    await still(page);
    await page.locator('[data-panel="chat"]').tap();
    const panel = page.locator('[data-hud="chat"] aside');
    await expect(panel).toBeVisible();
    await expectCrystal(panel);
    const field = page.locator(
      '[data-hud="chat"] input[type="text"], [data-hud="chat"] input:not([type])',
    );
    await field.first().tap();

    // Teclado del sistema emulado: el área visible baja a 170 de alto (Chromium no lo simula).
    const visible = 170;
    await page.evaluate((h) => {
      const vv = window.visualViewport;
      if (vv === null) throw new Error("sin visualViewport");
      Object.defineProperty(vv, "height", { configurable: true, get: () => h });
      Object.defineProperty(vv, "offsetTop", {
        configurable: true,
        get: () => 0,
      });
      vv.dispatchEvent(new Event("resize"));
    }, visible);
    await expect(panel).toHaveAttribute("data-keyboard", "open");
    await expect(page.locator("html")).toHaveAttribute("data-keyboard", "open");
    const input = await box(field.first());
    expect(input.y).toBeGreaterThanOrEqual(0);
    expect(input.y + input.height).toBeLessThanOrEqual(visible);
    const send = await box(
      page.locator('[data-hud="chat"] [data-part="send"]'),
    );
    expect(send.y + send.height).toBeLessThanOrEqual(visible);
    await field.first().fill("Hola desde el móvil");
    await expect(field.first()).toBeInViewport();
    await reportShot(page, "c2-iphone-chat-teclado", "sprint-55");

    // Al cerrar el teclado el panel vuelve a su sitio.
    await page.evaluate(() => {
      const vv = window.visualViewport;
      if (vv === null) return;
      Object.defineProperty(vv, "height", {
        configurable: true,
        get: () => window.innerHeight,
      });
      vv.dispatchEvent(new Event("resize"));
    });
    await expect(panel).not.toHaveAttribute("data-keyboard", "open");
  } finally {
    await closeApp(launched);
  }
});
