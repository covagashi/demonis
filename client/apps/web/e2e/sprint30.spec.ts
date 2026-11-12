/**
 * Sprint 30, T10: flujos reales de audio, ajustes, atajos e idioma.
 *
 * Los casos 1, 2, 3 y 5 corren en modo réplica (sin servidor) con una carpeta de datos temporal
 * (`--dc-user-data`); el 1 reinicia la app con la misma carpeta. El caso 4 usa el Docker de
 * `server/` con `dctest1` (principal, `Dcuno`) y `dctest2` (`Dcdos`, héroe `h2`) como el sprint 19;
 * como las dos cuentas empiezan en el mismo mapa (10298, sin música ni ambiente), el test las
 * teletransporta con `TP` por la consola admin (como el sprint 20): `Dcuno` a 7411 (música 115,
 * ambiente 1) y `Dcdos` a 8618 (sin música, ambiente 3), y al terminar las devuelve a su sitio.
 * `stats()` del `AudioManager` sale de `window.__dcAudio` (solo con `NODE_ENV=test`).
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, requireAssets } from "./worldHarness";

const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";
const scenario = resolve(
  import.meta.dirname,
  "../../../fixtures/scenarios/sprint29-frigost.jsonl",
);
const CLOCK = 1_000_000;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-sprint30-"));
  temps.push(dir);
  return dir;
}

async function sizeWindow(launched: Launched): Promise<void> {
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
}

/** App en modo réplica con la carpeta de datos dada. */
async function openReplay(userData: string): Promise<Launched> {
  requireAssets();
  const launched = await launchApp(
    [`--replay=${scenario}`, `--dc-user-data=${userData}`],
    { NODE_ENV: "test", DC_TEST_CLOCK: String(CLOCK) },
  );
  await sizeWindow(launched);
  await expectMapDrawn(launched.page);
  return launched;
}

/** Abre «Opciones» con el atajo `O` (mundo enfocado) y devuelve la ventana. */
async function openOptions(page: Page, name = "Opciones") {
  await page.locator("canvas").first().focus();
  await page.keyboard.press("o");
  const win = page.getByRole("dialog", { name });
  await expect(win).toBeVisible({ timeout: 15000 });
  return win;
}

const inventory = (page: Page) =>
  page.getByRole("dialog", { name: "Inventario" });

/** Foco en el mundo sin clics que muevan al personaje. */
async function focusWorld(page: Page): Promise<void> {
  await page.evaluate(() => {
    (document.querySelector(".world-canvas") as HTMLElement | null)?.focus();
  });
}

test("sprint30: music volume survives a restart", async () => {
  test.setTimeout(180_000);
  const userData = tempDir();
  let launched: Launched | undefined;
  try {
    launched = await openReplay(userData);
    let win = await openOptions(launched.page);
    await win.getByRole("tab", { name: "Sonido" }).click();
    const slider = win.getByRole("slider", { name: "Música" });
    await slider.focus();
    await slider.press("Home");
    for (let i = 0; i < 10; i++) await slider.press("ArrowRight");
    await expect(slider).toHaveValue("10");
    await expect(win.locator("output").nth(1)).toHaveText("10");
    // Deja que el almacén escriba antes de cerrar.
    await launched.page.waitForTimeout(1500);
    await closeApp(launched);
    launched = undefined;

    launched = await openReplay(userData);
    win = await openOptions(launched.page);
    await win.getByRole("tab", { name: "Sonido" }).click();
    await expect(win.getByRole("slider", { name: "Música" })).toHaveValue("10");
  } finally {
    await closeApp(launched);
  }
});

test("sprint30: I opens the inventory, in chat it types an i", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await openReplay(tempDir());
    const { page } = launched;
    await focusWorld(page);
    await expect(inventory(page)).toHaveCount(0);
    await page.keyboard.press("i");
    await expect(inventory(page)).toBeVisible();
    await page.keyboard.press("i");
    await expect(inventory(page)).toHaveCount(0);

    // El chat empieza plegado (sprint 54): se abre con el botón de la columna.
    await page.getByRole("button", { name: "Chat" }).click();
    const chat = page.getByRole("textbox", { name: "Mensaje" });
    await chat.click();
    await expect(chat).toBeFocused();
    await page.keyboard.press("i");
    await expect(chat).toHaveValue("i");
    await expect(inventory(page)).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

test("sprint30: openInventory reassigned to Shift+I", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await openReplay(tempDir());
    const { page } = launched;
    const win = await openOptions(page);
    await win.getByRole("tab", { name: "Atajos" }).click();
    await win.getByRole("button", { name: /^Inventario, Principal:/ }).click();
    await expect(
      win.getByRole("button", { name: /^Inventario, Principal: Pulsa/ }),
    ).toBeVisible();
    await page.keyboard.press("Shift+I");
    await expect(
      win.getByRole("button", { name: /^Inventario, Principal: Mayús/ }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(win).toHaveCount(0);

    await focusWorld(page);
    await page.keyboard.press("i");
    await page.waitForTimeout(500);
    await expect(inventory(page)).toHaveCount(0);
    await page.keyboard.press("Shift+I");
    await expect(inventory(page)).toBeVisible();
  } finally {
    await closeApp(launched);
  }
});

test("sprint30: language switches to French without restart", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await openReplay(tempDir());
    const { page } = launched;
    // Dato de juego del lang (clase 8 de Dcuno): «Yopuka» en es, «Iop» en fr.
    // Sprint 54: la clase sale en la ficha rápida del retrato, al pasar el ratón.
    const face = page.locator('[data-part="face"]');
    const sheet = page.locator('[data-part="quick-sheet"]');
    await face.hover();
    await expect(sheet.getByText(/^Yopuka · /)).toBeVisible({
      timeout: 30000,
    });
    await page.mouse.move(640, 400);
    const win = await openOptions(page);
    await expect(win.getByRole("tab", { name: "General" })).toBeVisible();
    await win.getByRole("combobox", { name: "Idioma" }).click();
    await page.getByRole("option", { name: "Français" }).click();
    await expect(page.getByRole("dialog", { name: "Options" })).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByRole("dialog", { name: "Opciones" })).toHaveCount(0);
    // La misma ventana, sin recargar: la sesión sigue en el mundo.
    await expectMapDrawn(page);
    // Los datos del juego también cambian de idioma sin reiniciar (`LangData` recargado).
    await face.hover();
    await expect(sheet.getByText(/^Iop · /)).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText(/^Yopuka · /)).toHaveCount(0);
  } finally {
    await closeApp(launched);
  }
});

