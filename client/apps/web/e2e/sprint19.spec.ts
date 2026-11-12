/**
 * Sprint 19, T7: cambio de héroe por atajo contra Demonis local (Docker de `server/`), sin tráfico
 * de red.
 *
 * La app entra con `dctest1` (`Dcuno`, la principal) por la interfaz del sprint 15. El test activa
 * el modo y añade y conecta `dctest2` (`Dcdos`) con `window.__dcHeroes` (solo en modo de pruebas,
 * `heroes/testHooks.ts`; así la contraseña no pasa por `safeStorage`); el lanzador de T5 la lleva
 * sola al mundo en segundo plano. Después usa el teclado: `Alt+Right` pasa a `h2`, `Alt+Up` vuelve
 * a `h1` y `Alt+2` con el foco en el chat vuelve a `h2`. Por último, el panel Héroes montado en la
 * app: se abre con el entrada «Héroes» del menú «+» y con `Alt+H`, enseña las dos tarjetas, «Ver»
 * cambia de héroe y `Ctrl+clic` en el retrato también, sin que el clic llegue al mundo de debajo.
 * En cada cambio, el contador de `Transport.send` por sesión no se mueve y se anota el tiempo de
 * `showSession`.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, requireAssets } from "./worldHarness";

const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";

async function sizeWindow(launched: Launched): Promise<void> {
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
}

const sendCounts = (page: Page): Promise<Record<string, number>> =>
  page.evaluate(() => window.__dcHeroes?.sendCounts() ?? {});

/** Espera a que ninguna sesión mande nada durante `quietMs` y devuelve los contadores. */
async function quietCounts(
  page: Page,
  quietMs = 1500,
): Promise<Record<string, number>> {
  let last = JSON.stringify(await sendCounts(page));
  let since = Date.now();
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(250);
    const now = JSON.stringify(await sendCounts(page));
    if (now !== last) {
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= quietMs) {
      return JSON.parse(now) as Record<string, number>;
    }
  }
  throw new Error(`las sesiones no paran de mandar: ${last}`);
}

/** Tiempo de la última `showSession` (síncrona y hasta `sceneReady`). */
async function lastShow(
  page: Page,
  sessionId: string,
): Promise<{ ms: number; readyMs: number }> {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const last = window.__dcHeroes?.showSession().last ?? null;
          return last === null || last.readyMs === null
            ? null
            : `${last.sessionId}`;
        }),
      { timeout: 15000 },
    )
    .toBe(sessionId);
  return page.evaluate(() => {
    const last = window.__dcHeroes?.showSession().last;
    return { ms: last?.ms ?? -1, readyMs: last?.readyMs ?? -1 };
  });
}

