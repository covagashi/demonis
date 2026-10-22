/**
 * Capturas del render de la pelea en el mundo (sprint 18, T4) en modo réplica, sin servidor, con
 * `fixtures/scenarios/fight-duel.jsonl` y `fight-pvm.jsonl` (sprint 17) cortados en momentos fijos.
 *
 * El reloj de la sesión va congelado (`DC_TEST_CLOCK`, como en el sprint 14) y la app corre en modo
 * de pruebas (`NODE_ENV=test`), que instala `window.__dcTest`. Desde el merge de T5, las marcas de
 * colocación y de alcance de movimiento las pinta la entrada de pelea desde el estado, y el camino sale
 * de pasar el ratón por una celda; la previsualización de hechizo y los efectos se siguen fijando por el
 * gancho (`HIGHLIGHT_STYLES`), y el reloj de efectos se congela y se avanza fotograma a fotograma
 * (`freezeFx` y `stepFx`). El HUD (también el de pelea) se oculta: estas capturas son del mundo.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import {
  type CellData,
  decodeMapData,
  decryptMapData,
  distance,
  reachableCells,
  zoneCells,
} from "@dc/game-core/rules";
import {
  type CellHighlight,
  type FxCommand,
  HIGHLIGHT_STYLES,
  type HighlightKey,
} from "@dc/world";
import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "../harness";
import {
  expectMapDrawn,
  hideHud,
  repoRoot,
  requireAssets,
} from "../worldHarness";

const scenarios = resolve(repoRoot, "fixtures/scenarios");
const shot = {
  maxDiffPixelRatio: 0.01,
  animations: "disabled",
  caret: "hide",
} as const;
const CLOCK = 1_000_000;
const temps: string[] = [];

/** Dcuno (`dctest1`, la sesión `h1`) y Dcdos en el duelo; la Larva Azul en la pelea contra monstruos. */
const DCUNO = 38;
const DCDOS = 39;
const LARVA = -1;

test.afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

interface ScenarioLine {
  s: string;
  dir: string;
  line: string;
}

/** Copia del escenario hasta (e incluida) la línea `h1` entrante que cumpla `until` (la `nth`). */
function cutScenario(file: string, until: RegExp, nth = 1): string {
  const lines = readFileSync(join(scenarios, file), "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "");
  let seen = 0;
  const at = lines.findIndex((l) => {
    const r = JSON.parse(l) as ScenarioLine;
    if (r.s !== "h1" || r.dir !== "in" || !until.test(r.line)) return false;
    seen += 1;
    return seen === nth;
  });
  if (at < 0) throw new Error(`${file}: no hay ${until}`);
  const dir = mkdtempSync(join(tmpdir(), "dc-fight-"));
  temps.push(dir);
  const out = join(dir, file);
  writeFileSync(out, `${lines.slice(0, at + 1).join("\n")}\n`, "utf8");
  return out;
}

/** Celdas de colocación de `GP<equipo0>|<equipo1>|<mío>` (dos caracteres por celda). */
function placementCells(file: string): [number[], number[]] {
  const hash =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";
  const line = readFileSync(join(scenarios, file), "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as ScenarioLine)
    .find((r) => r.s === "h1" && r.dir === "in" && r.line.startsWith("GP"));
  if (line === undefined) throw new Error(`${file}: sin GP`);
  const [t0 = "", t1 = ""] = line.line.slice(2).split("|");
  const decode = (s: string): number[] => {
    const out: number[] = [];
    for (let i = 0; i + 1 < s.length; i += 2) {
      out.push(
        hash.indexOf(s[i] as string) * 64 + hash.indexOf(s[i + 1] as string),
      );
    }
    return out;
  };
  return [decode(t0), decode(t1)];
}

/** Mapa 10000 (el del duelo y de la pelea contra monstruos) para calcular celdas en el test. */
function map10000(): {
  width: number;
  height: number;
  cellCount: number;
  cells: CellData[];
} {
  const raw = JSON.parse(
    readFileSync(resolve(repoRoot, "fixtures/maps/10000.json"), "utf8"),
  ) as { width: number; height: number; keyHex: string; mapDataHex: string };
  const cells = decodeMapData(decryptMapData(raw.mapDataHex, raw.keyHex));
  return {
    width: raw.width,
    height: raw.height,
    cellCount: cells.length,
    cells,
  };
}

function mark(key: HighlightKey, cells: readonly number[]): CellHighlight {
  return { key, cells, ...HIGHLIGHT_STYLES[key] };
}

async function open(scenario: string): Promise<Launched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-fight-user-"));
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

/** Espera a que los luchadores se dibujen y a que carguen sus animaciones. */
async function fighters(page: Page, ids: number[]): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        (list) => list.every((id) => window.__dcTest?.actorToPage(id) != null),
        ids,
      ),
    )
    .toBe(true);
  await still(page);
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await settle(page);
}

