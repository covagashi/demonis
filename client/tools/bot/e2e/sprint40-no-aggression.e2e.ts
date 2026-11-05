/**
 * E2E del sprint 40 (sin agresiones) contra Demonis REAL en docker, con `dctest1`/Dcuno (MJ) y
 * `dctest2`/Dcdos. Proyecto Vitest `e2e` (`pnpm exec vitest run --project e2e sprint40`);
 * `pnpm check` no lo ejecuta. Necesita el game con `options.monsterAggro` y
 * `options.playerAggression` apagadas (las de fábrica).
 *
 *  1. Dcuno genera un grupo de Wabbits (`aggroDistance` 3 en `monsters`) en el mapa 800, salta a
 *     otra celda libre y vuelve andando hasta la celda del grupo: no empieza ningún combate (`GameMap.onPlayerArriveOnCell`
 *     e `isAggroByMob` ven distancia 0, `feature/aggression/Aggression.kt`).
 *  2. Dcuno manda `GA906` contra Dcdos en el mismo mapa: el servidor lo rechaza con el mensaje de
 *     `Aggression.REFUSED_MESSAGE` (`GamePackets.gameAggro`) y no hay combate. El cliente no tiene
 *     esa acción; la línea se manda a mano.
 */

import { describe, expect, it } from "vitest";
import {
  closeTeam,
  entries,
  openTeam,
  ownId,
  send,
  sleep,
  tp,
  waitLine,
} from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import type { BotSession } from "../src/session";

/** Isla de los Wabbits: sin la bandera «sin agresión» (`capabilities` 4; el 10000 la tiene). */
const MAP = 800;
/** Wabbit de nivel 16 (`id,nivelMín,nivelMáx`): `aggroDistance` 3 en la tabla `monsters`. */
const WABBIT = "64,16,16";

const startsFight = (line: string): boolean =>
  line.startsWith("GJK") || /^GA;90[56];/.test(line);

async function walkTo(bs: BotSession, cell: number): Promise<void> {
  const r = bs.do({ type: "moveTo", cell, allowFast: true });
  if (!r.ok) throw new Error(`moveTo ${cell}: ${JSON.stringify(r)}`);
  await bs.waitForState((s) => s.actors.get(ownId(bs))?.cell === cell, {
    timeoutMs: 15_000,
  });
}

describe("sprint40", () => {
  it("sprint40 no aggression", async () => {
    const t = await openTeam({ accounts: 2, heroes: false });
    const { a, b } = t;
    try {
      // 1. Grupo agresivo: Dcuno lo cruza y se para encima sin entrar en combate.
      await tp(t, a, MAP, -1);
      const before = new Set(a.state.actors.keys());
      await admin(a, `SPAWN ${WABBIT}`, { quietMs: 500 });
      await a.waitForState(
        (s) =>
          [...s.actors.values()].some(
            (x) => x.kind === "monsterGroup" && !before.has(x.id),
          ),
        { timeoutMs: 5_000 },
      );
      const group = [...a.state.actors.values()].find(
        (x) => x.kind === "monsterGroup" && !before.has(x.id),
      );
      if (group === undefined) throw new Error("el SPAWN no creó un grupo");
      const mark = a.mark();
      do await tp(t, a, MAP, -1);
      while (a.state.actors.get(ownId(a))?.cell === group.cell);
      await walkTo(a, group.cell);
      await sleep(t.h, 2_000);
      expect(a.state.fight).toBeNull();
      expect(
        entries(t, mark, [a], "in").filter((e) => startsFight(e.line)),
      ).toEqual([]);

      // 2. Agresión entre jugadores: rechazada con mensaje.
      await tp(t, b, MAP, -1);
      await sleep(t.h, 500);
      const aggro = a.mark();
      send(t, a, `GA906${ownId(b)}`);
      const refusal = await waitLine(a, /PvP se juega en el Kolizeum/, aggro);
      console.log(`rechazo: ${refusal.line}`);
      await sleep(t.h, 1_000);
      expect(a.state.fight).toBeNull();
      expect(b.state.fight).toBeNull();
      expect(
        entries(t, aggro, [a, b], "in").filter((e) => startsFight(e.line)),
      ).toEqual([]);
    } finally {
      await closeTeam(t);
    }
  }, 120_000);
});
