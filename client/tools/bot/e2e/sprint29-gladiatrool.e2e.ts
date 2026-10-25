/**
 * E2E del sprint 29 (T12): Gladiatrool contra Demonis REAL en docker, con `dctest3`/Dctres
 * (sube a nivel 55 con `LEVEL` desde Dcuno, que hace de MJ). Pasos (sprints/reports/sprint-29-t1.md):
 * `gladiaView` -> `YGS`; elegir arma pisando la casilla 181 del mapa 12277 con el jeton 12804
 * (`canStart`); `gladiaAction start` -> `YGS` con `run`, comprobando que mientras espera la puerta
 * de salida retiene un `moveTo` lanzado a propósito (`gladiatroolPending`); `gladiaExit` -> `YGS`
 * sin partida activa. El mundo se restaura al final con `restoreWorld`.
 * Proyecto Vitest `e2e` (`pnpm test:e2e sprint29`); `pnpm check` no lo ejecuta.
 */

import { describe, expect, it } from "vitest";
import { type Team, tp } from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
  worldChanged,
} from "../src/flows/worldSnapshot";
import { createBotHarness } from "../src/harness";
import { type BotSession, createBotSession } from "../src/session";

const T = { timeoutMs: 15_000 } as const;
const TOKEN = 12804;
const WEAPON_CELL = 181;
const ENTRY_MAP = 12277;

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

const lines = (bs: BotSession, dir: "in" | "out", since: number): string[] =>
  bs.log.entries.flatMap((e) =>
    e.kind === "line" &&
    e.dir === dir &&
    e.sessionId === bs.id &&
    e.seq >= since
      ? [e.line]
      : [],
  );

async function openGladiaTeam(): Promise<Team> {
  const h = createBotHarness();
  const spec = [
    { id: "h1", account: "dctest1", character: "Dcuno" },
    { id: "h3", account: "dctest3", character: "Dctres" },
  ] as const;
  const bots: BotSession[] = [];
  try {
    for (const acc of spec) {
      let bs: BotSession | null = null;
      for (let attempt = 1; bs === null; attempt++) {
        const candidate = createBotSession(h, acc.id);
        try {
          await enterWorld(candidate, {
            account: acc.account,
            character: acc.character,
          });
          bs = candidate;
        } catch (err) {
          candidate.dispose();
          if (attempt >= 3) throw err;
          await sleep(6000);
        }
      }
      bots.push(bs);
    }
  } catch (err) {
    await h.close();
    throw err;
  }
  const [a, c] = bots as [BotSession, BotSession];
  return { h, a, b: a, c, all: bots, seq: new Map() };
}

async function gladiatrool(t: Team): Promise<void> {
  const gm = t.a;
  const pl = t.c;
  await admin(gm, "LEVEL 55 Dctres", { quietMs: 500 });
  await sleep(1500);
  await admin(gm, `ITEM ${TOKEN} 1 Dctres`, { quietMs: 500 });
  await sleep(800);
  await tp(t, pl, ENTRY_MAP, -1);
  await sleep(800);

  // gladiaView -> GladiaState
  const m0 = pl.mark();
  must(pl, { type: "gladiaView" });
  await pl.waitForPacket((p) => p.kind === "demonis.gladiaState", {
    ...T,
    since: m0,
  });
  const v0 = pl.state.demonis.gladiatrool.view;
  expect(v0).not.toBeNull();
  console.log(
    `sprint29: vista inicial rev ${v0?.revision} canStart ${v0?.canStart} run ${v0?.run === undefined ? "no" : "sí"}`,
  );

  // Elegir arma: pisar la casilla 181 (jeton 12804, nivel >= 50) -> canStart.
  if (v0?.canStart !== true) {
    must(pl, { type: "moveTo", cell: WEAPON_CELL });
    await pl.waitForState(
      (s) => s.demonis.gladiatrool.view?.canStart === true,
      { timeoutMs: 20_000 },
    );
    await sleep(1000);
  }
  const v1 = pl.state.demonis.gladiatrool.view;
  expect(v1?.canStart).toBe(true);
  console.log(
    `sprint29: canStart tras elegir arma, encarnación ${v1?.incarnation}`,
  );

  // start: la puerta retiene el moveTo mientras espera el YGS.
  const m2 = pl.mark();
  must(pl, { type: "gladiaAction", action: "start" });
  expect(pl.state.demonis.gladiatrool.awaiting?.action).toBe("start");
  const held = pl.do({ type: "moveTo", cell: 200 });
  console.log(`sprint29: moveTo durante la espera -> ${JSON.stringify(held)}`);
  expect(held.ok).toBe(false);
  if (!held.ok) expect(held.reason).toBe("gladiatroolPending");
  const second = pl.do({ type: "gladiaAction", action: "reroll" });
  expect(second.ok).toBe(false);
  await pl.waitForState(
    (s) =>
      s.demonis.gladiatrool.awaiting === null &&
      s.demonis.gladiatrool.view?.run !== undefined,
    T,
  );
  const sent = lines(pl, "out", m2);
  expect(sent.some((l) => l.startsWith("YGA|start|"))).toBe(true);
  expect(sent.some((l) => l.startsWith("GA001"))).toBe(false);
  const run = pl.state.demonis.gladiatrool.view?.run;
  console.log(`sprint29: partida fase ${run?.phase} sala ${run?.room}`);
  expect(run?.phase).toBe("READY");
  await pl.waitForState((s) => s.map?.id === 15000 && s.map.loaded, T);
  await sleep(2000);

  // exit -> YGS sin partida activa.
  const m3 = pl.mark();
  must(pl, { type: "gladiaExit" });
  await pl.waitForPacket(
    (p) =>
      p.kind === "demonis.gladiaState" &&
      (p.state.run === undefined ||
        p.state.run.phase === "ABANDONED" ||
        p.state.run.phase === "EXITED"),
    { ...T, since: m3 },
  );
  const after = pl.state.demonis.gladiatrool.view;
  console.log(`sprint29: tras exit fase ${after?.run?.phase ?? "sin run"}`);
  expect(["ABANDONED", "EXITED", undefined]).toContain(after?.run?.phase);
  await pl.waitForState((s) => s.map?.id === ENTRY_MAP && s.map.loaded, T);
}

describe("sprint29", () => {
  it("sprint29 gladiatrool", async () => {
    const snap: WorldSnapshot = await snapshotWorld(["Dcuno", "Dctres"]);
    const t = await openGladiaTeam();
    try {
      await gladiatrool(t);
    } finally {
      for (const bs of t.all) {
        try {
          await resetCharacter(bs, { admin: t.a });
        } catch (err) {
          console.error(`resetCharacter ${bs.id}: ${(err as Error).message}`);
        }
      }
      for (const bs of t.all) bs.do({ type: "disconnect" });
      await t.h.close();
      await sleep(4000);
      const r = await restoreWorld(snap);
      console.log(`sprint29: restauración cambió=${r.changed} ${r.ms} ms`);
    }
    expect(await worldChanged(snap)).toBe(false);
  }, 300_000);
});
