/**
 * Captura del panel Oficios (sprint 21, T8) montado sobre el mundo en modo réplica, sin servidor.
 * Mismo reloj congelado y misma ventana de 1280×800 que `hud.spec.ts`.
 *
 * Escenario: `fixtures/scenarios/sprint21-character.jsonl` (Demonis da los 33 oficios a nivel 1).
 * Solo en el test se sustituyen las líneas `JS`, `JX` y `JO` por las de la maqueta aprobada v12
 * (Minero 64, Forjador de Espadas 58 y Forjamago de Espadas 12) y se añade madera al inventario
 * para que algunas recetas salgan con todos sus ingredientes.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/sprint21-character.jsonl",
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

/**
 * Tres oficios de la maqueta: recolección (24), recetas (11) y una especialización (44). El `JS` del
 * Minero 64 es el que da el servidor (`job/JobConstant.java:243-440`: mínimo 1, máximo con
 * `nivel / 5`, tiempo `(12000 - nivel × 100) / 2` ms y probabilidad 79 % de `getChanceForMaxCase`).
 */
const JOB_LINES = [
  "JS|24;29~1~2~0~2800,55~1~4~0~2800,162~1~4~0~2800,56~1~6~0~2800,28~1~8~0~2800,26~1~10~0~2800,25~1~12~0~2800,24~1~14~0~2800,32~6~0~0~79|11;20~5~0~0~74|44;113~3~0~0~12",
  "JX|24;64;120175;122507;125671;|11;58;94175;94686;95937;|44;12;5800;6000;6900;",
  "JO0|0|0",
  "JO1|0|0",
  "JO2|0|0",
  // Madera de fresno (303 = 0x12f) y de castaño (473 = 0x1d9) para las recetas de espadas.
  "OAKO9a001~12f~14~~~100;",
  "OAKO9a002~1d9~14~~~100;",
];

function isJobLine(line: string): boolean {
  return /^J[SXON]/.test(line);
}

/** El escenario real con los oficios de la maqueta en lugar de los 33 oficios a nivel 1. */
function jobsVariant(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s21-jobs-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as {
      t: number;
      dir: string;
      line: string;
    };
    if (record.dir === "in" && isJobLine(record.line)) {
      if (inserted) continue;
      inserted = true;
      for (const line of JOB_LINES) {
        out.push(JSON.stringify({ ...record, line }));
      }
      continue;
    }
    out.push(raw);
  }
  const file = join(dir, "jobs.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s21-jobs-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${jobsVariant()}`, `--dc-user-data=${userData}`],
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
  await expect(launched.page.getByText("Incarnam (Picos Rocosos)")).toBeVisible(
    {
      timeout: 15000,
    },
  );
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint21: jobs panel", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    // Oficios vive ahora en el menú «+» (sprint 54, T4).
    await page.locator('[data-panel="plus"]').click();
    await page.locator('[data-panel="jobs"]').click();
    const dialog = page.getByRole("dialog", { name: "Oficios" });
    await expect(dialog).toBeVisible();
    // Se abre con el oficio de más nivel: el Minero, en la pestaña Recolección.
    await expect(dialog.getByRole("heading", { name: /Minero/ })).toBeVisible();
    await expect(dialog.getByText("6 casillas en el taller")).toBeVisible();
    await expect(dialog.getByText("Piedra de cobre")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint21-jobs.png", shot);
    // El Forjador de Espadas abre en Recetas, sin botón para ir al taller (como en el Flash).
    await dialog.locator('[data-job="11"]').click();
    await expect(
      dialog.getByRole("heading", { name: /Forjador de Espadas/ }),
    ).toBeVisible();
    await expect(dialog.getByText("5 casillas en el taller")).toBeVisible();
    await expect(
      dialog.getByRole("checkbox", { name: "Solo hasta 5 casillas" }),
    ).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint21-jobs-recipes.png", shot);
    // Habilidades: opciones de artesano público.
    await dialog.getByRole("tab", { name: /Habilidades/ }).click();
    await expect(
      dialog.getByText("Opciones de artesano público"),
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Guardar" })).toBeVisible();
  } finally {
    await closeApp(launched);
  }
});
