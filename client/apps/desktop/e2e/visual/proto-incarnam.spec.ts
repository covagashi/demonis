/**
 * Prueba de continuidad visual en Incarnam (3-nov-2026, adelanta el T4 del sprint 38): el mapa
 * 10291 (casilla 2,2, con sus 8 vecinos) dibujado con los vecinos de `proto/incarnam.json`. No
 * compara nada: deja capturas a zoom 1 y alejado en `docs/research/continuidad/`.
 *
 * Requiere `pnpm exec tsx tools/bot/scripts/proto-incarnam.ts` antes (escribe el fichero en
 * `assets-out/proto/`).
 */

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { serializeRecord } from "@dc/protocol";
import { expect, test } from "@playwright/test";

import { buildScenario } from "../../../../tools/bot/scripts/make-map-scenario";

import { closeApp, type Launched, launchApp } from "../harness";
import {
  expectMapDrawn,
  hideHud,
  repoRoot,
  requireAssets,
} from "../worldHarness";

const MAP_ID = 10291;
const OUT_DIR = resolve(repoRoot, "docs/research/continuidad");

test("proto-incarnam: mapa 10291 con sus vecinos", async () => {
  test.setTimeout(120000);
  requireAssets();
  test.skip(
    !existsSync(resolve(repoRoot, "assets-out/proto/incarnam.json")),
    "falta assets-out/proto/incarnam.json",
  );
  const map = JSON.parse(
    readFileSync(resolve(repoRoot, `fixtures/maps/${MAP_ID}.json`), "utf8"),
  );
  const records = buildScenario(map, {
    backgroundId: 438,
    gdf: [],
    animated: 0,
  });
  const dir = mkdtempSync(join(tmpdir(), "proto-incarnam-"));
  const file = join(dir, `map-${MAP_ID}.jsonl`);
  writeFileSync(file, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  let launched: Launched | undefined;
  try {
    launched = await launchApp(
      [`--replay=${file}`, `--dc-user-data=${join(dir, "user")}`],
      { NODE_ENV: "test" },
    );
    const { app, page } = launched;
    await expect(async () => {
      await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        win?.unmaximize();
        win?.setContentSize(1600, 900);
      });
      const size = await page.evaluate(() => [innerWidth, innerHeight]);
      expect(size).toEqual([1600, 900]);
    }).toPass({ timeout: 10000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expectMapDrawn(page);
    await hideHud(page);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2500);
    mkdirSync(OUT_DIR, { recursive: true });
    const host = page.locator(".world-host");
    await host.screenshot({ path: join(OUT_DIR, "incarnam-10291-zoom1.png") });
    const box = await page.locator(".world-canvas").boundingBox();
    if (box === null) throw new Error("sin lienzo");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 20; i++) {
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(50);
    }
    await page.waitForTimeout(1500);
    await host.screenshot({
      path: join(OUT_DIR, "incarnam-10291-alejado.png"),
    });
  } finally {
    await closeApp(launched);
    rmSync(dir, { recursive: true, force: true });
  }
});