interface AudioStatsLite {
  music: number | null;
  ambiance: number | null;
  primaryId: string;
  activeId: string;
}

const audioStats = (page: Page): Promise<AudioStatsLite> =>
  page.evaluate(() => {
    const stats = window.__dcAudio?.stats();
    if (stats === undefined) throw new Error("sin __dcAudio");
    return stats as unknown as AudioStatsLite;
  });

const act = (page: Page, id: string, intent: Record<string, unknown>) =>
  page.evaluate(
    ({ id, intent }) =>
      window.__dcHeroes?.act(id, intent as never) ?? "sin ganchos",
    { id, intent },
  );

const admin = async (page: Page, command: string): Promise<void> => {
  expect(await act(page, "h1", { type: "adminCommand", command })).toBe("ok");
};

const mapOf = (page: Page, id: string): Promise<number | null> =>
  page.evaluate(
    (sessionId) => window.__dcHeroes?.sessionInfo(sessionId)?.mapId ?? null,
    id,
  );

test("sprint30: music follows the primary, ambience the visible hero", async () => {
  test.setTimeout(240_000);
  requireAssets();
  const userData = tempDir();
  let launched: Launched | undefined;
  let moved = false;
  try {
    launched = await launchApp([`--dc-user-data=${userData}`], {
      NODE_ENV: "test",
    });
    const { page } = launched;
    await sizeWindow(launched);

    const shell = page.locator("[data-active-session]");
    await expect(shell).toHaveAttribute("data-phase", "idle");
    await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
    await page.getByRole("textbox", { name: "Contraseña" }).fill(PASSWORD);
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "serverPick", {
      timeout: 20000,
    });
    await page.getByRole("button", { name: "Jugar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "charPick", {
      timeout: 20000,
    });
    await page.getByRole("radio", { name: /Dcuno/ }).dblclick();
    await expect(shell).toHaveAttribute("data-phase", "world", {
      timeout: 30000,
    });
    await expectMapDrawn(page);

    await page.waitForFunction(
      () => window.__dcHeroes !== undefined && window.__dcAudio !== undefined,
    );
    const id = await page.evaluate((password) => {
      const heroes = window.__dcHeroes;
      if (heroes === undefined) throw new Error("sin __dcHeroes");
      heroes.enable();
      return heroes.addAccount("dctest2", password);
    }, PASSWORD);
    expect(id).toBe("h2");
    expect(
      await page.evaluate(
        (sessionId) => window.__dcHeroes?.connect(sessionId, true),
        id,
      ),
    ).toBe("ok");
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              (window.__dcHeroes?.snapshot().sessions ?? []).filter(
                (s) => s.state === "world",
              ).length,
          ),
        { timeout: 40000 },
      )
      .toBe(2);

    // Cada una a su mapa: 7411 (música 115, ambiente 1) y 8618 (música 0, ambiente 3).
    moved = true;
    await admin(page, "TP 7411 300 Dcuno");
    await admin(page, "TP 8618 300 Dcdos");
    await expect.poll(() => mapOf(page, "h1"), { timeout: 20000 }).toBe(7411);
    await expect.poll(() => mapOf(page, "h2"), { timeout: 20000 }).toBe(8618);

    // Principal visible: su música y su ambiente.
    await expect(shell).toHaveAttribute("data-active-session", "h1");
    await expect
      .poll(() => audioStats(page), { timeout: 15000 })
      .toMatchObject({
        music: 115,
        ambiance: 1,
        primaryId: "h1",
        activeId: "h1",
      });

    // `h2` visible: el ambiente de su mapa y la misma música.
    await page.keyboard.press("Alt+ArrowRight");
    await expect(shell).toHaveAttribute("data-active-session", "h2");
    await expect
      .poll(() => audioStats(page), { timeout: 15000 })
      .toMatchObject({
        music: 115,
        ambiance: 3,
        primaryId: "h1",
        activeId: "h2",
      });

    // Y de vuelta a la principal.
    await page.keyboard.press("Alt+ArrowUp");
    await expect(shell).toHaveAttribute("data-active-session", "h1");
    await expect
      .poll(() => audioStats(page), { timeout: 15000 })
      .toMatchObject({ music: 115, ambiance: 1, activeId: "h1" });
  } finally {
    if (launched !== undefined && moved) {
      try {
        await admin(launched.page, "TP 10298 314 Dcuno");
        await admin(launched.page, "TP 10298 314 Dcdos");
        await launched.page.waitForTimeout(1000);
      } catch {
        // la app ya no responde: el aviso queda en el informe
      }
    }
    await closeApp(launched);
  }
});
