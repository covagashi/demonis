/**
 * record-sprint50  (sprint 50, combate)
 *
 * Graba con el bot contra Demonis REAL (docker) la casilla enseñada a un compañero y el objetivo
 * de un reto, en formato C9 anonimizado: `dctest1`/Dcuno (MJ) ataca un grupo creado con `SPAWN` y
 * `dctest2`/Dcdos se une a su bando (`joinFight`, `GA903<pelea>;<jefe>`). En la colocación Dcuno
 * enseña la celda de Dcdos (`fightShowCell`, `Gf<celda>`) y los dos reciben `Gf<id>|<celda>`
 * (`fight/Fight.java:2955-2968`). Al empezar la pelea llega el reto (`Gd`) y Dcuno pide su objetivo
 * (`fightChallengeTarget`, `Gdi<reto>`); si el reto tiene objetivo, el servidor le contesta solo a
 * él con `Gf<objetivo>|<celda>` (`fight/Challenge.java:116-123`), además del `Gf` que manda a todo
 * el equipo al empezar el reto (`showCibleToFight`, `:125-160`). Los retos son al azar: se repite
 * la pelea hasta 6 veces hasta dar con uno con objetivo. Acaba con `ENDFIGHT` y deja a los dos en
 * casa (`closeTeam`). Guarda `fixtures/golden/fight/challenge-target.jsonl`.
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint50.ts`.
 */

import { admin } from "../src/flows/admin";
import type { BotSession } from "../src/session";
import {
  closeTeam,
  dump,
  entries,
  HOME,
  openTeam,
  ownId,
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

/** Tres larvas de nivel 2 (`SPAWN <id>,<min>,<max>[;...]`): hace falta más de un monstruo. */
const SPAWN = "31,2,2;31,2,2;31,2,2";
const TRIES = 6;

async function spawnAndAttack(t: Team): Promise<number> {
  const gm = t.a;
  const before = new Set(gm.state.actors.keys());
  await admin(gm, `SPAWN ${SPAWN}`, { quietMs: 500 });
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
  const r = gm.do({ type: "attackGroup", groupId: group.id });
  if (!r.ok) throw new Error(`attackGroup rechazado: ${r.reason}`);
  await gm.waitForState((s) => s.fight?.phase === "placement", {
    timeoutMs: 15_000,
  });
  return group.id;
}

async function joinAsAlly(t: Team, b: BotSession): Promise<void> {
  const leader = ownId(t.a);
  await b.waitForState(
    (s) =>
      [...s.world.mapScene.fightFlags.values()].some((f) =>
        f.sides.some((side) => side.id === leader),
      ),
    { timeoutMs: 10_000 },
  );
  const flag = [...b.state.world.mapScene.fightFlags.values()].find((f) =>
    f.sides.some((side) => side.id === leader),
  );
  if (flag === undefined) throw new Error("Dcdos no ve las espadas de Dcuno");
  const r = b.do({
    type: "joinFight",
    fightId: flag.fightId,
    leaderId: leader,
  });
  if (!r.ok) throw new Error(`joinFight rechazado: ${r.reason}`);
  await b.waitForState(
    (s) =>
      s.fight?.phase === "placement" &&
      s.fight.fighters.get(ownId(b))?.cell !== undefined,
    { timeoutMs: 10_000 },
  );
}

async function endFight(t: Team, b: BotSession): Promise<void> {
  const end = t.a.mark();
  await admin(t.a, "ENDFIGHT 1", { quietMs: 300 });
  await t.a.waitForPacket("fight.end", { since: end, timeoutMs: 15_000 });
  for (const bs of [t.a, b]) {
    await bs.waitForState(
      (s) => s.phase === "world" && s.fight === null && s.map?.loaded === true,
      { timeoutMs: 20_000 },
    );
  }
}

async function main(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const b = t.all[1];
  if (b === undefined) throw new Error("falta la segunda cuenta");
  const gm = t.a;
  const notes: string[] = [];
  try {
    for (let attempt = 1; attempt <= TRIES; attempt++) {
      await tp(t, gm, HOME.mapId, HOME.cellId);
      await tp(t, b, HOME.mapId, -1);
      await sleep(t.h, 800);
      const mark = t.h.log.mark();
      await spawnAndAttack(t);
      await joinAsAlly(t, b);
      // T2: Dcuno enseña la celda de Dcdos; la marca le llega también al compañero.
      const cell = b.state.fight?.fighters.get(ownId(b))?.cell ?? -1;
      const shown = gm.do({ type: "fightShowCell", cell });
      if (!shown.ok)
        throw new Error(`fightShowCell rechazado: ${shown.reason}`);
      const flagRe = new RegExp(`^Gf${ownId(gm)}\\|${cell}$`);
      await waitLine(gm, flagRe, mark);
      const seen = await waitLine(b, flagRe, mark);
      console.log(`Dcdos ve la marca: ${seen.line}`);
      const flagged = b.state.fight?.events.some(
        (e) => e.action.t === "flag" && e.action.cell === cell,
      );
      if (flagged !== true) throw new Error("Dcdos no tiene el hito flag");
      // Empieza la pelea: llega el reto.
      for (const bs of [gm, b]) bs.do({ type: "fightReady", ready: true });
      await gm.waitForState(
        (s) => s.fight?.phase === "active" && s.fight.challenges.length > 0,
        { timeoutMs: 20_000 },
      );
      const challenge = gm.state.fight?.challenges[0];
      if (challenge === undefined) throw new Error("sin reto");
      console.log(
        `reto ${challenge.type}, objetivo ${challenge.targetId ?? "ninguno"}`,
      );
      if (challenge.targetId === null) {
        notes.push(`intento ${attempt}: reto ${challenge.type} sin objetivo`);
        await endFight(t, b);
        continue;
      }
      const ask = gm.mark();
      const asked = gm.do({
        type: "fightChallengeTarget",
        challengeType: challenge.type,
      });
      if (!asked.ok) throw new Error(`fightChallengeTarget: ${asked.reason}`);
      const target = await waitLine(
        gm,
        new RegExp(`^Gf${challenge.targetId}\\|\\d+$`),
        ask,
      );
      console.log(`objetivo del reto: ${target.line}`);
      await sleep(t.h, 600);
      // Al empezar el reto el servidor ya enseña el objetivo a todo el equipo
      // (`showCibleToFight`, `Challenge.java:125-160`); la respuesta a `Gdi` solo le llega a quien
      // lo pide: Dcuno tiene dos `Gf` del objetivo y Dcdos uno.
      const count = (bs: BotSession): number =>
        entries(t, mark, [bs]).filter(
          (e) =>
            e.dir === "in" && e.line.startsWith(`Gf${challenge.targetId}|`),
        ).length;
      console.log(`Gf del objetivo: Dcuno ${count(gm)}, Dcdos ${count(b)}`);
      if (count(gm) !== count(b) + 1) {
        notes.push("la respuesta a Gdi no llegó solo a quien la pidió");
      }
      const out = dump(
        t,
        mark,
        [gm, b],
        "golden/fight/challenge-target.jsonl",
        {
          filter: (e) =>
            /^(GJK|GP|Gc|Gt|GA;?90|Gf|Gd|GR|GS|GTL|GIC)/.test(e.line),
        },
      );
      console.log(`${out.file}: ${out.lines} líneas (${out.inLines} in)`);
      await endFight(t, b);
      break;
    }
  } finally {
    for (const n of notes) console.log(`NOTA ${n}`);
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
