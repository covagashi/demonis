/**
 * Capturas del taller de forjamagia moderno (sprint 26, T6) sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint25-hdv.spec.ts`.
 *
 * Escenario `fixtures/scenarios/sprint26-fm.jsonl` (T4): oficio a nivel 10, `ECK3|3;164` y `ready`
 * de `golden/fm/open.jsonl` hacia 1,2 s; el `confirmed` SC con Runa Cha (`seq` 1) a los 20 s; los
 * `confirmed` SN y EC con Runa Pa Cha (`seq` 2 y 3) a los 40 s; un `uncertain` a los 70 s. El
 * reducer acepta cada `confirmed` por su `seq` y la réplica no espera a los envíos del cliente, así
 * que la prueba solo elige objeto y runa y pulsa los botones en el hueco de cada captura:
 *
 * 1. `ready` (antes de 20 s): cinturón y Runa Cha elegidos, su fila resaltada.
 * 2. `series` (entre 20 y 40 s): tras el SC, Runa Pa Cha y «Fusionar todo»; el intento queda en
 *    vuelo (`seq` 2) con «Detener (0)» y el indicador en «Fusionar una vez». Con el reloj congelado
 *    el conductor nunca llega al reenvío ni al tiempo de espera.
 * 3. `history` (tras 40,4 s): el SN cuenta 1 y el conductor lanza el `seq` 3; el EC agota la runa y
 *    la serie para con «Runa agotada». Historial con tres tarjetas, la más reciente arriba.
 * 4. `uncertain` (70 s): velo sobre el centro con el aviso y solo «Cerrar».
 *
 * T7: segunda prueba, `sprint26-fm-native`: «Componentes especiales» pasa a `phase: "native"`, se
 * ve el taller del sprint 24 con «Taller moderno» en su pie y la ventana moderna se oculta.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint26-fm.jsonl",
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

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s26-fm-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${scenario}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  await expect(async () => {
    await launched.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1280, 800);
    });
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
  await page.waitForTimeout(1500);
}

test("sprint26: modern fm ready, series, history and uncertain", async () => {
  test.setTimeout(180_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = page.getByRole("dialog", { name: "Forjamagia" });
    await expect(win).toBeVisible({ timeout: 15000 });
    const runes = win.getByTestId("fm-runes");
    const cha = runes.getByRole("button", { name: "Runa Cha, 3 disponibles" });
    await expect(cha).toBeVisible({ timeout: 15000 });

    // 1. Listo: cinturón y Runa Cha (antes del SC de los 20 s).
    await win
      .getByTestId("fm-equipment")
      .getByRole("button", { name: "Cintobermuda del Campesino" })
      .click();
    await cha.click();
    await expect(win.getByTestId("fm-row").first()).toBeVisible();
    await expect(
      win.getByRole("button", { name: "Fusionar una vez" }),
    ).not.toHaveAttribute("aria-disabled", "true");
    await still(page);
    await expect(page).toHaveScreenshot("sprint26-fm-ready.png", shot);

    // 2. Serie en marcha: tras el SC, Runa Pa Cha y «Fusionar todo».
    await expect(win.getByTestId("fm-history-entry")).toHaveCount(1, {
      timeout: 30000,
    });
    await runes
      .getByRole("button", { name: "Runa Pa Cha, 2 disponibles" })
      .click();
    await win.getByRole("button", { name: "Fusionar todo" }).click();
    await expect(
      win.getByRole("button", { name: "Detener (0)" }),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint26-fm-series.png", shot);

    // 3. Historial: SN y EC de la serie; la runa se agota y la serie para.
    await expect(win.getByTestId("fm-history-entry")).toHaveCount(3, {
      timeout: 40000,
    });
    await expect(win.getByTestId("fm-footer")).toHaveText(
      "Serie detenida · Runa agotada",
    );
    await still(page);
    await expect(page).toHaveScreenshot("sprint26-fm-history.png", shot);

    // 4. Resultado incierto: velo con el aviso y solo «Cerrar».
    const veil = win.getByRole("alertdialog", {
      name: "Resultado sin confirmar",
    });
    await expect(veil).toBeVisible({ timeout: 45000 });
    await still(page);
    await expect(page).toHaveScreenshot("sprint26-fm-uncertain.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint26: fm native phase shows craft with the modern button", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const fm = page.getByRole("dialog", { name: "Forjamagia" });
    const special = fm.getByRole("button", { name: "Componentes especiales" });
    // Con el `ready` (1,2 s) el botón se habilita; la captura se hace antes de los 20 s del SC.
    await expect(special).not.toHaveAttribute("aria-disabled", "true", {
      timeout: 15000,
    });
    await special.click();

    // T7: con `phase: "native"` solo se ve el taller del sprint 24, con «Taller moderno» a la
    // izquierda de «Fabricar»; la moderna desaparece.
    const craft = page.getByRole("dialog", { name: /^Taller/u });
    await expect(craft).toBeVisible({ timeout: 10000 });
    await expect(fm).toHaveCount(0);
    const modern = craft.getByRole("button", { name: "Taller moderno" });
    await expect(modern).toBeVisible();
    await expect(modern).not.toHaveAttribute("aria-disabled", "true");
    await expect(craft.getByRole("button", { name: "Fabricar" })).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint26-fm-native.png", shot);
    // La vuelta («Taller moderno» -> `fmToModern`) no se prueba aquí: con el reloj congelado el
    // reducer la rechaza por `tooFast` (menos de 250 ms desde el último `S`); la cubre
    // `fmCraftHosts.test.tsx`.
  } finally {
    await closeApp(launched);
  }
});
