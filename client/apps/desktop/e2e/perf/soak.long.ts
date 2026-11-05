/**
 * Prueba de resistencia (sprint 32, T6): la app real con `SOAK_HEROES` cuentas (por defecto 8,
 * `dctest1`..`dctest8`) conectadas a Demonis local durante `SOAK_MINUTES` minutos (por defecto 30).
 * La lanza `pnpm soak -- --heroes 8 --minutes 30` (`tools/bot/scripts/soak.ts`), proyecto `soak` de
 * Playwright; no va en `pnpm perf` ni en `pnpm test:ui`.
 *
 * Carga de trabajo, en ciclos hasta cumplir el tiempo:
 * 1. Seguimiento por 10 mapas: la principal se teletransporta (consola de `dctest1`) y «Preparar la
 *    selección» (`__dcHeroes.prepare`, orquestadores reales del sprint 20) lleva y agrupa al resto;
 *    se comprueba que las `SOAK_HEROES` sesiones acaban en el mapa.
 * 2. Una pelea compartida en el mapa 10000 contra un grupo débil (`SPAWN 31,2,2`): la principal
 *    ataca, el resto entra solo, cada héroe juega su turno (arma si hay un enemigo adyacente, si no
 *    pasa) hasta `GE` (`ENDFIGHT 1` tras 40 turnos).
 * 3. Un minuto de reposo en el mapa.
 * En todo momento, cada 30 s, cambio de héroe con `Alt+<n>` (rotando de `h1` a `h<n>`).
 *
 * Falla si hay: un paquete `unknown` no excluido (`docs/parity/exclusions.json` y `tools/bot/e2e/soak-excluded.json`), un
 * `malformed`, un cambio de enlace a `closed` o `error` después de la entrada (desconexión no
 * pedida), un `console.error` del proceso principal o una excepción sin capturar en el log del
 * principal o del renderer, una sesión que no acaba en `world`, un seguimiento que no converge o
 * un crecimiento de más del 10 % de la memoria del renderer entre el minuto 10 y el 30 (en una
 * ejecución de otra duración, las ventanas se escalan: minuto `M/3` y último tramo).
 *
 * Contadores de protocolo: `window.__dcProtocol` (modo de pruebas, `renderer/net/protocolStats.ts`).
 * Deja el mundo como estaba: `resetCharacter` por cuenta y `restoreWorld` (sprint 20).
 * Resumen en `DC_PERF_OUT/soak/summary.json` y serie de memoria en `series.json`.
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
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, type Page, test } from "@playwright/test";

import { resetCharacter } from "../../../../tools/bot/src/flows/resetCharacter";
import {
  restoreWorld,
  snapshotWorld,
} from "../../../../tools/bot/src/flows/worldSnapshot";
import { createBotHarness } from "../../../../tools/bot/src/harness";
import { closeApp, type ElectronLaunched, launchElectron } from "../harness";
import { requireAssets } from "../worldHarness";
import { enterHeroes } from "./enterHeroes";
import { PERF_OUT, size1080 } from "./perfHarness";

const here = dirname(fileURLToPath(import.meta.url));
const HEROES = Number(process.env.SOAK_HEROES ?? "8");
const MINUTES = Number(process.env.SOAK_MINUTES ?? "30");
const SWITCH_MS = Number(process.env.SOAK_SWITCH_SECONDS ?? "30") * 1000;
const SAMPLE_MS = 10_000;
const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";
const NAMES = [
  "Dcuno",
  "Dcdos",
  "Dctres",
  "Dccuatro",
  "Dccinco",
  "Dcseis",
  "Dcsiete",
  "Dcocho",
].slice(0, HEROES);
/** `[mapa, celda]`; celda `-1` deja que el servidor elija (como `sprint20-support.ts`). */
const TOUR: ReadonlyArray<readonly [number, number]> = [
  [10305, -1],
  [9921, -1],
  [7411, -1],
  [6, -1],
  [4, -1],
  [8954, -1],
  [7787, -1],
  [10298, -1],
  [10305, -1],
  [10000, 400],
];
const FIGHT_MAP = 10000;

interface Excluded {
  readonly prefix: string;
  /** `out` (cliente a servidor) no cuenta: el soak solo mira lo que llega. */
  readonly dir?: "in" | "out";
  readonly reason: string;
}

