/**
 * Sprint 18, T7: una pelea entera en la app contra Demonis local (Docker de `server/`) y la réplica
 * de `fight-pvm.jsonl`.
 *
 * Pelea real: la app entra con `dctest1` (`Dcuno`, solo con la interfaz) y un `BotSession` del
 * sprint 04 con `dctest2` (`Dcdos`) vive en el mismo proceso del test. Antes de lanzar la app, una
 * sesión MJ temporal de `dctest1` pone a los dos en el mapa 10000 (celdas 400 y 414) y se desconecta
 * para no chocar con la cuenta de la app. Desde ese momento el test solo toca la app con
 * `page.mouse` (coordenadas de `window.__dcTest.cellToScreen`, nunca píxeles adivinados) y los
 * botones por su nombre accesible; el bot juega con intenciones de `game-core`.
 *
 * Diferencias con el texto del sprint: el bot es quien desafía, así que su equipo es el 0 y el de la app
 * el 1; la app se coloca en 168 y el bot en 182 (a distancia 1: de las celdas de colocación de
 * `Fight.java` del mapa 10000, es el único par de equipos opuestos a distancia 1). `Dcuno` no tiene
 * `Presión` (141) en la barra de accesos, solo `Intimidación` (143, alcance 1 a 1), y el test lanza ese
 * hechizo. Las celdas 311 y 312 de `sprint17-fight.e2e.ts` quedan a distancia 2.
 *
 * Al terminar (también si falla) se cierra la app y se hace `resetCharacter` de las dos cuentas.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { type SessionState, selectIsMyTurn } from "@dc/game-core";
import { expect, type Page, test } from "@playwright/test";

import { admin } from "../../../tools/bot/src/flows/admin";
import { enterWorld } from "../../../tools/bot/src/flows/enterWorld";
import { resetCharacter } from "../../../tools/bot/src/flows/resetCharacter";
import {
  type BotHarness,
  createBotHarness,
} from "../../../tools/bot/src/harness";
import {
  type BotSession,
  createBotSession,
} from "../../../tools/bot/src/session";
import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, repoRoot, requireAssets } from "./worldHarness";

const MAP = 10000;
const APP_CELL = 168;
const BOT_CELL = 182;
const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";

const tempDirs: string[] = [];

test.afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Abre la app a 1280x800 (el tamaño de los demás specs) y espera a que cargue la página. */
async function sizeWindow(launched: Launched): Promise<void> {
  await expect(async () => {
    await launched.app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.unmaximize();
      win?.setContentSize(1280, 800);
    });
    const size = await launched.page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
}

/** `TP` con la consola de `gm` y espera al mapa cargado y a la celda de `target`. */
async function tpAndLoad(
  gm: BotSession,
  target: BotSession,
  cellId: number,
): Promise<void> {
  const name = target === gm ? "" : ` ${target.state.character?.name}`;
  const mark = target.mark();
  await admin(gm, `TP ${MAP} ${cellId}${name}`, { quietMs: 300 });
  if (target.state.map?.id !== MAP || !target.state.map.loaded) {
    await target.waitForPacket("map.loaded", {
      since: mark,
      timeoutMs: 10_000,
    });
  }
  await target.waitForState(
    (s) =>
      s.map?.id === MAP &&
      s.map.loaded &&
      s.actors.get(s.character?.id ?? -1)?.cell === cellId,
    { timeoutMs: 10_000 },
  );
}

/** Reset de un personaje por nombre con una sesión temporal; no tapa el fallo original del test. */
async function safeReset(name: string): Promise<void> {
  const harness = createBotHarness();
  try {
    // El login tarda en soltar la cuenta de la app recién cerrada: un reintento tras 3 s.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await resetCharacter(name, { harness });
        return;
      } catch (err) {
        console.error(
          `resetCharacter(${name}) intento ${attempt} falló: ${(err as Error).message}`,
        );
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  } finally {
    await harness.close();
  }
}

const gameShell = (page: Page) => page.locator("[data-phase]");

/** Clic con `page.mouse` en el centro de una celda según la cámara real de la vista. */
async function clickCell(page: Page, cell: number): Promise<void> {
  const point = await page.evaluate(
    (c) => window.__dcTest?.cellToScreen(c) ?? null,
    cell,
  );
  expect(point, `cellToScreen(${cell})`).not.toBeNull();
  const { x, y } = point as { x: number; y: number };
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}

const highlightKeys = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window.__dcTest?.highlights() ?? []).map((h) => h.key));

