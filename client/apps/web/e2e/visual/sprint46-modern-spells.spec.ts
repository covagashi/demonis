/**
 * Ventana de Hechizos de un Zobal y de un Tymador en español (sprint 46): nombres, descripción y
 * efectos salen de `demonis/modern/spells.json` ya traducido por la etapa `demonis-modern-spells`
 * (`tools/pipeline/i18n/demonis-modern.es.json`). Réplica de `hud-world.jsonl` sin servidor, como
 * `sprint21-character-panels.spec.ts`: se cambian la clase del `ASK` (22 Zobal, 21 Tymador) y la
 * lista `SL` por hechizos del catálogo moderno (ids «legacy» 22001..., 21001...).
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

/** Clase, `SL` (id~nivel~posición) y primer hechizo de cada personaje. */
const CASES = [
  {
    name: "zobal",
    classId: 22,
    sl: "SL22001~2~1;22003~1~2;22005~1~3;22007~1~_;22009~1~_",
    first: "Brincadeira",
  },
  {
    name: "tymador",
    classId: 21,
    sl: "SL21001~2~1;21003~1~2;21005~1~3;21007~1~_;21009~1~_",
    first: "Explobomba",
  },
] as const;

function variant(classId: number, sl: string): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s46-"));
  temps.push(dir);
  const text = readFileSync(scenario, "utf8")
    .split("\n")
    .filter((raw) => raw.trim() !== "")
    .map((raw) => {
      const record = JSON.parse(raw) as { dir: string; line: string };
      if (record.dir !== "in") return raw;
      if (record.line.startsWith("ASK|"))
        record.line = record.line.replace(
          "|Dcuno|1|8|",
          `|Aldebrand|87|${classId}|`,
        );
      else if (record.line.startsWith("SL")) record.line = sl;
      return JSON.stringify(record);
    })
    .join("\n");
  const file = join(dir, "character.jsonl");
  writeFileSync(file, `${text}\n`, "utf8");
  return file;
}

async function open(classId: number, sl: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s46-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${variant(classId, sl)}`, `--dc-user-data=${userData}`],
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
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

for (const c of CASES) {
  test(`sprint46: ${c.name} spells in Spanish`, async () => {
    test.setTimeout(120_000);
    let launched: Launched | undefined;
    try {
      launched = await open(c.classId, c.sl);
      const { page } = launched;
      await page.locator('[data-panel="spells"]').click();
      const dialog = page.getByRole("dialog", { name: "Hechizos" });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole("heading", { name: c.first })).toBeVisible({
        timeout: 15000,
      });
      await still(page);
      await expect(page).toHaveScreenshot(
        `sprint46-${c.name}-spells.png`,
        shot,
      );
    } finally {
      await closeApp(launched);
    }
  });
}