/**
 * Exclusiones de `unknown`: las del inventario de paridad (`docs/parity/exclusions.json`, T1 y T3,
 * entradas `in`) y las propias de la prueba (`tools/bot/e2e/soak-excluded.json`, mismo formato).
 */
function excludedPrefixes(): readonly Excluded[] {
  const files = [
    resolve(here, "../../../../docs/parity/exclusions.json"),
    resolve(here, "../../../../tools/bot/e2e/soak-excluded.json"),
  ];
  return files
    .flatMap((file) =>
      existsSync(file)
        ? (JSON.parse(readFileSync(file, "utf8")) as Excluded[])
        : [],
    )
    .filter((e) => e.dir !== "out");
}

interface MemSample {
  readonly minute: number;
  readonly rendererMb: number;
  readonly totalMb: number;
  readonly heapMb: number;
}

/** `true` si el renderer tenía `gc()` al muestrear (se anota en el resumen). */
let gcAvailable = false;

const ERROR_LINE = /Unhandled|Uncaught|TypeError|ReferenceError|RangeError/;

/** Mediana: los picos puntuales de memoria (cachés, basura sin recoger) no mueven el veredicto. */
const median = (xs: readonly number[]): number => {
  if (xs.length === 0) return Number.NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
};

test(`soak: ${HEROES} heroes for ${MINUTES} minutes`, async () => {
  test.setTimeout((MINUTES + 25) * 60_000);
  requireAssets();
  const world = await snapshotWorld(NAMES);
  const userData = mkdtempSync(join(tmpdir(), "dc-soak-"));
  const outDir = join(PERF_OUT, "soak");
  mkdirSync(outDir, { recursive: true });
  const mainErrors: string[] = [];
  const rendererErrors: string[] = [];
  const stderrNoise: string[] = [];
  const failures: string[] = [];
  const series: MemSample[] = [];
  const log = (text: string): void => {
    console.log(
      `[soak ${((Date.now() - startedAt) / 60000).toFixed(1)} min] ${text}`,
    );
  };
  let startedAt = Date.now();
  let launched: ElectronLaunched | undefined;
  let closing = false;
  try {
    // `--expose-gc`: antes de cada muestra de memoria se fuerza una recogida de basura, para que la
    // medida no dependa de cuándo la hizo Chromium.
    launched = await launchElectron(
      [`--dc-user-data=${userData}`, "--js-flags=--expose-gc"],
      { NODE_ENV: "test" },
    );
    const { app, page } = launched;
    app.on("console", (message) => {
      if (closing) return;
      if (message.type() === "error") mainErrors.push(message.text());
    });
    app.process().stderr?.on("data", (chunk: Buffer) => {
      for (const line of chunk.toString("utf8").split("\n")) {
        if (line.trim() === "") continue;
        if (ERROR_LINE.test(line)) mainErrors.push(`stderr: ${line}`);
        else stderrNoise.push(line);
      }
    });
    page.on("pageerror", (err) => {
      if (!closing) rendererErrors.push(err.message);
    });
    await size1080(launched);
    await page.waitForFunction(() => window.__dcProtocol !== undefined);
    const excluded = excludedPrefixes();
    await page.evaluate(
      (prefixes) => window.__dcProtocol?.exclude(prefixes),
      excluded.map((e) => e.prefix),
    );
    const ids = await enterHeroes(page, HEROES, PASSWORD);
    expect(ids).toHaveLength(HEROES);
    const linksAtEntry = await page.evaluate(
      () => window.__dcProtocol?.snapshot().links.length ?? -1,
    );
    expect(linksAtEntry).toBeGreaterThanOrEqual(0);
    startedAt = Date.now();
    const elapsedMin = (): number => (Date.now() - startedAt) / 60000;
    const timeUp = (): boolean => elapsedMin() >= MINUTES;
    log(`${HEROES} sesiones en el mundo`);

    // ---- Vigilancia periódica: cambio de héroe cada 30 s y memoria cada 30 s.
    let nextSwitch = Date.now() + SWITCH_MS;
    let nextSample = Date.now();
    let shown = 0;
    let switches = 0;
    const tick = async (): Promise<void> => {
      const now = Date.now();
      if (now >= nextSample) {
        nextSample = now + SAMPLE_MS;
        series.push(
          await sampleMemory(launched as ElectronLaunched, elapsedMin()),
        );
      }
      if (now >= nextSwitch) {
        nextSwitch = now + SWITCH_MS;
        shown = (shown + 1) % HEROES;
        await page.keyboard.press(`Alt+${shown + 1}`);
        switches++;
      }
    };
    const wait = async (ms: number): Promise<void> => {
      const end = Date.now() + ms;
      while (Date.now() < end && !timeUp()) {
        await tick();
        await page.waitForTimeout(500);
      }
    };
    const until = async (
      what: string,
      ms: number,
      predicate: () => Promise<boolean>,
    ): Promise<boolean> => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        await tick();
        if (await predicate()) return true;
        await page.waitForTimeout(300);
      }
      log(`plazo agotado: ${what}`);
      return false;
    };

    let tours = 0;
    let fights = 0;
    let converged = 0;
    let retries = 0;
    let ownFights = 0;
    let convergeFailed = 0;
    while (!timeUp()) {
      // 1. Seguimiento por 10 mapas.
      for (const [map, cell] of TOUR) {
        if (timeUp()) break;
        ownFights += await settleFights(page, HEROES, tick, log);
        expect(await act(page, "h1", adminTp(map, cell, "Dcuno"))).toBe("ok");
        const there = await until(
          "principal en el mapa",
          15_000,
          async () => (await info(page, "h1"))?.mapId === map,
        );
        await wait(1500);
        ownFights += await settleFights(page, HEROES, tick, log);
        let ok = false;
        // Un reintento tras 3 s: el servidor rechaza a veces la invitación a grupo justo tras una pelea.
        for (let attempt = 1; there && !ok && attempt <= 2; attempt++) {
          try {
            const detail = await page.evaluate(
              () => window.__dcHeroes?.prepareDetailed(false) ?? [],
            );
            ok = await until(
              `${HEROES} héroes en el mapa ${map}`,
              30_000,
              async () =>
                (await allInfos(page, HEROES)).every((i) => i?.mapId === map),
            );
            if (!ok) {
              log(
                `plan (intento ${attempt}) fallos: ${detail
                  .filter(
                    (r) => r.status !== "confirmed" && r.status !== "already",
                  )
                  .map((r) => `${r.id}/${r.action}=${r.status} (${r.message})`)
                  .join("; ")}`,
              );
              retries++;
              await wait(3000);
            }
          } catch (err) {
            log(`prepare falló: ${(err as Error).message.split("\n")[0]}`);
            retries++;
          }
        }
        if (ok) converged++;
        else {
          convergeFailed++;
          failures.push(`seguimiento: no convergen en el mapa ${map}`);
        }
        await wait(4000);
      }
      tours++;
      log(
        `ronda ${tours}: ${converged} mapas convergidos, ${convergeFailed} sin converger`,
      );
      if (timeUp()) break;

      // 2. Pelea compartida.
      if (await fightOnce(page, HEROES, tick, until, log)) fights++;
      else failures.push("pelea: no se completó");
      // 3. Reposo.
      await wait(60_000);
    }
    log(
      `fin de la carga: ${tours} rondas, ${fights} peleas, ${switches} cambios de héroe`,
    );

    // ---- Resultados.
    const protocol = await page.evaluate(
      () => window.__dcProtocol?.snapshot() ?? null,
    );
    expect(protocol).not.toBeNull();
    const stats = protocol as NonNullable<typeof protocol>;
    const unknown = stats.unknown;
    const afterEntry = stats.links.slice(linksAtEntry);
    const disconnects = afterEntry.filter(
      (l) => l.status === "closed" || l.status === "error",
    );
    const sessionStates = await page.evaluate(() =>
      (window.__dcHeroes?.snapshot().sessions ?? []).map(
        (s) => `${s.id}:${s.state}`,
      ),
    );
    const notInWorld = sessionStates.filter((s) => !s.endsWith(":world"));
    const verdict = memoryVerdict(series);
    const summary = {
      heroes: HEROES,
      minutes: MINUTES,
      measuredAt: new Date().toISOString(),
      packets: stats.packets,
      unknownCount: stats.unknownCount,
      unknownNotExcluded: stats.unknownCount,
      excludedCount: stats.excludedCount,
      malformedCount: stats.malformedCount,
      disconnects: disconnects.length,
      tours,
      fights,
      switches,
      mapsConverged: converged,
      mapsFailed: convergeFailed,
      prepareRetries: retries,
      aggroFightTurns: ownFights,
      gcBeforeSample: gcAvailable,
      mainErrors,
      rendererErrors,
      notInWorld,
      memory: verdict,
      unknownByPrefix: stats.unknownByPrefix,
      unknownSamples: unknown.slice(0, 20),
      malformedSamples: stats.malformed.slice(0, 20),
      disconnectSamples: disconnects.slice(0, 20),
      stderrNoise: stderrNoise.slice(0, 50),
      failures,
    };
    writeFileSync(
      join(outDir, "series.json"),
      `${JSON.stringify(series, null, 2)}\n`,
    );
    writeFileSync(
      join(outDir, "summary.json"),
      `${JSON.stringify(summary, null, 2)}\n`,
    );
    log(
      `${stats.unknownCount} unknown, ${stats.malformedCount} malformed, ${disconnects.length} disconnects (${stats.excludedCount} unknown excluidos)`,
    );
    log(
      `memoria del renderer: ${verdict.earlyMb.toFixed(0)} MB (minuto ${verdict.earlyAt.toFixed(1)}) -> ${verdict.lateMb.toFixed(0)} MB (minuto ${verdict.lateAt.toFixed(1)}): ${(verdict.growth * 100).toFixed(1)} %`,
    );

    closing = true;
    // Todas las comprobaciones se evalúan (soft) para que una sola ejecución dé el veredicto entero.
    expect
      .soft(
        stats.unknownCount,
        `unknown no excluidos: ${stats.unknownByPrefix.map((u) => `${u.prefix}x${u.count}`).join(", ")}`,
      )
      .toBe(0);
    expect
      .soft(
        stats.malformedCount,
        `malformed: ${JSON.stringify(stats.malformed.slice(0, 5))}`,
      )
      .toBe(0);
    expect
      .soft(
        disconnects,
        `desconexiones: ${JSON.stringify(disconnects.slice(0, 5))}`,
      )
      .toHaveLength(0);
    expect.soft(mainErrors, "log del main").toHaveLength(0);
    expect.soft(rendererErrors, "errores del renderer").toHaveLength(0);
    expect.soft(notInWorld, "sesiones fuera del mundo").toHaveLength(0);
    expect.soft(failures, "fallos de la carga").toHaveLength(0);
    expect
      .soft(verdict.growth, "crecimiento de la memoria del renderer")
      .toBeLessThanOrEqual(0.1);
  } finally {
    closing = true;
    await closeApp(launched);
    rmSync(userData, { recursive: true, force: true });
    // El game guarda a los personajes al cerrarse sus sockets; después se deja el mundo como estaba.
    await new Promise((r) => setTimeout(r, 3000));
    const harness = createBotHarness();
    try {
      for (const name of NAMES) {
        try {
          await resetCharacter(name, { harness });
        } catch (err) {
          console.error(
            `resetCharacter(${name}): ${(err as Error).message.split("\n")[0]}`,
          );
        }
      }
    } finally {
      await harness.close();
    }
    await new Promise((r) => setTimeout(r, 3000));
    await restoreWorld(world);
  }
});

