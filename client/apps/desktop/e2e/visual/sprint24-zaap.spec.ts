/**
 * Captura de la ventana de zaap (sprint 24, T7) montada sobre el mundo en modo réplica, sin
 * servidor. Mismo reloj congelado y misma ventana de 1280×800 que `sprint23-friends.spec.ts`.
 *
 * Escenario compuesto: `fixtures/scenarios/sprint21-character.jsonl` cortado tras `GDD`, con un
 * `As` de 400 kamas (los destinos de 600, 740 y 780 salen en rojo) y un `WC` con el zaap de
 * Astrub guardado y el mapa actual (coste 0). Los costes siguen `10 × (|dx| + |dy| − 1)`.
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

/** `WC<mapa guardado>|<mapa>;<coste>|…`; 10298 es el mapa actual de la sesión. */
const ZAAP =
  "WC7411|10298;0|7411;250|7514;250|7438;320|6954;350|8000;600|2698;740|5542;780";

function variant(): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s24-zaap-"));
  temps.push(dir);
  const out: string[] = [];
  let as: string | undefined;
  let inserted = false;
  for (const raw of readFileSync(scenario, "utf8").split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { t: number; dir: string; line: string };
    out.push(raw);
    if (
      as === undefined &&
      record.dir === "in" &&
      record.line.startsWith("As")
    ) {
      as = record.line.replace(/^(As[^|]*\|)\d+/u, "$1400");
    }
    if (!inserted && record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of [as ?? "", ZAAP]) {
        if (line !== "") out.push(JSON.stringify({ ...record, line }));
      }
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "zaap.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s24-zaap-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant()}`, `--dc-user-data=${userData}`],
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

test("sprint24: zaap", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open();
    const { page } = launched;
    const win = page.getByRole("dialog", { name: "Zaap" });
    await expect(win).toBeVisible({ timeout: 15000 });
    await expect(win.getByTestId("zaap-row")).toHaveCount(8);
    await expect(win.getByText("Aquí")).toBeVisible();
    await win.getByRole("option", { name: /Campos de Astrub/u }).click();
    await still(page);
    await expect(page).toHaveScreenshot("sprint24-zaap.png", shot);
  } finally {
    await closeApp(launched);
  }
});
