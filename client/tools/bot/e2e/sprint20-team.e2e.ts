/**
 * E2E del sprint 20 (T13), equipo y seguimiento contra Demonis REAL en docker: `dctest1` (principal
 * y maestro) con `dctest2` y `dctest3` sobre el lanzador y el gestor del 19 y los orquestadores
 * reales de `@dc/game-core` (planificador con `grant`, tablero, seguimiento a pie).
 *
 * 1. `plan("prepare", { loot: false })` y `run`: `group`, `travel` y `follow` en `confirmed` o
 *    `already` para las dos secundarias, con las secundarias en otro mapa; `read` de cada una con
 *    `master` = id de `dctest1`.
 * 2. Seguimiento (`compact`): la principal anda a una celda a 5 pasos; las secundarias mandan su
 *    propio `GA001` y su `GKK` y acaban en celdas distintas, libres y a Manhattan <= 2 del destino.
 *    Después el maestro pisa la salida 457 del mapa 10000 y las dos acaban en el mapa 9921.
 * Deja el mundo como lo encontró (`restoreWorld`). PENDIENTE-SERVIDOR: `cd ../server && docker
 * compose up -d`. Proyecto Vitest `e2e` (`pnpm exec vitest run --project e2e sprint20`).
 */

import { cellToXY, distance, xyToCell } from "@dc/game-core/rules";
import { afterEach, describe, expect, it } from "vitest";

import { restoreWorld, snapshotWorld } from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import {
  CHARACTERS,
  cleanTeam,
  type HeroTeam,
  IDS,
  lines,
  MAP,
  openHeroTeam,
  ownId,
  selectTeam,
  sleep,
  summarize,
  tp,
  WIDTH,
} from "./sprint20-support";

let open: HeroTeam | null = null;

afterEach(async () => {
  if (open !== null) {
    const team = open;
    open = null;
    await cleanTeam(team);
  }
});

const SUCCESS = new Set(["confirmed", "already"]);

/** Camina `bs` hasta una celda a 5 pasos de `from` y devuelve la celda aceptada. */
function walkFive(bs: BotSession, from: number): number {
  const at = cellToXY(from, WIDTH);
  const candidates = [
    xyToCell(at.x + 5, at.y, WIDTH),
    xyToCell(at.x - 5, at.y, WIDTH),
    xyToCell(at.x, at.y + 5, WIDTH),
    xyToCell(at.x, at.y - 5, WIDTH),
    xyToCell(at.x + 3, at.y + 2, WIDTH),
    xyToCell(at.x - 3, at.y - 2, WIDTH),
  ];
  for (const cell of candidates) {
    if (cell < 0 || cell >= 479) continue;
    if (bs.do({ type: "moveTo", cell }).ok) return cell;
  }
  throw new Error("ninguna celda a 5 pasos aceptada");
}

describe("sprint20 team", () => {
  it("sprint20 team: prepare follow and map change", async () => {
    const world = await snapshotWorld(CHARACTERS);
    try {
      const team = await openHeroTeam();
      open = team;
      const [gm, b, c] = IDS.map((id) => team.bot(id)) as [
        BotSession,
        BotSession,
        BotSession,
      ];
      // La principal al mapa 10000; las secundarias, en otros mapas distintos del suyo.
      await tp(gm, gm, MAP, 400);
      await tp(gm, c, 10305, -1);
      expect(b.state.map?.id).not.toBe(MAP);
      expect(c.state.map?.id).not.toBe(MAP);

      selectTeam(team);
      const prepared = team.planner.plan("prepare", { loot: false });
      if (!prepared.ok) throw new Error(prepared.error);
      expect(prepared.plan.stages).toEqual([
        "group",
        "travel",
        "unfollow",
        "follow",
        "loot-off",
      ]);
      const t0 = team.harness.clock.now();
      const result = await team.planner.run(prepared.plan.token);
      console.log(
        `sprint20 team: plan en ${team.harness.clock.now() - t0} ms: ${JSON.stringify(summarize(result))}`,
      );
      if (!result.ok) throw new Error(result.error);
      for (const id of ["h2", "h3"] as const) {
        for (const action of ["group", "travel", "follow"] as const) {
          const r = result.results.find(
            (x) => x.id === id && x.action === action,
          );
          expect(r, `${id}/${action}`).toBeDefined();
          expect(
            SUCCESS.has(r?.status ?? ""),
            `${id}/${action}: ${r?.status}`,
          ).toBe(true);
        }
      }
      // `read` de cada una: el maestro es el id de `dctest1`.
      for (const id of IDS) {
        await sleep(team.harness, 450);
        const snap = await team.dashboard.read(id, true);
        expect(snap, `read de ${id}`).not.toBeNull();
        if (id !== "h1") expect(snap?.master).toBe(ownId(gm));
        expect(snap?.map?.id).toBe(MAP);
      }
      await b.waitForState((s) => s.map?.id === MAP && s.map.loaded);
      await c.waitForState((s) => s.map?.id === MAP && s.map.loaded);

      // ---- Seguimiento a pie: las secundarias pasan a `world-follow` del cliente.
      team.startFollow();
      await sleep(team.harness, 1500);
      const mark = team.harness.log.mark();
      const gmCell = gm.state.actors.get(ownId(gm))?.cell ?? -1;
      const target = walkFive(gm, gmCell);
      await gm.waitForState(
        (s) =>
          s.actors.get(ownId(gm))?.cell === target &&
          s.pending.move.status === "idle",
        { timeoutMs: 20_000 },
      );
      for (const bs of [b, c]) {
        await bs.waitForState(
          (s) => {
            const cell = s.actors.get(ownId(bs))?.cell ?? -1;
            return (
              cell >= 0 &&
              distance(cell, target, WIDTH) <= 2 &&
              s.pending.move.status === "idle"
            );
          },
          { timeoutMs: 25_000 },
        );
      }
      const cells = [b, c].map((bs) => bs.state.actors.get(ownId(bs))?.cell);
      console.log(
        `sprint20 team: maestro ${gmCell} -> ${target}; h2=${cells[0]} h3=${cells[1]}`,
      );
      expect(cells[0]).not.toBe(cells[1]);
      for (const cell of cells) {
        expect(cell).not.toBe(target);
        expect(distance(cell ?? -1, target, WIDTH)).toBeLessThanOrEqual(2);
      }
      for (const bs of [b, c]) {
        const out = lines(team.harness, bs, mark, "out").map((e) => e.line);
        expect(
          out.some((l) => /^GA001/.test(l)),
          `GA001 de ${bs.id}`,
        ).toBe(true);
        expect(
          out.some((l) => /^GKK\d+$/.test(l)),
          `GKK de ${bs.id}`,
        ).toBe(true);
      }

      // ---- Cambio de mapa: el maestro pisa la salida 457 (mapa 9921).
      expect(gm.do({ type: "moveTo", cell: 457 }).ok).toBe(true);
      await gm.waitForState((s) => s.map?.id === 9921 && s.map.loaded, {
        timeoutMs: 20_000,
      });
      for (const bs of [b, c]) {
        await bs.waitForState((s) => s.map?.id === 9921 && s.map.loaded, {
          timeoutMs: 25_000,
        });
        expect(bs.state.map?.id).toBe(9921);
      }
    } finally {
      await closeWorld(world);
    }
  }, 240_000);
});

async function closeWorld(
  world: Awaited<ReturnType<typeof snapshotWorld>>,
): Promise<void> {
  if (open !== null) {
    const team = open;
    open = null;
    await cleanTeam(team);
  }
  await restoreWorld(world);
}