// ----------------------------------------------------------------------------------------

interface HeroInfo {
  phase: string;
  mapId: number | null;
  cell: number | null;
  monsterGroups: number[];
  fight: {
    phase: string;
    turnSerial: number;
    myTurn: boolean;
    adjacentEnemy: number | null;
  } | null;
}

const adminTp = (
  map: number,
  cell: number,
  name: string,
): Record<string, unknown> => ({
  type: "adminCommand",
  command: `TP ${map} ${cell} ${name}`,
});

function act(
  page: Page,
  id: string,
  intent: Record<string, unknown>,
): Promise<string> {
  return page.evaluate(
    ({ id, intent }) =>
      window.__dcHeroes?.act(id, intent as never) ?? "sin ganchos",
    { id, intent },
  );
}

function info(page: Page, id: string): Promise<HeroInfo | null> {
  return page.evaluate(
    (i) => (window.__dcHeroes?.sessionInfo(i) ?? null) as HeroInfo | null,
    id,
  );
}

function allInfos(page: Page, count: number): Promise<Array<HeroInfo | null>> {
  return page.evaluate(
    (n) =>
      Array.from(
        { length: n },
        (_, i) =>
          (window.__dcHeroes?.sessionInfo(`h${i + 1}`) ??
            null) as HeroInfo | null,
      ),
    count,
  );
}

