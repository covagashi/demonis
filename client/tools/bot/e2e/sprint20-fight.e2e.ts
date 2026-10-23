/**
 * E2E del sprint 20 (T13), pelea compartida contra Demonis REAL en docker: el equipo de tres
 * cuentas preparado con el planificador real; la principal genera el grupo débil de T2
 * (`SPAWN 31,2,2`, Larve Bleue) y lo ataca.
 * - Las tres reciben `GJK` en menos de 3 s; `GR1` solo sale de la principal; `GS` en las tres.
 * - En cada `GTS` propio, `manager.snapshot().activeId` es la sesión del héroe que juega antes de
 *   500 ms; esa sesión ataca con `GA303<celda>` si tiene un monstruo adyacente y después `Gt` tras
 *   su `GKK`, o solo `Gt`; ninguna sesión manda `Gt` fuera de su turno.
 * - Si pasada la ronda 5 no ha terminado, la principal manda `ENDFIGHT 1` por la consola admin
 *   (`command/CommandAdmin.java:1834-1855`) y se anota. `GE` en las tres; `activeId` vuelve a `h1`.
 * Deja el mundo como lo encontró (`restoreWorld`: nivel, XP, kamas y botín).
 */

import { type SessionId, selectIsMyTurn, selectPlayedId } from "@dc/game-core";
import { distance } from "@dc/game-core/rules";
import { afterEach, describe, expect, it } from "vitest";

import { admin } from "../src/flows/admin";
import { restoreWorld, snapshotWorld } from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import {
  CHARACTERS,
  cleanTeam,
  type HeroTeam,
  IDS,
  type LineEntry,
  lines,
  MAP,
  openHeroTeam,
  ownId,
  selectTeam,
  sleep,
  summarize,
  tp,
  WIDTH,
  waitForOut,
} from "./sprint20-support";

let open: HeroTeam | null = null;

afterEach(async () => {
  if (open !== null) {
    const team = open;
    open = null;
    await cleanTeam(team);
  }
});

const isEnded = (bs: BotSession): boolean =>
  bs.state.fight === null || bs.state.fight.phase === "ended";

/** Celda del enemigo adyacente (distancia 1) al luchador `bs`, o `null`. */
function adjacentEnemy(bs: BotSession): number | null {
  const fight = bs.state.fight;
  const me = fight?.fighters.get(selectPlayedId(bs.state) ?? -1);
  if (fight === null || fight === undefined || me === undefined) return null;
  for (const f of fight.fighters.values()) {
    if (
      f.team !== me.team &&
      !f.dead &&
      distance(me.cell, f.cell, WIDTH) === 1
    ) {
      return f.cell;
    }
  }
  return null;
}

