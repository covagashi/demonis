/**
 * Capturas de los paneles Ficha (Características) y Hechizos (sprint 21, T7) montados sobre el
 * mundo en modo réplica, sin servidor. Mismo reloj congelado y misma ventana de 1280×800 que
 * `hud.spec.ts`.
 *
 * ESCENARIO PROVISIONAL: `fixtures/scenarios/sprint21-character.jsonl` (grabado por otra tarea) aún
 * no estaba en main al escribir esto. Se parte de `hud-world.jsonl` y se sustituyen, solo en el
 * test, la línea `ASK` (nivel 87, nombre) y las líneas de servidor `As` y `SL` por las de la
 * maqueta aprobada (Yopuka nivel 87). Para pasar al escenario real basta cambiar `scenario` y
 * quitar `characterVariant()`.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenario = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios/hud-world.jsonl",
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

/** 42 bloques de `As` en el orden de `Player.java:2911-2912`; el resto, a cero. */
function asLine(): string {
  const blocks: Record<number, string> = {
    111: "6,3,0,0,9",
    128: "3,1,0,0,4",
    118: "200,264,0,0,464",
    125: "105,481,0,0,586",
    124: "0,65,0,0,65",
    117: "0,1,0,0,1",
    182: "1,0,0,0,1",
    112: "0,30,0,0,30",
    138: "0,12,0,0,12",
    115: "0,5,0,0,5",
    214: "0,10,0,0,10",
    244: "0,3,0,0,3",
    210: "0,20,0,0,20",
    240: "0,6,0,0,6",
    213: "0,-5,0,0,-5",
    211: "0,8,0,0,8",
    242: "0,2,0,0,2",
  };
  const order = [
    111, 128, 118, 125, 124, 123, 119, 126, 117, 182, 112, 142, 165, 138, 178,
    225, 226, 220, 115, 122, 160, 161, 244, 214, 264, 254, 240, 210, 260, 250,
    241, 211, 261, 251, 242, 212, 262, 252, 243, 213, 263, 253,
  ];
  const list = order.map((id) => blocks[id] ?? "0,0,0,0,0").join("|");
  return `As2154330,1948000,2300000|84436|25|5|0~0,0,0,0,0,0|1048,1071|7466,10000|640|105|${list}|`;
}

/** Hechizos del Yopuka de la maqueta v9: id~nivel~posición (hex) o `_`. */
const SL =
  "SL141~2~1;142~5~2;143~4~_;144~3~_;145~3~4;146~6~5;147~5~6;148~2~_;154~1~_;150~3~7;158~1~_";

/** `hud-world.jsonl` con el personaje de la maqueta (nivel 87) y su ficha y hechizos. */
function characterVariant(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s21-"));
  temps.push(dir);
  const text = readFileSync(scenario, "utf8")
    .split("\n")
    .filter((raw) => raw.trim() !== "")
    .map((raw) => {
      const record = JSON.parse(raw) as { dir: string; line: string };
      if (record.dir !== "in") return raw;
      if (record.line.startsWith("ASK|"))
        record.line = record.line.replace("|Dcuno|1|8|", "|Aldebrand|87|8|");
      else if (record.line.startsWith("As")) record.line = asLine();
      else if (record.line.startsWith("SL")) record.line = SL;
      return JSON.stringify(record);
    })
    .join("\n");
  const file = join(dir, "character.jsonl");
  writeFileSync(file, `${text}\n`, "utf8");
  return file;
}

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s21-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${characterVariant()}`, `--dc-user-data=${userData}`],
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
  await expect(launched.page.getByText("Navigation")).toBeVisible({
    timeout: 15000,
  });
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

test("sprint21: characteristics panel", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await page.locator('[data-panel="character"]').click();
    const dialog = page.getByRole("dialog", { name: "Ficha" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Aldebrand")).toBeVisible();
    await expect(
      dialog.getByText("Yopuka · nivel 87 · sin alineación"),
    ).toBeVisible();
    await expect(dialog.getByText("Capital para repartir")).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint21-characteristics.png", shot);
    // Mayús + clic en «+» de Fuerza (base 200, tramo de 3): vista previa del reparto.
    await dialog
      .getByRole("button", { name: /^Subir Fuerza/ })
      .click({ modifiers: ["Shift"] });
    await expect(
      dialog.getByText("Gastarás 3 de capital para +1"),
    ).toBeVisible();
    // La pestaña «Resistencias» lista los elementos.
    await dialog.getByRole("tab", { name: "Resistencias" }).click();
    await expect(dialog.getByText("Neutral")).toBeVisible();
  } finally {
    await closeApp(launched);
  }
});

test("sprint21: spells panel", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    await page.locator('[data-panel="spells"]').click();
    const dialog = page.getByRole("dialog", { name: "Hechizos" });
    await expect(dialog).toBeVisible();
    // Se abre con el primer hechizo aprendido (Presión, nivel 2): «Subir a nivel 3» cuesta 2.
    await expect(
      dialog.getByRole("heading", { name: "Presión" }),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Subir a nivel 3" }),
    ).not.toHaveAttribute("aria-disabled", "true");
    await still(page);
    await expect(page).toHaveScreenshot("sprint21-spells.png", shot);
    // Concentración (158) está en nivel 1: «Subir a nivel 2» cuesta 1 punto de hechizo.
    await dialog.getByRole("option", { name: /Concentración/ }).click();
    await expect(
      dialog.getByRole("button", { name: "Subir a nivel 2" }),
    ).not.toHaveAttribute("aria-disabled", "true");
    await expect(dialog.getByText("Cuesta 1 punto de hechizo")).toBeVisible();
  } finally {
    await closeApp(launched);
  }
});