async function sampleMemory(
  launched: ElectronLaunched,
  minute: number,
): Promise<MemSample> {
  // Recogida de basura forzada (si `--expose-gc` llegó al renderer) y un respiro para que el
  // sistema devuelva las páginas liberadas antes de leer el conjunto de trabajo.
  const collected = await launched.page.evaluate(() => {
    const gc = (globalThis as { gc?: () => void }).gc;
    if (gc === undefined) return false;
    gc();
    gc();
    return true;
  });
  gcAvailable = collected;
  await launched.page.waitForTimeout(500);
  const metrics = await launched.app.evaluate(({ app }) =>
    app
      .getAppMetrics()
      .map((m) => ({ type: m.type, kb: m.memory.workingSetSize })),
  );
  const heap = await launched.page.evaluate(() => {
    const memory = (
      performance as unknown as { memory?: { usedJSHeapSize: number } }
    ).memory;
    return memory === undefined ? 0 : memory.usedJSHeapSize;
  });
  const renderer = metrics
    .filter((m) => m.type === "Tab")
    .reduce((a, m) => a + m.kb, 0);
  const total = metrics.reduce((a, m) => a + m.kb, 0);
  return {
    minute,
    rendererMb: renderer / 1024,
    totalMb: total / 1024,
    heapMb: heap / 1048576,
  };
}

