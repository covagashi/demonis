/**
 * Sprint 20, T13: cambio automático de vista en una pelea compartida contra Demonis local (Docker
 * de `server/`), con tres cuentas en la app real.
 *
 * `dctest1` (`Dcuno`, principal) entra por la interfaz del sprint 15; `dctest2` y `dctest3` se
 * añaden y conectan con `window.__dcHeroes` (solo en modo de pruebas, `heroes/testHooks.ts`).
 * «Preparar la selección» corre con los orquestadores reales (`__dcHeroes.prepare`); la principal
 * genera el grupo débil de T2 (`SPAWN 31,2,2`) y lo ataca; en cada `GTS` de un héroe, el atributo
 * `data-active-session` del shell cambia a esa sesión y la `TurnQueueStrip` resalta su retrato
 * (`data-serving`). Pasada la ronda 5 sin terminar, `ENDFIGHT 1` por la consola admin (se anota).
 * Tras `GE` la vista vuelve a `h1` y la franja desaparece. Deja el mundo como lo encontró
 * (`restoreWorld`: nivel, XP, kamas y botín).
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import {
  restoreWorld,
  snapshotWorld,
} from "../../../tools/bot/src/flows/worldSnapshot";
import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, requireAssets } from "./worldHarness";

const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";
const IDS = ["h1", "h2", "h3"] as const;
const MAP = 10000;

interface Info {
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

async function infos(page: Page): Promise<Record<string, Info | null>> {
  return page.evaluate(() => {
    const heroes = window.__dcHeroes;
    const out: Record<string, unknown> = {};
    for (const id of ["h1", "h2", "h3"]) {
      out[id] = heroes?.sessionInfo(id) ?? null;
    }
    return out as Record<string, Info | null>;
  });
}

const act = (page: Page, id: string, intent: Record<string, unknown>) =>
  page.evaluate(
    ({ id, intent }) =>
      window.__dcHeroes?.act(id, intent as never) ?? "sin ganchos",
    { id, intent },
  );

const admin = async (page: Page, command: string): Promise<void> => {
  expect(await act(page, "h1", { type: "adminCommand", command })).toBe("ok");
};

test("sprint20 auto switch in fight", async () => {
  test.setTimeout(420_000);
  requireAssets();
  const world = await snapshotWorld(["Dcuno", "Dcdos", "Dctres"]);
  const userData = mkdtempSync(join(tmpdir(), "dc-sprint20-"));
  let launched: Launched | undefined;
  let forced = false;
  try {
    launched = await launchApp([`--dc-user-data=${userData}`], {
      NODE_ENV: "test",
    });
    const { page } = launched;
    const shell = page.locator("[data-active-session]");
    const strip = page.locator("[data-heroes-turn-queue]");

    // Principal: login a mano como en el sprint 15.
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
    await expectMapDrawn(page);

    // Héroes: modo activo y `dctest2` y `dctest3` en segundo plano.
    await page.waitForFunction(() => window.__dcHeroes !== undefined);
    const ids = await page.evaluate((password) => {
      const heroes = window.__dcHeroes;
      if (heroes === undefined) throw new Error("sin __dcHeroes");
      heroes.enable();
      return [
        heroes.addAccount("dctest2", password),
        heroes.addAccount("dctest3", password),
      ];
    }, PASSWORD);
    expect(ids).toEqual(["h2", "h3"]);
    for (const id of ids) {
      expect(
        await page.evaluate((i) => window.__dcHeroes?.connect(i, true), id),
      ).toBe("ok");
    }
    await expect
      .poll(
        async () =>
          Object.values(await infos(page)).every(
            (i) => i?.phase === "world" && i.mapId !== null,
          ),
        { timeout: 60000 },
      )
      .toBe(true);
    await expect(shell).toHaveAttribute("data-active-session", "h1");

    // La principal al mapa 10000; «Preparar la selección» lleva y agrupa a las otras dos.
    await admin(page, "TP 10000 400 Dcuno");
    await expect
      .poll(async () => (await infos(page)).h1?.mapId, { timeout: 15000 })
      .toBe(MAP);
    const results = await page.evaluate(
      () => window.__dcHeroes?.prepare(false) ?? [],
    );
    console.log(`[s20] plan: ${results.join(" ")}`);
    for (const id of ["h2", "h3"]) {
      for (const action of ["group", "travel", "follow"]) {
        expect(results.join(" ")).toMatch(
          new RegExp(`${id}/${action}=(confirmed|already)`),
        );
      }
    }
    await expect
      .poll(
        async () => {
          const all = await infos(page);
          return IDS.every((id) => all[id]?.mapId === MAP);
        },
        { timeout: 15000 },
      )
      .toBe(true);
    await expect(shell).toHaveAttribute("data-active-session", "h1");
    await expect(strip).toHaveCount(0);

    // Grupo débil de T2 y ataque de la principal; las otras dos entran solas.
    const before = (await infos(page)).h1?.monsterGroups ?? [];
    await admin(page, "SPAWN 31,2,2");
    await expect
      .poll(
        async () =>
          ((await infos(page)).h1?.monsterGroups ?? []).filter(
            (g) => !before.includes(g),
          ).length,
        { timeout: 8000 },
      )
      .toBe(1);
    const groupId = ((await infos(page)).h1?.monsterGroups ?? []).find(
      (g) => !before.includes(g),
    );
    expect(await act(page, "h1", { type: "attackGroup", groupId })).toBe("ok");
    await expect
      .poll(
        async () => {
          const all = await infos(page);
          return IDS.every((id) => all[id]?.fight?.phase === "placement");
        },
        { timeout: 10000 },
      )
      .toBe(true);
    // Franja de turnos con los tres retratos desde la colocación.
    await expect(strip).toHaveCount(1);
    await expect(strip.locator("[data-session]")).toHaveCount(3);
    expect(await act(page, "h1", { type: "fightReady", ready: true })).toBe(
      "ok",
    );
    await expect
      .poll(
        async () => {
          const all = await infos(page);
          return IDS.every((id) => all[id]?.fight?.phase === "active");
        },
        { timeout: 10000 },
      )
      .toBe(true);
    // El `GA300` a menos de 500 ms de un `GR` provoca kick.
    await page.waitForTimeout(600);

    // Turnos: en cada `GTS` de un héroe, la vista salta a él y la franja lo resalta.
    const last: Record<string, number> = { h1: 0, h2: 0, h3: 0 };
    const order: string[] = [];
    let attacks = 0;
    const deadline = Date.now() + 150_000;
    while (Date.now() < deadline) {
      const all = await infos(page);
      if (
        IDS.every(
          (id) => all[id]?.fight == null || all[id]?.fight?.phase === "ended",
        )
      ) {
        break;
      }
      const mover = IDS.find((id) => {
        const f = all[id]?.fight;
        return f?.myTurn === true && f.turnSerial > (last[id] ?? 0);
      });
      if (mover === undefined) {
        await page.waitForTimeout(80);
        continue;
      }
      const f = all[mover]?.fight;
      last[mover] = f?.turnSerial ?? 0;
      if ((f?.turnSerial ?? 0) > 20) {
        forced = true;
        break;
      }
      order.push(mover);
      await expect(shell).toHaveAttribute("data-active-session", mover, {
        timeout: 2000,
      });
      await expect(
        strip.locator(`[data-session="${mover}"][data-serving]`),
      ).toHaveCount(1, { timeout: 2000 });
      await expect(strip.locator("[data-serving]")).toHaveCount(1);
      if (f?.adjacentEnemy != null) {
        const r = await act(page, mover, {
          type: "weaponAttack",
          cell: f.adjacentEnemy,
        });
        if (r === "ok") attacks++;
      }
      expect(await act(page, mover, { type: "passTurn" })).toBe("ok");
    }
    if (forced) {
      await admin(page, "ENDFIGHT 1");
    }
    console.log(
      `[s20] turnos de héroes=${order.length} (${order.join(",")}); ataques=${attacks}; ENDFIGHT=${forced}`,
    );
    expect(order.length).toBeGreaterThan(0);
    expect(new Set(order).size).toBeGreaterThan(1);

    // `GE`: la vista vuelve a `h1` y la franja desaparece.
    await expect
      .poll(
        async () => {
          const all = await infos(page);
          return IDS.every(
            (id) => all[id]?.fight == null && all[id]?.phase === "world",
          );
        },
        { timeout: 20000 },
      )
      .toBe(true);
    await expect(shell).toHaveAttribute("data-active-session", "h1", {
      timeout: 5000,
    });
    await expect(strip).toHaveCount(0);
  } finally {
    await closeApp(launched);
    rmSync(userData, { recursive: true, force: true });
    // El game guarda a los personajes al cerrarse sus sockets; después se restaura el mundo.
    await new Promise((r) => setTimeout(r, 3000));
    await restoreWorld(world);
  }
});