describe("sprint20 fight", () => {
  it("sprint20 fight: shared pvm with automatic view switch", async () => {
    const world = await snapshotWorld(CHARACTERS);
    let forced = false;
    try {
      const team = await openHeroTeam();
      open = team;
      const { manager, harness } = team;
      const [gm, b, c] = IDS.map((id) => team.bot(id)) as [
        BotSession,
        BotSession,
        BotSession,
      ];
      const all = [gm, b, c];
      // Equipo preparado en un mapa normal.
      await tp(gm, gm, MAP, 400);
      selectTeam(team);
      const prepared = team.planner.plan("prepare", { loot: false });
      if (!prepared.ok) throw new Error(prepared.error);
      const plan = await team.planner.run(prepared.plan.token);
      console.log(`sprint20 fight: plan ${JSON.stringify(summarize(plan))}`);
      if (!plan.ok) throw new Error(plan.error);
      for (const bs of [b, c]) {
        await bs.waitForState((s) => s.map?.id === MAP && s.map.loaded);
      }
      expect(manager.snapshot().activeId).toBe("h1");

      // Grupo débil de T2 en la celda de la principal y ataque.
      const start = harness.log.mark();
      const before = new Set(gm.state.actors.keys());
      await admin(gm, "SPAWN 31,2,2", { quietMs: 500 });
      await gm.waitForState(
        (s) =>
          [...s.actors.values()].some(
            (x) => x.kind === "monsterGroup" && !before.has(x.id),
          ),
        { timeoutMs: 5000 },
      );
      const group = [...gm.state.actors.values()].find(
        (x) => x.kind === "monsterGroup" && !before.has(x.id),
      );
      if (group === undefined) throw new Error("el SPAWN no creó un grupo");
      const attackMark = harness.log.mark();
      expect(gm.do({ type: "attackGroup", groupId: group.id }).ok).toBe(true);

      // `GJK` en las tres antes de 3 s desde el ataque.
      const t0 =
        lines(harness, gm, attackMark, "out")[0]?.t ?? harness.clock.now();
      const joins: Record<string, number> = {};
      await Promise.all(
        all.map(async (bs) => {
          await bs.waitForState(
            (s) => s.fight?.phase === "placement" && s.fight.myTeam !== null,
            { timeoutMs: 10_000 },
          );
          const gjk = lines(harness, bs, attackMark, "in").find((e) =>
            e.line.startsWith("GJK"),
          );
          joins[bs.id] = (gjk?.t ?? t0) - t0;
        }),
      );
      console.log(
        `sprint20 fight: GJK respecto al ataque (ms) ${JSON.stringify(joins)}`,
      );
      for (const bs of all) {
        const gjk = lines(harness, bs, attackMark, "in").find((e) =>
          e.line.startsWith("GJK"),
        ) as LineEntry;
        expect(gjk, `GJK de ${bs.id}`).toBeDefined();
        expect(gjk.t - t0).toBeLessThan(3000);
      }

      // `GR1` solo desde la principal (las secundarias no hacen nada para entrar).
      expect(gm.do({ type: "fightReady", ready: true }).ok).toBe(true);
      await Promise.all(
        all.map((bs) =>
          bs.waitForState((s) => s.fight?.phase === "active", {
            timeoutMs: 10_000,
          }),
        ),
      );
      const gs = all.map((bs) =>
        lines(harness, bs, start, "in").some((e) => /^GS/.test(e.line)),
      );
      expect(gs).toEqual([true, true, true]);
      const gr = IDS.map((id) =>
        lines(harness, team.bot(id), start, "out").filter((e) =>
          /^GR/.test(e.line),
        ),
      );
      expect(gr[0]?.map((e) => e.line)).toEqual(["GR1"]);
      expect(gr[1]).toEqual([]);
      expect(gr[2]).toEqual([]);
      // El `GA300` a menos de 500 ms de un `GR` provoca kick.
      await sleep(harness, 500);

      // Instantes (reloj del arnés) de cada `GTS` propio y de cada cambio de `activeId`.
      const gtsAt: Array<{ id: SessionId; at: number }> = [];
      const offLog = harness.log.subscribe((e) => {
        if (e.kind !== "line" || e.dir !== "in") return;
        const m = /^GTS(-?\d+)\|/.exec(e.line);
        if (m !== null && Number(m[1]) === ownId(team.bot(e.sessionId))) {
          gtsAt.push({ id: e.sessionId, at: harness.clock.now() });
        }
      });
      let lastActive = manager.snapshot().activeId;
      const activeAt: Array<{ id: SessionId | null; at: number }> = [
        { id: lastActive, at: Number.NEGATIVE_INFINITY },
      ];
      const offActive = manager.on("change", () => {
        const now = manager.snapshot().activeId;
        if (now === lastActive) return;
        lastActive = now;
        activeAt.push({ id: now, at: harness.clock.now() });
      });

      // Bucle de turnos: cada sesión juega el suyo, con la vista saltando al héroe.
      const lastSerial = new Map<SessionId, number>(IDS.map((id) => [id, 0]));
      const switches: string[] = [];
      let myTurns = 0;
      let attacks = 0;
      const passes: Array<{ id: SessionId; mark: number; end: number }> = [];
      while (!isEnded(gm) && !forced) {
        const next = await Promise.race([
          ...all.map((bs) =>
            bs
              .waitForState(
                (s) =>
                  selectIsMyTurn(s) &&
                  (s.fight?.turnSerial ?? 0) > (lastSerial.get(bs.id) ?? 0),
                { timeoutMs: 45_000 },
              )
              .then(() => bs as BotSession | "end"),
          ),
          gm
            .waitForState(
              (s) => s.fight === null || s.fight.phase === "ended",
              { timeoutMs: 45_000 },
            )
            .then(() => "end" as const),
        ]);
        if (next === "end") break;
        const bs = next;
        const serial = bs.state.fight?.turnSerial ?? 0;
        lastSerial.set(bs.id, serial);
        // Ronda 5 (cuatro luchadores por ronda): se termina con ENDFIGHT.
        if (serial > 20) {
          forced = true;
          break;
        }
        myTurns++;
        // La vista salta al héroe que juega antes de 500 ms.
        const gts = lines(harness, bs, start, "in")
          .filter((e) => /^GTS/.test(e.line))
          .at(-1) as LineEntry;
        if (manager.snapshot().activeId !== bs.id) {
          await new Promise<void>((resolve) => {
            const timer = harness.clock.setTimeout(() => {
              off();
              resolve();
            }, 500);
            const off = manager.on("change", () => {
              if (manager.snapshot().activeId !== bs.id) return;
              harness.clock.clearTimeout(timer);
              off();
              resolve();
            });
          });
        }
        expect(
          manager.snapshot().activeId,
          `activeId en el turno ${serial}`,
        ).toBe(bs.id);
        void gts;

        const turnMark = bs.mark();
        const enemy = adjacentEnemy(bs);
        if (enemy !== null && !isEnded(bs)) {
          // Dentro del primer medio segundo del combate sería kick; ya se esperó.
          const r = bs.do({ type: "weaponAttack", cell: enemy });
          if (r.ok) {
            attacks++;
            await Promise.race([
              bs.waitForState(
                (s) => s.fight === null || s.fight.phase === "ended",
                { timeoutMs: 8000 },
              ),
              bs.waitForState((s) => s.pending.fight.castOpenSince === null, {
                timeoutMs: 8000,
              }),
            ]).catch(() => undefined);
            await waitForOut(
              bs,
              new RegExp(`^GA303${enemy}$`),
              turnMark,
              3000,
            ).catch(() => undefined);
          }
        }
        if (isEnded(bs)) break;
        const passMark = bs.mark();
        const queued = bs.do({ type: "passTurn" });
        if (!queued.ok) throw new Error(`passTurn rechazado: ${queued.reason}`);
        await Promise.race([
          bs.waitForPacket(
            (p) => p.kind === "fight.turnEnd" && p.id === ownId(bs),
            { since: passMark, timeoutMs: 10_000 },
          ),
          gm.waitForState(
            (st) => st.fight === null || st.fight.phase === "ended",
            { timeoutMs: 10_000 },
          ),
        ]);
        passes.push({ id: bs.id, mark: passMark, end: bs.mark() });
      }
      if (forced && !isEnded(gm)) {
        await admin(gm, "ENDFIGHT 1", { quietMs: 300 });
      }
      await Promise.all(
        all.map((bs) =>
          bs.waitForState(
            (s) => s.fight === null || s.fight.phase === "ended",
            {
              timeoutMs: 15_000,
            },
          ),
        ),
      );
      offLog();
      offActive();
      // Latencia de cada salto: del `GTS` propio a que `activeId` sea esa sesión.
      for (const g of gtsAt) {
        const hit = activeAt.find((a) => a.id === g.id && a.at >= g.at - 5);
        const prior = activeAt.filter((a) => a.at < g.at).at(-1);
        // Si ya era la activa (turnos seguidos de la misma sesión) la latencia es 0.
        switches.push(
          `${g.id}+${hit === undefined || prior?.id === g.id ? 0 : Math.max(0, hit.at - g.at)}ms`,
        );
      }
      console.log(
        `sprint20 fight: turnos de héroes=${myTurns}; ataques=${attacks}; ENDFIGHT=${forced}; salto de vista tras GTS=${JSON.stringify(switches)}`,
      );

      // `GE` en las tres y vuelta al mundo; la vista vuelve a `h1`.
      for (const bs of all) {
        const ge = lines(harness, bs, start, "in").find((e) =>
          e.line.startsWith("GE"),
        );
        expect(ge, `GE de ${bs.id}`).toBeDefined();
        await bs.waitForState(
          (s) =>
            s.phase === "world" && s.fight === null && s.map?.loaded === true,
          { timeoutMs: 15_000 },
        );
      }
      await new Promise<void>((resolve) => {
        if (manager.snapshot().activeId === "h1") return resolve();
        const timer = harness.clock.setTimeout(resolve, 3000);
        const off = manager.on("change", () => {
          if (manager.snapshot().activeId !== "h1") return;
          harness.clock.clearTimeout(timer);
          off();
          resolve();
        });
      });
      expect(manager.snapshot().activeId).toBe("h1");
      expect(myTurns).toBeGreaterThan(0);

      // Ninguna sesión mandó `Gt` fuera de su turno: antes de cada `Gt`, lo último que vio la sesión
      // sobre su propio turno es su `GTS` (no su `GTF`, ni nada).
      for (const id of IDS) {
        const bs = team.bot(id);
        const own = ownId(bs);
        let playing = false;
        for (const e of harness.log.entries) {
          if (e.kind !== "line" || e.sessionId !== id || e.seq < start)
            continue;
          if (e.dir === "in" && e.line.startsWith(`GTS${own}|`)) playing = true;
          else if (e.dir === "in" && e.line.startsWith(`GTF${own}`))
            playing = false;
          else if (e.dir === "in" && e.line.startsWith("GE")) playing = false;
          else if (e.dir === "out" && e.line === "Gt") {
            expect(playing, `Gt de ${id} fuera de turno (seq ${e.seq})`).toBe(
              true,
            );
          }
        }
        expect(
          passes.filter((p) => p.id === id).length,
          `turnos de ${id}`,
        ).toBeGreaterThan(0);
      }
    } finally {
      if (open !== null) {
        const team = open;
        open = null;
        await cleanTeam(team);
      }
      await restoreWorld(world);
    }
  }, 300_000);
});