interface MemoryVerdict {
  earlyAt: number;
  earlyMb: number;
  lateAt: number;
  lateMb: number;
  growth: number;
  /** Montón de JavaScript (tras `gc()`), mediana de las mismas ventanas; informativo. */
  heapEarlyMb: number;
  heapLateMb: number;
  samples: number;
}

/**
 * Memoria del renderer en la ventana temprana (minuto 10, ±1; en otras duraciones `M/3` ± `M/30`)
 * y la tardía (últimos 2 minutos; `M/15`): crecimiento relativo de la mediana (muestras cada 10 s).
 */
function memoryVerdict(series: readonly MemSample[]): MemoryVerdict {
  const early = MINUTES >= 30 ? 10 : MINUTES / 3;
  const half = Math.max(MINUTES >= 30 ? 1 : MINUTES / 30, SAMPLE_MS / 60_000);
  const lateSpan = Math.max(MINUTES >= 30 ? 2 : MINUTES / 15, 1);
  const a = series.filter((s) => Math.abs(s.minute - early) <= half);
  const b = series.filter((s) => s.minute >= MINUTES - lateSpan);
  const early_ = median(a.map((s) => s.rendererMb));
  const late = median(b.map((s) => s.rendererMb));
  return {
    earlyAt: early,
    earlyMb: early_,
    lateAt: MINUTES - lateSpan / 2,
    lateMb: late,
    growth: late / early_ - 1,
    heapEarlyMb: median(a.map((s) => s.heapMb)),
    heapLateMb: median(b.map((s) => s.heapMb)),
    samples: series.length,
  };
}

/**
 * Juega los turnos de todos los héroes que estén en pelea (arma si hay un enemigo adyacente, si no
 * pasa) hasta que ninguno lo esté o se agoten `maxTurns` (entonces `ENDFIGHT 1`) o `ms`. Devuelve
 * los turnos jugados.
 */
