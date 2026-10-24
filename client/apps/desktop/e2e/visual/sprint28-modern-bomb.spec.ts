/**
 * Bomba del Roublard como luchador en réplica (sprint 28, T5). Sin servidor: la pelea contra la
 * Larva Azul de `fixtures/scenarios/fight-pvm.jsonl` (sprint 17) cortada en el turno de Dcuno
 * (`GTS38`), con dos líneas añadidas que imitan lo que manda el servidor al poner una bomba:
 *
 * - `GA;181;<lanzador>;<GM de la bomba>;DM1857=PASSIVE_BOMB`
 *   (`feature/modernclass/combat/RoublardBombManager.java:126-127`), con el GM de luchador de
 *   monstruo (el de la Larva en el mismo escenario), plantilla 21001 (`bombAliasForSource`, `:1036-1043`)
 *   y gfx 31562, la bomba de fuego (`bombVisualForSpell`, `:1046-1053`;
 *   `ModernClassVisualRegistry.java:16`);
 * - `GA;999;<lanzador>;GTL|…` (`:128`), el nuevo orden de turnos.
 *
 * Mismo reloj congelado y ventana de 1280×800 que `fight.spec.ts`. No hay captura del Flash con la
 * que comparar (paso 3 de T5): se aprueba a ojo y la comparación SSIM queda pendiente.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import {
  expectMapDrawn,
  hideHud,
  repoRoot,
  requireAssets,
} from "../worldHarness";

const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

const DCUNO = 38;
const LARVA = -1;
const BOMB = -2;
/** Celda vecina (sureste) de la Larva (181) en el mapa 10000, de 15 de ancho; la de Dcuno (40) queda en el borde de arriba. */
const BOMB_CELL = 196;
const BOMB_GFX = 31562;

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

interface ScenarioLine {
  t: number;
  s: string;
  dir: string;
  line: string;
}

/** `fight-pvm.jsonl` hasta `GTS38` y la bomba puesta por Dcuno. */
function bombScenario(): string {
  const lines = readFileSync(
    resolve(repoRoot, "fixtures/scenarios/fight-pvm.jsonl"),
    "utf8",
  )
    .split("\n")
    .filter((l) => l.trim() !== "");
  const at = lines.findIndex((l) => {
    const r = JSON.parse(l) as ScenarioLine;
    return r.s === "h1" && r.dir === "in" && /^GTS38\|/.test(r.line);
  });
  if (at < 0) throw new Error("fight-pvm.jsonl: sin GTS38");
  const last = JSON.parse(lines[at] as string) as ScenarioLine;
  const gm = [
    `+${BOMB_CELL}`,
    "1",
    "0",
    String(BOMB),
    "21001",
    "-2",
    `${BOMB_GFX}^100`,
    "1",
    "-1",
    "-1",
    "-1",
    "0,0,0,0",
    "30",
    "0",
    "0",
    "0",
    "0",
    "0",
    "0",
    "0",
    "0",
    "0",
    "0",
  ].join(";");
  const extra = [
    `GA;181;${DCUNO};${gm};DM1857=PASSIVE_BOMB`,
    `GA;999;${DCUNO};GTL|${LARVA}|${DCUNO}|${BOMB}`,
  ].map((line, i) =>
    JSON.stringify({ t: last.t + 1 + i, dir: "in", s: "h1", ch: "game", line }),
  );
  const dir = mkdtempSync(join(tmpdir(), "dc-s28-bomb-"));
  temps.push(dir);
  const out = join(dir, "sprint28-modern-bomb.jsonl");
  writeFileSync(
    out,
    `${[...lines.slice(0, at + 1), ...extra].join("\n")}\n`,
    "utf8",
  );
  return out;
}

async function open(scenario: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-s28-bomb-user-"));
  temps.push(userData);
  const launched = await launchApp(
    [`--replay=${scenario}`, `--dc-user-data=${userData}`],
    { DC_TEST_CLOCK: String(CLOCK), NODE_ENV: "test" },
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
  await hideHud(launched.page);
  await launched.page.evaluate(() => document.fonts.ready);
  await launched.page.waitForFunction(() => window.__dcTest !== undefined);
  return launched;
}

async function fighters(page: Page, ids: number[]): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        (list) => list.every((id) => window.__dcTest?.actorToPage(id) != null),
        ids,
      ),
    )
    .toBe(true);
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
}

test("sprint28-modern-bomb: Roublard fire bomb as a fighter", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(bombScenario());
    const { page } = launched;
    await fighters(page, [DCUNO, LARVA, BOMB]);
    await expect(page.locator(".world-host")).toHaveScreenshot(
      "sprint28-modern-bomb.png",
      shot,
    );
    // Detalle alrededor de la bomba: 240×200 px centrados en sus pies.
    const at = await page.evaluate(
      (id) => window.__dcTest?.actorToPage(id) ?? null,
      BOMB,
    );
    expect(at).not.toBeNull();
    const { x, y } = at as { x: number; y: number };
    await expect(page).toHaveScreenshot("sprint28-modern-bomb-zoom.png", {
      ...shot,
      clip: {
        x: Math.round(x - 120),
        y: Math.round(y - 140),
        width: 240,
        height: 200,
      },
    });
  } finally {
    await closeApp(launched);
  }
});
