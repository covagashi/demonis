/**
 * Captura de la ventana de diálogo con PNJ (sprint 22, T6) montada sobre el mundo en modo réplica,
 * sin servidor. Mismo reloj congelado y misma ventana de 1280×800 que `hud.spec.ts`.
 *
 * Escenario compuesto: `fixtures/scenarios/sprint21-character.jsonl` (una sesión, con su PNJ `-1`
 * en el mapa) más las líneas `DCK` y `DQ` que `fixtures/golden/heroes/quest-sync.jsonl` captura de
 * Demonis. Los goldens de `fixtures/golden/dialog/` aún no están en main, así que la pregunta y las
 * respuestas son las de Kelog Korflex (pregunta 25, respuestas 363, 365 y 364 del lang) y el PNJ
 * del mapa pasa a la plantilla 51 (Kelog Korflex) para que nombre y texto coincidan con la maqueta
 * aprobada v11. El retrato sale del `gfx` del actor del escenario.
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
/** Última marca de tiempo del escenario que entra en la captura (antes de «2469», t 7730). */
const REPLAY_CUT_T = 5000;

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

/** `GM|+364;1;0;-1;875;-4;...`: el PNJ `-1` del escenario, con la plantilla de Kelog Korflex. */
const NPC_LINE = /^(GM\|\+364;1;0;-1;)875(;-4;)/;
const DIALOG_LINES = ["DCK-1", "DQ25|363;365;364"];

function dialogVariant(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s22-dialog-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    // Se corta tras el primer objeto creado (t 4216, «610»): las líneas siguientes llegan con el
    // reloj real del modo réplica y harían la captura distinta de una ejecución a otra.
    if (record.t > REPLAY_CUT_T) break;
    if (record.dir === "in" && NPC_LINE.test(record.line)) {
      out.push(
        JSON.stringify({
          ...record,
          line: record.line.replace(
            NPC_LINE,
            (_m, a: string, b: string) => `${a}51${b}`,
          ),
        }),
      );
      continue;
    }
    out.push(raw);
    // Tras `GDD` (fin de la carga del mapa) el diálogo ya puede abrirse.
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of DIALOG_LINES) {
        out.push(JSON.stringify({ ...record, line }));
      }
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "dialog.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s22-dialog-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${dialogVariant()}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK) },
  );
  await expect(async () => {
    await launched.page.setViewportSize({ width: 1280, height: 800 });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  // Sin animación: el texto del PNJ aparece entero y el bocadillo no se mueve.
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

test("sprint22: npc dialog", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const dialog = page.getByRole("dialog", { name: "Kelog Korflex" });
    await expect(dialog).toBeVisible({ timeout: 15000 });
    await expect(
      dialog.getByText(/famoso panadero de Amakna.\s+Si te interesa/),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: /Informarse sobre los panes/ }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", {
        name: /Informarse sobre el oficio de Panadero/,
      }),
    ).toBeVisible();
    // La réplica acaba con el objeto 610 (t 4216, en tiempo real): sin esperarlo, la captura
    // depende de lo rápido que se dibuje el mundo (en el navegador, antes de que llegue).
    await expect(page.getByText(/objeto 610/)).toBeVisible({ timeout: 15000 });
    await still(page);
    await expect(page).toHaveScreenshot("sprint22-dialog.png", shot);
  } finally {
    await closeApp(launched);
  }
});