async function playOut(
  page: Page,
  heroes: number,
  tick: () => Promise<void>,
  maxTurns: number,
  ms: number,
): Promise<number> {
  const ids = Array.from({ length: heroes }, (_, i) => `h${i + 1}`);
  const last: Record<string, number> = Object.fromEntries(
    ids.map((i) => [i, 0]),
  );
  let turns = 0;
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    await tick();
    const all = await allInfos(page, heroes);
    if (all.every((i) => i?.fight == null || i.fight.phase === "ended")) break;
    const index = all.findIndex((i, n) => {
      const f = i?.fight;
      return f?.myTurn === true && f.turnSerial > (last[ids[n] as string] ?? 0);
    });
    if (index === -1) {
      await page.waitForTimeout(80);
      continue;
    }
    const mover = ids[index] as string;
    const f = all[index]?.fight;
    last[mover] = f?.turnSerial ?? 0;
    turns++;
    if (turns > maxTurns) {
      await act(page, "h1", { type: "adminCommand", command: "ENDFIGHT 1" });
      break;
    }
    if (f?.adjacentEnemy != null) {
      await act(page, mover, { type: "weaponAttack", cell: f.adjacentEnemy });
    }
    await act(page, mover, { type: "passTurn" });
  }
  return turns;
}

/**
 * Peleas ajenas a la carga (un grupo agresivo del mapa al que se teletransportan): se juegan hasta
 * el final antes de seguir, porque el planificador no agrupa a un héroe en combate.
 */
async function settleFights(
  page: Page,
  heroes: number,
  tick: () => Promise<void>,
  log: (text: string) => void,
): Promise<number> {
  let played = 0;
  for (let round = 0; round < 3; round++) {
    const all = await allInfos(page, heroes);
    if (all.every((i) => i?.fight == null)) return played;
    log(
      `pelea ajena en ${all.flatMap((i, n) => (i?.fight == null ? [] : [`h${n + 1}`])).join(",")}: la juego hasta el final`,
    );
    played += await playOut(page, heroes, tick, 30, 120_000);
    await page.waitForTimeout(1500);
  }
  return played;
}

/**
 * Una pelea compartida: `SPAWN 31,2,2` en el mapa de pelea, ataque de la principal, el resto entra
 * solo y cada héroe juega su turno. Devuelve `true` si todas las sesiones salen de la pelea.
 */
async function fightOnce(
  page: Page,
  heroes: number,
  tick: () => Promise<void>,
  until: (
    what: string,
    ms: number,
    p: () => Promise<boolean>,
  ) => Promise<boolean>,
  log: (text: string) => void,
): Promise<boolean> {
  if ((await info(page, "h1"))?.mapId !== FIGHT_MAP) {
    await act(page, "h1", adminTp(FIGHT_MAP, 400, "Dcuno"));
    await until(
      "principal en el mapa de pelea",
      15_000,
      async () => (await info(page, "h1"))?.mapId === FIGHT_MAP,
    );
    await page.evaluate(() => window.__dcHeroes?.prepare(false));
    await until("equipo en el mapa de pelea", 30_000, async () =>
      (await allInfos(page, heroes)).every((i) => i?.mapId === FIGHT_MAP),
    );
  }
  const before = (await info(page, "h1"))?.monsterGroups ?? [];
  await act(page, "h1", { type: "adminCommand", command: "SPAWN 31,2,2" });
  let groupId: number | undefined;
  await until("grupo de monstruos nuevo", 8000, async () => {
    groupId = ((await info(page, "h1"))?.monsterGroups ?? []).find(
      (g) => !before.includes(g),
    );
    return groupId !== undefined;
  });
  if (groupId === undefined) return false;
  if ((await act(page, "h1", { type: "attackGroup", groupId })) !== "ok")
    return false;
  const inFight = await until("equipo en la colocación", 15_000, async () =>
    (await allInfos(page, heroes)).every(
      (i) => i?.fight?.phase === "placement",
    ),
  );
  if (!inFight)
    log("no todos los héroes entraron en la pelea; sigo con los que entraron");
  await act(page, "h1", { type: "fightReady", ready: true });
  await until("pelea activa", 10_000, async () =>
    (await allInfos(page, heroes)).some((i) => i?.fight?.phase === "active"),
  );
  await page.waitForTimeout(600);
  const turns = await playOut(page, heroes, tick, 40, 240_000);
  const out = await until("todos fuera de la pelea", 40_000, async () =>
    (await allInfos(page, heroes)).every(
      (i) => i?.fight == null && i?.phase === "world",
    ),
  );
  log(`pelea: ${turns} turnos jugados`);
  return out;
}
