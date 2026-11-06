/**
 * E2E del sprint 44 (Kolizeum con fantasmas) contra Demonis REAL en docker, con `dctest1`/Dcuno
 * (MJ) y `dctest2`/Dcdos. Proyecto Vitest `e2e` (`pnpm exec vitest run --project e2e sprint44`);
 * `pnpm check` no lo ejecuta. NO SE HA EJECUTADO: lo escribió `s44_cliente` mientras el servidor de
 * la liga (`server/game/src/feature/league/`) aún no existía; hay que pasarlo en cuanto el Docker
 * de `server/` lo traiga. Protocolo: `docs/pvp-fantasma.md`, «Protocolo».
 *
 * Requisitos del servidor de pruebas (`game/config.properties` del Docker):
 *  - `league.enabled=true` y `league.queue.wait_seconds=30` (los de fábrica del Docker de pruebas).
 *  - Para el caso (b), que dos bots de la misma máquina puedan emparejarse en vivo: la regla
 *    «misma IP no se empareja» (`docs/pvp-fantasma.md`, «Límites y anti abuso») tiene que estar
 *    apagada en ese Docker. Si no hay interruptor, el caso (b) no puede pasar desde un solo equipo.
 *
 * Personajes: nivel 20 o más (mínimo de la liga) y del mismo rango de nivel
 * (`max(10, nivel * 15 %)`). El test sube a Dcuno y a Dcdos a nivel 30 con `LEVEL` desde Dcuno
 * (MJ) y los deja así: `resetCharacter` no baja el nivel. Cada combate cuenta como ataque del día
 * (20 por personaje, `league.attacks.per_day`): tras unas cuantas ejecuciones seguidas hay que
 * esperar al día siguiente o subir el límite del Docker. El Elo se iguala a 1000 con
 * `.liga elo` (comando `POINTS`) para que la ventana de emparejamiento no lo impida.
 *
 *  (a) Solo Dcuno entra en la cola. A los ~30 s recibe `YKZ|M|ghost|...` (el fantasma es el de
 *      Dcdos, que está conectado y fuera de la cola), pelea (pasa turnos hasta que acaba) y recibe
 *      `YKZ|E`. Dcdos recibe `YKZ|D` con el resultado de la defensa de su fantasma.
 *  (b) Dcuno y Dcdos entran a la vez: los dos reciben `YKZ|M|live|...` con el otro como rival y,
 *      al acabar, `YKZ|E` con modo `live`.
 */

import { selectIsMyTurn } from "@dc/game-core";
import { describe, expect, it } from "vitest";
import {
  closeTeam,
  entries,
  openTeam,
  sendBM,
  sleep,
  type Team,
  waitLine,
} from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import type { BotSession } from "../src/session";

const LEVEL = 30;
/** Espera en vivo del servidor (`league.queue.wait_seconds`) más margen. */
const GHOST_WAIT_MS = 30_000 + 15_000;
const FIGHT_MS = 5 * 60_000;

async function prepare(t: Team): Promise<void> {
  await admin(t.a, `LEVEL ${LEVEL} Dcuno`, { quietMs: 500 });
  await admin(t.a, `LEVEL ${LEVEL} Dcdos`, { quietMs: 500 });
  await t.a.waitForState((s) => (s.character?.level ?? 0) >= LEVEL, {
    timeoutMs: 5_000,
  });
  await t.b.waitForState((s) => (s.character?.level ?? 0) >= LEVEL, {
    timeoutMs: 5_000,
  });
  // Mismo Elo para los dos; el comando solo existe con la liga encendida.
  sendBM(t.a, ".liga elo Dcuno 1000");
  await sleep(t.h, 600);
  sendBM(t.a, ".liga elo Dcdos 1000");
  await sleep(t.h, 600);
  // El fantasma de Dcdos existe desde que tiene configuración: el perfil guarda la instantánea.
  const info = t.b.mark();
  expect(t.b.do({ type: "leagueInfo" }).ok).toBe(true);
  await waitLine(t.b, /^YKZ\|R\|/, info);
  const config = t.b.mark();
  expect(t.b.do({ type: "leagueConfigure", profile: "a", spells: [] }).ok).toBe(
    true,
  );
  await waitLine(t.b, /^YKZ\|C\|a\|/, config);
}

/** Pasa el turno hasta que la pelea acaba (el servidor la cierra con `GE`). */
async function playUntilEnd(bs: BotSession): Promise<void> {
  await bs.waitForState((s) => s.fight !== null, { timeoutMs: 20_000 });
  // El fantasma se coloca y se marca listo solo; el jugador, no.
  bs.do({ type: "fightReady", ready: true });
  let last = 0;
  const deadline = Date.now() + FIGHT_MS;
  while (Date.now() < deadline) {
    await bs.waitForState(
      (s) =>
        s.fight === null ||
        s.fight.phase === "ended" ||
        (selectIsMyTurn(s) && (s.fight.turnSerial ?? 0) > last),
      { timeoutMs: 60_000 },
    );
    const fight = bs.state.fight;
    if (fight === null || fight.phase === "ended") return;
    last = fight.turnSerial ?? 0;
    bs.do({ type: "passTurn" });
  }
  throw new Error("la pelea de la liga no acabó a tiempo");
}

