/**
 * Capturas del sprint 50 (combate) en modo réplica, sin servidor. Pelea: `fixtures/scenarios/
 * fight-pvm.jsonl` (Dcuno, id 38, contra una larva, id -1) cortado tras el `GTS38` propio, con un
 * reto con objetivo, un estado y dos efectos sobre la larva como los de
 * `fixtures/golden/fight/challenge-target.jsonl` y `heroes/read.jsonl`. Mundo:
 * `fixtures/scenarios/sprint21-character.jsonl` (mapa 10298) tras `GDD` con las espadas de
 * `fixtures/golden/fight/flags.jsonl`.
 *
 * - `sprint50-challenge.png`: ficha del reto (objetivo con nivel, bonus, «Ver el objetivo»).
 * - `sprint50-fighter-info.png` y `sprint50-fighter-states.png`: ficha del luchador desde la línea
 *   de turnos (efectos, resistencias y el conmutador «Estados»).
 * - `sprint50-flag.png`: la casilla enseñada (`Gf`) con la bandera de `clips/flag.swf`.
 * - `sprint50-swords.png` y `sprint50-fights.png`: espadas del Flash en su celda y «Peleas del mapa»
 *   al pulsarlas.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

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

/** Reto 3 («Elegido voluntario») con la larva de objetivo, «Borracho» y dos efectos sobre ella. */
const FIGHT_EXTRA = [
  "Gd3;1;-1;65;0;65;0;",
  "GA;950;38;-1,1,1",
  "GIE111;-1;2;;;;3;141;38",
  "GIE950;-1;;;1;;-1;141;38",
];
const SWORDS = [
  "Gc+38;4|38;329;0;-1|-7;314;1;-1",
  "Gt38|+38;Dcuno;9",
  "Gt-7|+-1;31;2",
  "fL38;-1;0,1;1,1",
];

/** Escenario hasta la primera línea de servidor que cumpla `stop` y, detrás, `extra`. */
function variant(
  name: string,
  stop: (line: string) => boolean,
  extra: string[],
): string {
  const dir = mkdtempSync(join(tmpdir(), "dc-s50-"));
  temps.push(dir);
  const out: string[] = [];
  let inserted = false;
  for (const raw of readFileSync(resolve(scenarios, name), "utf8").split(
    "\n",
  )) {
    if (raw.trim() === "") continue;
    const record = JSON.parse(raw) as { dir: string; line: string };
    out.push(raw);
    if (record.dir === "in" && stop(record.line)) {
      inserted = true;
      for (const line of extra) out.push(JSON.stringify({ ...record, line }));
      break;
    }
  }
  expect(inserted).toBe(true);
  const file = join(dir, "sprint50.jsonl");
  writeFileSync(file, `${out.join("\n")}\n`, "utf8");
  return file;
}

async function open(file: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s50-ud-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${file}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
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

const myTurn = (extra: string[]) =>
  variant("fight-pvm.jsonl", (line) => line.startsWith("GTS38|"), extra);

async function still(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  for (const text of ["¡Que empiece el combate!", "¡Te toca!"]) {
    await expect(page.getByText(text)).toBeHidden({ timeout: 5000 });
  }
  await page.waitForTimeout(1500);
}

test("sprint50: challenge sheet with its target", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(myTurn(FIGHT_EXTRA));
    const { page } = launched;
    const challenges = page.locator('[data-fight="challenges"]');
    await expect(challenges.locator("[data-challenge]")).toHaveCount(2, {
      timeout: 20000,
    });
    await challenges.locator('[data-challenge="3"]').click();
    const sheet = page.locator('[data-fight="challenge-viewer"]');
    await expect(sheet).toContainText("(Niv. 2)");
    await expect(
      sheet.getByRole("button", { name: "Ver el objetivo" }),
    ).toBeVisible();
    await page.mouse.move(640, 600);
    await still(page);
    await expect(page).toHaveScreenshot("sprint50-challenge.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint50: fighter sheet from the turn timeline", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(myTurn(FIGHT_EXTRA));
    const { page } = launched;
    const card = page.locator(
      '[data-fight="turn-timeline"] [data-fighter="-1"]',
    );
    await expect(card).toBeVisible({ timeout: 20000 });
    await card.click();
    const sheet = page.locator('[data-fight="fighter-info"]');
    await expect(sheet).toBeVisible();
    await expect(
      sheet.getByRole("list", { name: "Efectos" }).locator("li"),
    ).toHaveCount(2);
    await page.mouse.move(640, 700);
    await still(page);
    await expect(page).toHaveScreenshot("sprint50-fighter-info.png", shot);
    await sheet.locator('[data-fight="states-toggle"]').click();
    await expect(sheet.locator('[data-view="states"]')).toContainText(
      "Borracho",
    );
    await page.mouse.move(640, 700);
    await expect(page).toHaveScreenshot("sprint50-fighter-states.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint50: shown cell with the Flash flag", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(myTurn([...FIGHT_EXTRA, "Gf38|152"]));
    const { page } = launched;
    await expect(page.getByText("Dcuno ha enseñado la celda 152.")).toBeVisible(
      {
        timeout: 20000,
      },
    );
    // La bandera del `Gf` de la réplica ya se ha ido (dura 3675 ms): se vuelve a lanzar el mismo
    // comando con el reloj de efectos parado para fotografiarla.
    await page.evaluate(() => {
      window.__dcTest?.freezeFx(true);
      window.__dcTest?.enqueueFx([
        { kind: "cellMark", actorId: 38, cell: 152, durationMs: 3675 },
      ]);
      window.__dcTest?.stepFx(1);
    });
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint50-flag.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint50: fight swords and the map fights", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(
      variant(
        "sprint21-character.jsonl",
        (line) => line.startsWith("GDD"),
        SWORDS,
      ),
    );
    const { page } = launched;
    await expect
      .poll(
        () =>
          page.evaluate(() => window.__dcTest?.overlays().pins?.length ?? 0),
        {
          timeout: 20000,
        },
      )
      .toBe(2);
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint50-swords.png", shot);
    const at = await page.evaluate(() => window.__dcTest?.cellToPage(329));
    if (at == null) throw new Error("sin celda 329");
    await page.mouse.click(at.x, at.y);
    await expect(
      page.getByRole("dialog", { name: "Peleas del mapa" }),
    ).toBeVisible();
    await page.mouse.move(0, 0);
    await still(page);
    await expect(page).toHaveScreenshot("sprint50-fights.png", shot);
  } finally {
    await closeApp(launched);
  }
});