test("sprint18 fight in the app against the bot", async () => {
  test.setTimeout(240_000);
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-sprint18-"));
  tempDirs.push(userData);
  let harness: BotHarness | undefined;
  let launched: Launched | undefined;
  let bot: BotSession | undefined;
  try {
    // Preparación: los dos en el mapa 10000 y la cuenta de la app libre.
    harness = createBotHarness();
    const gm = createBotSession(harness, "h1");
    bot = createBotSession(harness, "h2");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    await enterWorld(bot, { account: "dctest2", character: "Dcdos" });
    await tpAndLoad(gm, gm, 400);
    await tpAndLoad(gm, bot, 414);
    const idApp = gm.state.character?.id ?? -1;
    const idBot = bot.state.character?.id ?? -1;
    gm.do({ type: "disconnect" });
    await gm.waitForPhase("closed").catch(() => undefined);
    gm.dispose();

    console.log("[s18] bots en el mapa");
    // La app entra con la interfaz.
    launched = await launchApp([`--dc-user-data=${userData}`], {
      NODE_ENV: "test",
    });
    const { page } = launched;
    await sizeWindow(launched);
    const shell = gameShell(page);
    await expect(shell).toHaveAttribute("data-phase", "idle");
    await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
    await page.getByRole("textbox", { name: "Contraseña" }).fill(PASSWORD);
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "serverPick", {
      timeout: 20000,
    });
    await page.getByRole("button", { name: "Jugar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "charPick", {
      timeout: 20000,
    });
    await page.getByRole("radio", { name: /Dcuno/ }).dblclick();
    await expect(shell).toHaveAttribute("data-phase", "world", {
      timeout: 30000,
    });
    console.log("[s18] app en el mundo");
    await expectMapDrawn(page);
    await page.waitForFunction(() => window.__dcTest !== undefined);

    // El bot desafía y la app acepta desde el diálogo.
    await bot.waitForState((s) => s.actors.has(idApp), { timeoutMs: 15_000 });
    expect(bot.do({ type: "challengePlayer", playerId: idApp }).ok).toBe(true);
    const dialog = page.getByRole("dialog", { name: /te desafía/ });
    await expect(dialog).toBeVisible({ timeout: 10000 });
    await dialog.getByRole("button", { name: "Aceptar" }).click();
    await bot.waitForState(
      (s) => s.fight?.phase === "placement" && s.fight.myTeam !== null,
      { timeoutMs: 15_000 },
    );
    const botTeam: 0 | 1 = bot.state.fight?.myTeam === 1 ? 1 : 0;
    const appTeam: 0 | 1 = botTeam === 0 ? 1 : 0;
    console.log(
      `equipo del bot ${botTeam}; celdas del equipo de la app: ${(bot.state.fight?.placementCells[appTeam] ?? []).join(",")}`,
    );
    expect(bot.state.fight?.placementCells[appTeam]).toContain(APP_CELL);
    expect(bot.state.fight?.placementCells[botTeam]).toContain(BOT_CELL);

    // Colocación: la app con un clic en el canvas, el bot con su intención.
    const placement = page.locator('[data-fight="placement-bar"]');
    await expect(placement).toBeVisible({ timeout: 10000 });
    await expect(async () => {
      expect(await highlightKeys(page)).toContain("placement.team1");
    }).toPass({ timeout: 10000 });
    const cellOfApp = (): number | undefined =>
      bot?.state.fight?.fighters.get(idApp)?.cell;
    // La salida es aleatoria: solo se hace clic si la app no empieza ya en su celda.
    if (cellOfApp() !== APP_CELL) await clickCell(page, APP_CELL);
    await bot.waitForState(
      (s) => s.fight?.fighters.get(idApp)?.cell === APP_CELL,
      { timeoutMs: 10_000 },
    );
    if (bot.state.fight?.fighters.get(idBot)?.cell !== BOT_CELL) {
      const placed = bot.do({ type: "fightPlace", cell: BOT_CELL });
      expect(placed, JSON.stringify(placed)).toMatchObject({ ok: true });
    }
    await bot.waitForState(
      (s) => s.fight?.fighters.get(idBot)?.cell === BOT_CELL,
      { timeoutMs: 10_000 },
    );
    // El bot se pone listo antes: en un duelo, `Fight.verifIfAllReady` (Fight.java:4520-4529) arranca
    // en cuanto está listo el equipo 1 (aquí la app), sin mirar al equipo 0.
    expect(bot.do({ type: "fightReady", ready: true }).ok).toBe(true);
    await placement.getByRole("button", { name: "Listo" }).click();
    await bot.waitForState((s) => s.fight?.phase === "active", {
      timeoutMs: 15_000,
    });

    // Turnos: el bot pasa los suyos; la app lanza Pression en el 1.º, pasa en el 2.º y abandona en el 3.º.
    const controls = page.locator('[data-fight="turn-controls"]');
    const timeline = page.locator('[data-fight="turn-timeline"]');
    await expect(timeline).toBeVisible({ timeout: 10000 });
    let last = 0;
    let appTurns = 0;
    const isOver = (s: SessionState): boolean =>
      s.fight === null || s.fight.phase === "ended";
    while (!isOver(bot.state) && appTurns < 3) {
      await bot.waitForState(
        (s) => isOver(s) || (s.fight?.turnSerial ?? 0) > last,
        { timeoutMs: 60_000 },
      );
      if (isOver(bot.state)) break;
      last = bot.state.fight?.turnSerial ?? last;
      const played = bot.state.fight?.turn?.actorId;
      console.log(
        `[s18] turno ${last}: juega ${played} (app ${idApp}, bot ${idBot})`,
      );
      if (played === idBot) {
        await bot.waitForState(selectIsMyTurn, { timeoutMs: 10_000 });
        const mark = bot.mark();
        expect(bot.do({ type: "passTurn" }).ok).toBe(true);
        await bot.waitForPacket(
          (p) => p.kind === "fight.turnEnd" && p.id === idBot,
          { since: mark, timeoutMs: 15_000 },
        );
        continue;
      }
      appTurns++;
      await expect(controls).toHaveAttribute("data-turn", "mine", {
        timeout: 10000,
      });
      if (appTurns === 1) {
        const mark = bot.mark();
        // `Presión` (141) no está en la barra de accesos de `Dcuno`: se lanza el primer hechizo
        // de ataque que sí está (Intimidación, alcance 1), por eso las celdas 168 y 182.
        await page
          .locator('[data-kind="spell"]')
          .and(page.getByLabel(/^(Presión|Intimidación)$/))
          .first()
          .click();
        await expect
          .poll(() => page.evaluate(() => window.__dcTest?.mode()?.kind))
          .toBe("spell");
        const botPoint = await page.evaluate(
          (c) => window.__dcTest?.cellToScreen(c) ?? null,
          BOT_CELL,
        );
        expect(botPoint).not.toBeNull();
        await page.mouse.move(
          (botPoint as { x: number }).x,
          (botPoint as { y: number }).y,
        );
        await expect(async () => {
          const keys = await highlightKeys(page);
          expect(keys).toContain("spell.range");
          expect(keys).toContain("spell.zone");
        }).toPass({ timeout: 5000 });
        // Justo al empezar el turno la intención rechaza el lanzamiento («Espera un momento», tiempo
        // mínimo tras `GR`/`GS`): se repite el clic hasta que se acepta y el modo vuelve a `move`.
        await expect(async () => {
          await clickCell(page, BOT_CELL);
          await expect
            .poll(() => page.evaluate(() => window.__dcTest?.mode()?.kind), {
              timeout: 1500,
            })
            .toBe("move");
        }).toPass({ timeout: 15000 });
        await bot.waitForPacket(
          (p) =>
            p.kind === "move.action" &&
            (p.type === 300 || p.type === 302) &&
            p.actorId === idApp,
          { since: mark, timeoutMs: 10_000 },
        );
        await expect
          .poll(
            () =>
              page.evaluate(
                () =>
                  window.__dcTest?.fxLog().some((e) => e.kind === "points") ??
                  false,
              ),
            { timeout: 10000 },
          )
          .toBe(true);
        await expect
          .poll(() => page.evaluate(() => window.__dcTest?.fxIdle()), {
            timeout: 15000,
          })
          .toBe(true);
      }
      if (appTurns < 3) {
        await controls.getByRole("button", { name: "Pasar turno" }).click();
        await expect(controls).toHaveAttribute("data-turn", "other", {
          timeout: 15000,
        });
      }
    }
    expect(appTurns).toBe(3);

    // Tercer turno de la app: abandonar y confirmar.
    await page.getByRole("button", { name: "Abandonar" }).click();
    const confirm = page.getByRole("dialog", {
      name: "¿Abandonar el combate?",
    });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "Abandonar" }).click();

    const result = page.locator('[data-fight="result-window"]');
    await expect(result).toBeVisible({ timeout: 20000 });
    await expect(page.getByRole("dialog", { name: "Derrota" })).toBeVisible();
    await bot.waitForState(
      (s) => s.phase === "world" && s.fight === null && s.map?.id === MAP,
      { timeoutMs: 20_000 },
    );
    await expect
      .poll(() => page.evaluate(() => window.__dcTest?.mode()?.kind), {
        timeout: 15000,
      })
      .toBe("idle");
    await expectMapDrawn(page);
    await expect(page.locator('[data-fight="placement-bar"]')).toHaveCount(0);
  } finally {
    await closeApp(launched);
    if (bot !== undefined) {
      bot.do({ type: "disconnect" });
      bot.dispose();
    }
    await harness?.close();
    await safeReset("Dcdos");
    await safeReset("Dcuno");
  }
});

test("replay fight-pvm shows timeline and result", async () => {
  test.setTimeout(90_000);
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-sprint18-replay-"));
  tempDirs.push(userData);
  let launched: Launched | undefined;
  try {
    launched = await launchApp(
      [
        `--replay=${resolve(repoRoot, "fixtures/scenarios/fight-pvm.jsonl")}`,
        `--dc-user-data=${userData}`,
      ],
      { NODE_ENV: "test" },
    );
    const { page } = launched;
    await sizeWindow(launched);
    await expect(page.locator('[data-fight="turn-timeline"]')).toBeVisible({
      timeout: 30000,
    });
    await expect(page.locator('[data-fight="result-window"]')).toBeVisible({
      timeout: 30000,
    });
    await expect(
      page.getByRole("dialog", { name: /Victoria|Derrota/ }),
    ).toBeVisible();
  } finally {
    await closeApp(launched);
  }
});