describe("sprint44", () => {
  it(
    "sprint44 ghost fight when nobody else is queued",
    async () => {
      const t = await openTeam({ accounts: 2, heroes: false });
      const { a, b } = t;
      try {
        await prepare(t);

        const mark = a.mark();
        const markOwner = b.mark();
        const joined = a.do({ type: "leagueJoin" });
        expect(joined.ok).toBe(true);
        await waitLine(a, /^YKZ\|S\|live\|/, mark);

        // A los ~30 s: rival fantasma (la cola avisa antes con `S|ghost`).
        const match = await waitLine(
          a,
          /^YKZ\|M\|ghost\|\d+\|[^|]+\|\d+\|\d+\|\d+\|[0-5]$/,
          mark,
          "in",
          GHOST_WAIT_MS,
        );
        expect(match.line).toContain("|Dcdos|");
        expect(a.state.demonis.league.match?.mode).toBe("ghost");
        // `M` llega antes del `GJK` del combate.
        const gjk = await waitLine(a, /^GJK/, mark);
        expect(gjk.seq).toBeGreaterThan(match.seq);

        await playUntilEnd(a);
        const result = await waitLine(
          a,
          /^YKZ\|E\|ghost\|[01]\|[+-]\d+\|\d+\|[0-5]$/,
          mark,
          "in",
          30_000,
        );
        expect(a.state.demonis.league.result?.mode).toBe("ghost");
        // El servidor manda `R` otra vez tras cada combate puntuado.
        await waitLine(a, /^YKZ\|R\|/, result.seq);

        // El dueño del fantasma, conectado, recibe la defensa con el atacante y el cambio de Elo.
        const defense = await waitLine(
          b,
          /^YKZ\|D\|Dcuno\|\d+\|\d+\|[01]\|[+-]\d+\|\d+\|[0-5]$/,
          markOwner,
          "in",
          30_000,
        );
        expect(b.state.demonis.league.liveDefenses[0]?.attacker).toBe("Dcuno");
        // El resultado del atacante y de la defensa son las dos caras de la misma pelea.
        const won = /^YKZ\|E\|ghost\|([01])\|/.exec(result.line)?.[1];
        const ghostWon = /^YKZ\|D\|[^|]+\|\d+\|\d+\|([01])\|/.exec(
          defense.line,
        )?.[1];
        expect(ghostWon).toBe(won === "1" ? "0" : "1");

        // La cola queda libre.
        await a.waitForState((s) => s.demonis.league.queue.status === "idle", {
          timeoutMs: 10_000,
        });
      } finally {
        await closeTeam(t);
      }
    },
    6 * 60_000,
  );

  it(
    "sprint44 live fight when two compatible players queue together",
    async () => {
      const t = await openTeam({ accounts: 2, heroes: false });
      const { a, b } = t;
      try {
        await prepare(t);

        const markA = a.mark();
        const markB = b.mark();
        expect(a.do({ type: "leagueJoin" }).ok).toBe(true);
        expect(b.do({ type: "leagueJoin" }).ok).toBe(true);

        // La cola empareja en vivo cada 2 s: mucho antes de los 30 s del fantasma.
        const [matchA, matchB] = await Promise.all([
          waitLine(
            a,
            /^YKZ\|M\|live\|\d+\|Dcdos\|\d+\|\d+\|\d+\|[0-5]$/,
            markA,
            "in",
            20_000,
          ),
          waitLine(
            b,
            /^YKZ\|M\|live\|\d+\|Dcuno\|\d+\|\d+\|\d+\|[0-5]$/,
            markB,
            "in",
            20_000,
          ),
        ]);
        expect(matchA.line).not.toContain("|ghost|");
        expect(matchB.line).not.toContain("|ghost|");

        await Promise.all([playUntilEnd(a), playUntilEnd(b)]);
        const [resultA, resultB] = await Promise.all([
          waitLine(
            a,
            /^YKZ\|E\|live\|[01]\|[+-]\d+\|\d+\|[0-5]$/,
            markA,
            "in",
            30_000,
          ),
          waitLine(
            b,
            /^YKZ\|E\|live\|[01]\|[+-]\d+\|\d+\|[0-5]$/,
            markB,
            "in",
            30_000,
          ),
        ]);
        // Uno gana y el otro pierde (no hay empates).
        const flag = (line: string): string | undefined =>
          /^YKZ\|E\|live\|([01])\|/.exec(line)?.[1];
        expect(flag(resultA.line)).not.toBe(flag(resultB.line));
        // Nadie recibe `D`: contra un jugador en vivo no hay fantasma que defienda.
        expect(
          entries(t, markA, [a, b], "in").filter((e) =>
            e.line.startsWith("YKZ|D|"),
          ),
        ).toEqual([]);
      } finally {
        await closeTeam(t);
      }
    },
    6 * 60_000,
  );
});