/** Espera sin mover el ratón (el camino de movimiento depende de la celda bajo el cursor). */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200);
}

/** Claves de las marcas pintadas ahora en la vista. */
function drawnKeys(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window.__dcTest?.highlights() ?? []).map((h) => h.key),
  );
}

const hostShot = (page: Page) => page.locator(".world-host");

test("visual/fight: placement cells, ready mark and no circles", async () => {
  let launched: Launched | undefined;
  try {
    // Los dos colocados (312 y 311) y antes de `GS`.
    launched = await open(
      cutScenario("fight-duel.jsonl", /^GIC\|39;311;1\|38;312;1\|/),
    );
    const { page } = launched;
    await fighters(page, [DCUNO, DCDOS]);
    // Las marcas las pinta la entrada de pelea desde el estado (`GP`).
    const [team0, team1] = placementCells("fight-duel.jsonl");
    expect(await page.evaluate(() => window.__dcTest?.mode())).toEqual({
      kind: "placement",
    });
    const drawn = await page.evaluate(
      () => window.__dcTest?.highlights() ?? [],
    );
    expect(drawn.map((h) => [h.key, [...h.cells].sort()])).toEqual([
      ["placement.team0", [...team0].sort()],
      ["placement.team1", [...team1].sort()],
    ]);
    // Dcuno es del equipo 0 (`GP…|0`): sus casillas azules y las rivales rojas (maqueta v10).
    expect(drawn.map((h) => h.color)).toEqual([0x0000ff, 0xff0000]);
    await still(page);
    await expect(hostShot(page)).toHaveScreenshot("fight-placement.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("visual/fight: move reach and path after GS", async () => {
  let launched: Launched | undefined;
  try {
    // Turno de Dcuno (312) con 3 PM; Dcdos en 311.
    launched = await open(cutScenario("fight-duel.jsonl", /^GTS38\|/));
    const { page } = launched;
    await fighters(page, [DCUNO, DCDOS]);
    const map = map10000();
    const reach = reachableCells(map, 312, 3, new Set([311]));
    const far = [...reach.entries()].find(([, steps]) => steps === 3)?.[0];
    expect(far).toBeDefined();
    // El alcance sale del estado (modo `move` en mi turno); el camino, de pasar el ratón por `far`.
    expect(await page.evaluate(() => window.__dcTest?.mode())).toEqual({
      kind: "move",
    });
    const point = await page.evaluate(
      (cell) => window.__dcTest?.cellToScreen(cell) ?? null,
      far ?? -1,
    );
    expect(point).not.toBeNull();
    await page.mouse.move(point?.x ?? 0, point?.y ?? 0);
    await expect
      .poll(() => drawnKeys(page))
      .toEqual(["move.reach", "move.path"]);
    await settle(page);
    await expect(hostShot(page)).toHaveScreenshot("fight-move-reach.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("visual/fight: spell preview with zone Cb over the rival", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(cutScenario("fight-duel.jsonl", /^GTS38\|/));
    const { page } = launched;
    await fighters(page, [DCUNO, DCDOS]);
    const map = map10000();
    // Alcance de 1 a 3 alrededor del lanzador, celdas válidas sin LdV del servidor (las calcula
    // T5 con `selectSpellPreview`) y la zona `Cb` (círculo de radio 1) sobre el rival.
    const range: number[] = [];
    for (let c = 0; c < map.cellCount; c++) {
      const cell = map.cells[c];
      if (cell === undefined || cell.active === 0 || cell.movement === 0)
        continue;
      const d = distance(312, c, map.width);
      if (d >= 1 && d <= 3) range.push(c);
    }
    const zone = zoneCells(
      "Cb",
      311,
      312,
      map.width,
      map.height,
      map.cellCount,
    );
    // La entrada de pelea ya pinta el alcance de movimiento (mi turno): se borra y se fija la
    // previsualización a mano, como haría el modo `spell`.
    await page.evaluate(
      ({ list }) => {
        window.__dcTest?.setHighlights(list);
        window.__dcTest?.setCursor("spell");
      },
      {
        list: [
          mark("move.reach", []),
          mark("move.path", []),
          mark("spell.range", range),
          mark(
            "spell.allowed",
            range.filter((c) => c !== 311),
          ),
          mark("spell.zone", zone),
        ],
      },
    );
    expect(await drawnKeys(page)).toEqual([
      "spell.range",
      "spell.allowed",
      "spell.zone",
    ]);
    await still(page);
    await expect(hostShot(page)).toHaveScreenshot(
      "fight-spell-preview.png",
      shot,
    );
  } finally {
    await closeApp(launched);
  }
});

test("visual/fight: displayType 30 projectile at frames 0, 10 and 30", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(cutScenario("fight-duel.jsonl", /^GTS38\|/));
    const { page } = launched;
    await fighters(page, [DCUNO, DCDOS]);
    const map = map10000();
    // Destino a unas 4 celdas en diagonal, activo y dentro del mapa.
    const target = 312 - 3 * (2 * map.width - 1) + 2;
    expect(map.cells[target]?.active).toBe(1);
    const cmd: FxCommand = {
      kind: "spell",
      casterId: DCUNO,
      casterCell: 312,
      cell: target,
      // `1203`: proyectil procedural con `move` y `shoot` (spike del sprint 09).
      gfx: "1203",
      level: 3,
      displayType: 30,
      casterAnim: null,
      inFront: true,
    };
    await page.evaluate((c) => {
      window.__dcTest?.freezeFx(true);
      window.__dcTest?.enqueueFx([c]);
    }, cmd);
    await expect
      .poll(() => page.evaluate(() => window.__dcTest?.fxFrames() ?? []))
      .toEqual([1]);
    const log = await page.evaluate(() => window.__dcTest?.fxLog() ?? []);
    expect(log.at(-1)).toMatchObject({
      kind: "spell",
      event: "start",
      gfx: "1203",
    });
    await still(page);
    await expect(hostShot(page)).toHaveScreenshot("fight-fx-30-f0.png", shot);
    for (const [frames, name] of [
      [10, "fight-fx-30-f10.png"],
      [20, "fight-fx-30-f30.png"],
    ] as const) {
      await page.evaluate((n) => window.__dcTest?.stepFx(n), frames);
      await still(page);
      await expect(hostShot(page)).toHaveScreenshot(name, shot);
    }
    expect(
      await page.evaluate(() => window.__dcTest?.fxFrames() ?? []),
    ).toEqual([31]);
  } finally {
    await closeApp(launched);
  }
});

test("visual/fight: damage and ap numbers at 200 ms", async () => {
  let launched: Launched | undefined;
  try {
    launched = await open(cutScenario("fight-duel.jsonl", /^GTS38\|/));
    const { page } = launched;
    await fighters(page, [DCUNO, DCDOS]);
    const commands: FxCommand[] = [
      { kind: "points", actorId: DCDOS, text: " -12", style: "damage" },
      { kind: "points", actorId: DCDOS, text: "+8", style: "heal" },
      { kind: "points", actorId: DCUNO, text: "-4", style: "ap" },
    ];
    await page.evaluate((list) => {
      window.__dcTest?.freezeFx(true);
      window.__dcTest?.enqueueFx(list);
      window.__dcTest?.stepFx(12);
    }, commands);
    await still(page);
    await expect(hostShot(page)).toHaveScreenshot("fight-points.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("visual/fight: creatures mode swaps character and monster", async () => {
  let launched: Launched | undefined;
  try {
    // Pelea contra la Larva Azul tras `GS`, en el turno de Dcuno.
    launched = await open(cutScenario("fight-pvm.jsonl", /^GTS38\|/));
    const { page } = launched;
    await fighters(page, [DCUNO, LARVA]);
    await page.evaluate(() => window.__dcTest?.setCreatures(true));
    await expect
      .poll(() =>
        page.evaluate(
          (ids) => ids.map((id) => window.__dcTest?.creatureOf(id) ?? null),
          [DCUNO, LARVA],
        ),
      )
      .toEqual([
        { kind: "sprite", gfx: 82 },
        { kind: "creature", gfx: 1747 },
      ]);
    await fighters(page, [DCUNO, LARVA]);
    await expect(hostShot(page)).toHaveScreenshot("fight-creatures.png", shot);
  } finally {
    await closeApp(launched);
  }
});
