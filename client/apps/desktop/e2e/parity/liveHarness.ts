/**
 * Ayudas de las capturas en vivo del sprint 33 (T2): entrada con las cuentas de test contra el
 * Docker de `server/`, ventana de 1280x800, teletransporte con la consola admin y guardado de la
 * captura en `fixtures/visual/parity/live/<id>.png`. No son pruebas de regresión: no hay
 * `toHaveScreenshot`.
 */

import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, type Page } from "@playwright/test";

import type { ElectronLaunched } from "../harness";

const here = dirname(fileURLToPath(import.meta.url));
export const LIVE_DIR = resolve(
  here,
  "../../../../fixtures/visual/parity/live",
);
export const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";
const SHELL = "[data-active-session]";

export async function waitPhase(
  page: Page,
  phase: string,
  timeout = 30_000,
): Promise<void> {
  await expect(page.locator(SHELL)).toHaveAttribute("data-phase", phase, {
    timeout,
  });
}

/** Ventana de contenido de 1280x800 (reintenta: el gestor de ventanas tarda en aplicarlo). */
export async function size1280(launched: ElectronLaunched): Promise<void> {
  await expect(async () => {
    await launched.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1280, 800);
    });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 15_000 });
}

export async function fillLogin(page: Page, account: string): Promise<void> {
  await waitPhase(page, "idle", 20_000);
  await page.getByRole("textbox", { name: "Cuenta" }).fill(account);
  await page.getByRole("textbox", { name: "Contraseña" }).fill(PASSWORD);
}

/** Hasta la lista de personajes (`charPick`). */
export async function toCharPick(page: Page, account: string): Promise<void> {
  await fillLogin(page, account);
  await page.getByRole("button", { name: "Conectar" }).click();
  await waitPhase(page, "serverPick", 20_000);
  await page.getByRole("button", { name: "Jugar" }).click();
  await waitPhase(page, "charPick", 20_000);
}

export async function enterWorld(
  page: Page,
  account: string,
  character: string,
): Promise<void> {
  await toCharPick(page, account);
  await page.getByRole("radio", { name: new RegExp(character) }).dblclick();
  await waitPhase(page, "world", 40_000);
  await page.waitForFunction(() => window.__dcTest !== undefined, undefined, {
    timeout: 40_000,
  });
}

export async function act(
  page: Page,
  intent: Record<string, unknown>,
  id = "h1",
): Promise<string> {
  return page.evaluate(
    ({ id, intent }) =>
      window.__dcHeroes?.act(id, intent as never) ?? "sin ganchos",
    { id, intent },
  );
}

export async function info(page: Page, id = "h1") {
  return page.evaluate((i) => window.__dcHeroes?.sessionInfo(i) ?? null, id);
}

/** `TP <mapa> <celda>` por la consola admin y espera a estar en el mapa nuevo con el mapa dibujado. */
export async function teleport(
  page: Page,
  mapId: number,
  cell: number,
): Promise<void> {
  const res = await act(page, {
    type: "adminCommand",
    command: `TP ${mapId} ${cell}`,
  });
  expect(res).toBe("ok");
  await expect
    .poll(async () => (await info(page))?.mapId, { timeout: 30_000 })
    .toBe(mapId);
  await settle(page);
}

export async function settle(page: Page, ms = 1500): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(ms);
}

export async function saveShot(page: Page, id: string): Promise<void> {
  mkdirSync(LIVE_DIR, { recursive: true });
  await page.screenshot({ path: join(LIVE_DIR, `${id}.png`) });
}
