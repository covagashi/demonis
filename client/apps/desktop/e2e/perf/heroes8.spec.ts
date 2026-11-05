/**
 * Banco de rendimiento, `perf-heroes-8` (sprint 32, T6): la app real con las ocho cuentas
 * `dctest1` a `dctest8` conectadas a Demonis local (Docker de `server/`), como en
 * `sprint19.spec.ts` y `sprint20.spec.ts`: `dctest1` entra por la interfaz y `dctest2` a `dctest8`
 * se añaden y conectan con `window.__dcHeroes` (modo de pruebas). El mundo dibuja la activa; cada
 * 10 s se cambia de héroe con `Alt+<n>` y se mide el cambio hasta la escena lista
 * (`showSession().last.readyMs`). No es una réplica: `ReplayTransport` solo reproduce una sesión
 * (decisión anotada en el informe). Mide la memoria total de todos los procesos con las 8 sesiones.
 *
 * Los ocho personajes se quedan donde estaban (mapa de casa): no cambia nada del mundo.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { closeApp, type ElectronLaunched, launchElectron } from "../harness";
import { expectMapDrawn, requireAssets } from "../worldHarness";
import { percentile } from "./budgets";
import { enterHeroes } from "./enterHeroes";
import {
  measureFrames,
  size1080,
  UNCAPPED_ARGS,
  writeResult,
} from "./perfHarness";

const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";
const SWITCH_EVERY_MS = 10_000;
const SWITCH_FIRST_MS = 5_000;
const TARGETS = ["h2", "h3", "h4", "h5", "h6", "h7"];

const r1 = (n: number): number => Math.round(n * 10) / 10;

test("perf: perf-heroes-8 with eight real sessions", async () => {
  test.setTimeout(600_000);
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-perf-heroes-"));
  let launched: ElectronLaunched | undefined;
  try {
    launched = await launchElectron(
      [...UNCAPPED_ARGS, `--dc-user-data=${userData}`],
      { DC_PERF: "1", NODE_ENV: "test" },
    );
    const { page } = launched;
    await size1080(launched);
    const shell = page.locator("[data-active-session]");
    const ids = await enterHeroes(page, 8, PASSWORD);
    expect(ids).toEqual(["h1", "h2", "h3", "h4", "h5", "h6", "h7", "h8"]);
    await expectMapDrawn(page);
    await expect(shell).toHaveAttribute("data-active-session", "h1");
    await page.waitForTimeout(8000);

    const switches: Array<{ to: string; readyMs: number; wallMs: number }> = [];
    let done = 0;
    const summary = await measureFrames(
      launched,
      undefined,
      async (elapsed) => {
        if (done >= TARGETS.length) return;
        if (elapsed < SWITCH_FIRST_MS + done * SWITCH_EVERY_MS) return;
        const target = TARGETS[done] as string;
        done++;
        const before = await page.evaluate(
          () => window.__dcHeroes?.showSession().count ?? 0,
        );
        const t0 = Date.now();
        await page.keyboard.press(`Alt+${target.slice(1)}`);
        await expect(shell).toHaveAttribute("data-active-session", target, {
          timeout: 5000,
        });
        const wallMs = Date.now() - t0;
        await expect
          .poll(
            () =>
              page.evaluate(() => {
                const s = window.__dcHeroes?.showSession();
                return s?.last?.readyMs ?? null;
              }),
            { timeout: 5000 },
          )
          .not.toBeNull();
        const last = await page.evaluate(() => {
          const s = window.__dcHeroes?.showSession();
          return {
            count: s?.count ?? 0,
            readyMs: s?.last?.readyMs ?? -1,
            to: s?.last?.sessionId ?? "",
          };
        });
        expect(last.count).toBeGreaterThan(before);
        expect(last.to).toBe(target);
        switches.push({ to: target, readyMs: r1(last.readyMs), wallMs });
      },
    );
    expect(switches).toHaveLength(TARGETS.length);
    const ready = switches.map((s) => s.readyMs).sort((a, b) => a - b);
    console.log(
      `[perf] perf-heroes-8 ${JSON.stringify(summary.metrics)} switches=${JSON.stringify(switches)}`,
    );
    writeResult({
      name: "perf-heroes-8",
      measuredAt: new Date().toISOString(),
      metrics: {
        ...Object.fromEntries(
          Object.entries(summary.metrics).map(([k, v]) => [
            `perf-heroes-8.${k}`,
            v,
          ]),
        ),
        "perf-heroes-8.switchMaxMs": ready.at(-1) ?? 0,
        "perf-heroes-8.switchMedianMs": r1(percentile(ready, 50)),
      },
      extra: { ...summary.extra, switches },
    });
  } finally {
    await closeApp(launched);
    rmSync(userData, { recursive: true, force: true });
  }
});
