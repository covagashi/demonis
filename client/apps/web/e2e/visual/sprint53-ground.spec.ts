/**
 * Captura del sprint 53 (T2, H25): objetos del suelo (`GDO`) en el mundo, en modo réplica y sin
 * servidor. Mundo: `fixtures/scenarios/sprint21-character.jsonl` (Dcuno, id 38, mapa 10298) tras
 * `GDD`, con tres objetos tirados (`GDO+<celda>;<plantilla>;0`, la forma de `item/drop.jsonl`) y
 * uno de cercado (`GDO+<celda>;7590;1;100;100`, la forma de `guild/farm.jsonl`).
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";

const scenarios = resolve(
  import.meta.dirname,
  "../../../../fixtures/scenarios",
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

function variant(extra: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s53-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(
    resolve(scenarios, "sprint21-character.jsonl"),
    "utf8",
  ).split("\n")) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { dir: string; line: string };
    out.push(raw);
    if (record.dir === "in" && record.line.startsWith("GDD")) {
      inserted = true;
      for (const line of extra) out.push(JSON.stringify({ ...record, line }));
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "sprint53.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

test("sprint53: ground objects in the world", async () => {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s53-ud-"));
  temps.push(userData);
  let launched: Launched | undefined;
  try {
    launched = await launchApp(
      [
        `--replay=${variant([
          "GDO+299;289;0",
          "GDO+327;311;0",
          "GDO+342;421;0",
          "GDO+256;7590;1;100;100",
        ])}`,
        `--dc-user-data=${userData}`,
      ],
      { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
    );
    const { page } = launched;
    await expect(async () => {
      await page.setViewportSize({ width: 1280, height: 800 });
      const size = await page.evaluate(() => [innerWidth, innerHeight]);
      expect(size).toEqual([1280, 800]);
    }).toPass({ timeout: 10000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expectMapDrawn(page);
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1500);
    await expect(page).toHaveScreenshot("sprint53-ground-objects.png", shot);
  } finally {
    await closeApp(launched);
  }
});