test("sprint19 switch hero", async () => {
  test.setTimeout(180_000);
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-sprint19-"));
  let launched: Launched | undefined;
  try {
    launched = await launchApp([`--dc-user-data=${userData}`], {
      NODE_ENV: "test",
    });
    const { page } = launched;
    await sizeWindow(launched);

    // Principal: login a mano como en el sprint 15.
    const shell = page.locator("[data-active-session]");
    await expect(shell).toHaveAttribute("data-phase", "idle");
    await expect(shell).toHaveAttribute("data-active-session", "h1");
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
    // Sprint 54: el nombre del héroe activo sale en la ficha rápida del retrato, al pasar el ratón.
    const heroName = async (name: string) => {
      await page.mouse.move(640, 400);
      await page.locator('[data-part="face"]').hover();
      await expect(page.locator('[data-part="quick-sheet"]')).toContainText(
        name,
      );
      await page.mouse.move(640, 400);
    };
    await heroName("Dcuno");

    // Héroes sin panel: activar, añadir `dctest2` y conectarla en segundo plano.
    await page.waitForFunction(() => window.__dcHeroes !== undefined);
    const id = await page.evaluate((password) => {
      const heroes = window.__dcHeroes;
      if (heroes === undefined) throw new Error("sin __dcHeroes");
      heroes.enable();
      return heroes.addAccount("dctest2", password);
    }, PASSWORD);
    expect(id).toBe("h2");
    const connected = await page.evaluate(
      (sessionId) => window.__dcHeroes?.connect(sessionId, true),
      id,
    );
    expect(connected).toBe("ok");
    await expect
      .poll(
        () =>
          page.evaluate(() =>
            (window.__dcHeroes?.snapshot().sessions ?? []).map(
              (s) => `${s.id}:${s.state}:${s.character?.map ?? ""}`,
            ),
          ),
        { timeout: 40000 },
      )
      .toEqual([
        expect.stringMatching(/^h1:world:\d+$/),
        expect.stringMatching(/^h2:world:\d+$/),
      ]);
    // Sigue viéndose la principal.
    await expect(shell).toHaveAttribute("data-active-session", "h1");

    // Alt+Right: a `h2` sin mandar nada.
    let before = await quietCounts(page);
    await page.keyboard.press("Alt+ArrowRight");
    await expect(shell).toHaveAttribute("data-active-session", "h2");
    await heroName("Dcdos");
    await expectMapDrawn(page);
    const toH2 = await lastShow(page, "h2");
    expect(await sendCounts(page)).toEqual(before);
    console.log(
      `[s19] showSession h2: ${toH2.ms.toFixed(1)} ms; escena lista en ${toH2.readyMs.toFixed(1)} ms`,
    );
    expect(toH2.ms).toBeLessThan(100);

    // Alt+Up: el último consultado (`h1`).
    before = await quietCounts(page);
    await page.keyboard.press("Alt+ArrowUp");
    await expect(shell).toHaveAttribute("data-active-session", "h1");
    await heroName("Dcuno");
    await expectMapDrawn(page);
    const toH1 = await lastShow(page, "h1");
    expect(await sendCounts(page)).toEqual(before);
    console.log(
      `[s19] showSession h1: ${toH1.ms.toFixed(1)} ms; escena lista en ${toH1.readyMs.toFixed(1)} ms`,
    );
    expect(toH1.ms).toBeLessThan(100);

    // Alt+2 con el foco en el chat: también cambia y no escribe en el chat.
    // El chat empieza plegado (sprint 54): se abre con el botón de la columna.
    await page.getByRole("button", { name: "Chat" }).click();
    const chat = page.getByRole("textbox", { name: "Mensaje" });
    await chat.click();
    await expect(chat).toBeFocused();
    before = await quietCounts(page);
    await page.keyboard.press("Alt+2");
    await expect(shell).toHaveAttribute("data-active-session", "h2");
    await heroName("Dcdos");
    expect(await sendCounts(page)).toEqual(before);
    // El foco va al mundo, sin clics simulados.
    expect(
      await page.evaluate(
        () =>
          document.activeElement?.classList.contains("world-canvas") ?? false,
      ),
    ).toBe(true);
    expect(await chat.inputValue()).toBe("");

    // Panel Héroes: entrada «Héroes» del menú «+».
    const panel = page.locator("[data-heroes-panel]");
    // Sprint 54: «Héroes» vive en el menú «+» (con `data-pressed` mientras el panel está abierto).
    const plusButton = page.getByRole("button", { name: "Más funciones" });
    const heroesItem = page
      .getByRole("menu", { name: "Más funciones" })
      .getByRole("menuitem", { name: "Héroes" });
    await expect(panel).toHaveCount(0);
    await plusButton.click();
    await expect(heroesItem).not.toHaveAttribute("data-pressed");
    await heroesItem.click();
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute("data-enabled", "true");
    const cards = panel.locator("[data-hero-card]");
    await expect(cards).toHaveCount(2);
    const card1 = panel.locator('[data-hero-card="h1"]');
    const card2 = panel.locator('[data-hero-card="h2"]');
    await expect(card1).toContainText("Dcuno");
    await expect(card1).toContainText("Cuenta principal");
    await expect(card2).toContainText("Dcdos");
    await expect(card2).toHaveAttribute("data-active", "true");
    await expect(card1).toHaveAttribute("data-state", "world");
    await expect(card2).toHaveAttribute("data-state", "world");

    // «Ver» en la principal: cambia sin tráfico.
    before = await quietCounts(page);
    await card1.getByRole("button", { name: "Ver", exact: true }).click();
    await expect(shell).toHaveAttribute("data-active-session", "h1");
    await heroName("Dcuno");
    await expect(card1).toHaveAttribute("data-active", "true");
    await expectMapDrawn(page);
    const viewH1 = await lastShow(page, "h1");
    expect(await sendCounts(page)).toEqual(before);
    console.log(
      `[s19] Ver h1: ${viewH1.ms.toFixed(1)} ms; escena lista en ${viewH1.readyMs.toFixed(1)} ms`,
    );

    // Ctrl+clic en el retrato de `h2`: cambia y el clic no llega al mundo (sin `GA001`).
    before = await quietCounts(page);
    await card2
      .getByRole("button", { name: /^Retrato de / })
      .click({ modifiers: ["Control"] });
    await expect(shell).toHaveAttribute("data-active-session", "h2");
    await heroName("Dcdos");
    await lastShow(page, "h2");
    expect(await quietCounts(page)).toEqual(before);

    // Alt+H cierra y vuelve a abrir; Esc cierra; el botón refleja el estado.
    await page.keyboard.press("Alt+h");
    await expect(panel).toHaveCount(0);
    await plusButton.click();
    await expect(heroesItem).not.toHaveAttribute("data-pressed");
    await plusButton.click();
    await page.keyboard.press("Alt+h");
    await expect(panel).toBeVisible();
    await expect(panel.locator("[data-hero-card]")).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
  } finally {
    await closeApp(launched);
    rmSync(userData, { recursive: true, force: true });
  }
});
