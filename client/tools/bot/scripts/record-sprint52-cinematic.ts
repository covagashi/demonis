/**
 * record-sprint52-cinematic  (sprint 52, T2: cinemáticas, H29)
 *
 * Graba con el bot contra Demonis REAL (docker) el teleférico del pueblo brigandino: el objeto
 * interactivo 1694 o 1695 (`server/game/src/area/map/entity/InteractiveObject.kt:221-228`) se
 * activa al pisar su celda; el servidor manda `GA;2;<id>;4` (o `;3`) y teletransporta. El bot
 * busca la celda del objeto en los mapas 6844 y 6848, anda hasta ella, comprueba que la sesión abre
 * la cinemática (`world.cinematic`) y la cierra con `cinematicEnd`.
 * Guarda `fixtures/golden/game/cinematic.jsonl`.
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint52-cinematic.ts`.
 */

import { selectMapGrid } from "@dc/game-core";

import type { BotSession } from "../src/session";
import {
  closeTeam,
  dump,
  HOME,
  openTeam,
  sleep,
  tp,
  waitLine,
} from "./sprint20-lib";

const MAPS = [6844, 6848] as const;
const OBJECTS = new Set([1694, 1695]);

function cableCarCell(bs: BotSession): number | null {
  const grid = selectMapGrid(bs.state);
  if (grid === null) return null;
  const i = grid.cells.findIndex((c) => OBJECTS.has(c.layerObject2Num));
  return i < 0 ? null : i;
}

async function main(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const bs = t.a;
  try {
    let found: { map: number; cell: number } | null = null;
    for (const map of MAPS) {
      await tp(t, bs, map, -1);
      await sleep(t.h, 800);
      const cell = cableCarCell(bs);
      console.log(
        `mapa ${map}: objeto del teleférico en ${cell ?? "ninguna celda"}`,
      );
      if (cell !== null) {
        found = { map, cell };
        break;
      }
    }
    if (found === null) throw new Error("no se encontró el teleférico");
    const mark = t.h.log.mark();
    const r = bs.do({ type: "moveTo", cell: found.cell, allowFast: true });
    if (!r.ok) throw new Error(`moveTo: ${r.reason}`);
    const ga = await waitLine(bs, /^GA;2;\d+;\d+$/, mark, "in", 20_000);
    console.log(`cinemática: ${ga.line}`);
    await bs.waitForState((s) => s.world.cinematic !== null, {
      timeoutMs: 2000,
    });
    console.log(
      `world.cinematic = ${JSON.stringify(bs.state.world.cinematic)}`,
    );
    await bs.waitForState((s) => s.map?.loaded === true, { timeoutMs: 10_000 });
    console.log(`mapa tras la cinemática: ${bs.state.map?.id}`);
    const ended = bs.do({ type: "cinematicEnd" });
    if (!ended.ok || bs.state.world.cinematic !== null) {
      throw new Error("cinematicEnd no cerró la cinemática");
    }
    const out = dump(t, mark, [bs], "golden/game/cinematic.jsonl", {
      filter: (e) => /^(GA001|GA0?;1;|GA;2;|GDM|GDK)/.test(e.line),
    });
    console.log(`${out.file}: ${out.lines} líneas (${out.inLines} in)`);
    await tp(t, bs, HOME.mapId, HOME.cellId);
  } finally {
    await closeTeam(t);
  }
}

main().then(
  () => process.exit(0),
  (err: unknown) => {
    console.error(err);
    process.exit(1);
  },
);
