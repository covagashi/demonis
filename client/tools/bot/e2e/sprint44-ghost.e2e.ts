/**
 * E2E del sprint 44 (Kolizeum con fantasmas) contra Demonis REAL en docker. Proyecto Vitest `e2e`
 * (`pnpm exec vitest run --project e2e sprint44`); `pnpm check` no lo ejecuta. Protocolo:
 * `docs/pvp-fantasma.md`, «Protocolo».
 *
 * Requisitos del servidor de pruebas (`game/config.properties` del Docker): `league.enabled=true`,
 * `league.queue.wait_seconds=30` y `league.same_ip_allowed=true` (los bots salen todos de
 * 127.0.0.1 y la regla «misma IP no se empareja» impediría el caso en vivo).
 *
 * Personajes: `dctest1`/Dcuno (MJ, nivel 200) solo administra, porque `LEVEL` no baja niveles.
 * Pelean `dctest2`/Dcdos y `dctest3`/Dctres, subidos a nivel 30 (mínimo de la liga 20, mismo
 * rango de nivel) y con el Elo igualado a 1000 con `.liga elo` (comando `POINTS`). Cada ejecución
 * gasta 2 de los 20 ataques diarios de Dcdos y 1 de Dctres.
 *
 *  (a) Solo Dcdos entra en la cola. A los ~30 s recibe `YKZ|M|ghost|...` (el fantasma es el de
 *      Dctres, que está conectado y fuera de la cola), pelea (pasa turnos hasta que acaba) y recibe
 *      `YKZ|E`. Dctres recibe `YKZ|D` con el resultado de la defensa de su fantasma.
 *  (b) Dcdos y Dctres entran a la vez: los dos reciben `YKZ|M|live|...` con el otro como rival y,
 *      al acabar, `YKZ|E` con modo `live`.
 */

import { selectIsMyTurn } from "@dc/game-core";
import { beforeAll, describe, expect, it } from "vitest";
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
import { clearLeagueFights } from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";

const LEVEL = 30;
/** Espera en vivo del servidor (`league.queue.wait_seconds`) más margen. */
const GHOST_WAIT_MS = 30_000 + 15_000;
const FIGHT_MS = 5 * 60_000;

async function prepare(t: Team): Promise<void> {
  // Dcuno (MJ, nivel 200) solo administra: `LEVEL` no baja niveles, así que pelean Dcdos y Dctres.
  await admin(t.a, `LEVEL ${LEVEL} Dcdos`, { quietMs: 500 });
  await admin(t.a, `LEVEL ${LEVEL} Dctres`, { quietMs: 500 });
  await t.b.waitForState((s) => (s.character?.level ?? 0) >= LEVEL, {
    timeoutMs: 5_000,
  });
  await t.c.waitForState((s) => (s.character?.level ?? 0) >= LEVEL, {
    timeoutMs: 5_000,
  });
  // Mismo Elo para los dos; el comando solo existe con la liga encendida.
  sendBM(t.a, ".liga elo Dcdos 1000");
  await sleep(t.h, 600);
  sendBM(t.a, ".liga elo Dctres 1000");
  await sleep(t.h, 600);
  // El fantasma de Dctres existe desde que tiene fila en la liga (la configuración la crea) e
  // instantánea (se guarda al guardar el personaje, también tras `LEVEL`).
  const info = t.c.mark();
  expect(t.c.do({ type: "leagueInfo" }).ok).toBe(true);
  await waitLine(t.c, /^YKZ\|R\|/, info);
  const config = t.c.mark();
  expect(t.c.do({ type: "leagueConfigure", profile: "a", spells: [] }).ok).toBe(
    true,
  );
  await waitLine(t.c, /^YKZ\|C\|a\|/, config);
}

/** Con `DC_E2E_DUMP=1`, vuelca las líneas de la liga y del combate (para depurar). */
function dump(t: Team): void {
  if (process.env.DC_E2E_DUMP !== "1") return;
  for (const e of entries(t, 0)) {
    if (/^(YKZ|GJK|GE|GTS|GTF|GA|GIC|GS)/.test(e.line)) {
      console.log("DUMP", JSON.stringify(e));
    }
  }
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
  // La liga no empareja más de 3 veces al día a la misma pareja: los combates de otras pasadas de hoy
  // entre Dcdos y Dctres se borran antes (con reinicio del game si había alguno), sprint 62.
  beforeAll(async () => {
    const cleared = await clearLeagueFights(["Dcdos", "Dctres"]);
    if (cleared > 0) {
      console.log(
        `sprint44: ${cleared} combates previos de Dcdos y Dctres borrados`,
      );
    }
  }, 400_000);

  it(
    "sprint44 ghost fight when nobody else is queued",
    async () => {
      const t = await openTeam({ accounts: 3, heroes: false });
      const a = t.b;
      const b = t.c;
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
        expect(match.line).toContain("|Dctres|");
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
          /^YKZ\|D\|Dcdos\|\d+\|\d+\|[01]\|[+-]\d+\|\d+\|[0-5]$/,
          markOwner,
          "in",
          30_000,
        );
        expect(b.state.demonis.league.liveDefenses[0]?.attacker).toBe("Dcdos");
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
        dump(t);
        await closeTeam(t);
      }
    },
    6 * 60_000,
  );

  it(
    "sprint44 live fight when two compatible players queue together",
    async () => {
      const t = await openTeam({ accounts: 3, heroes: false });
      const a = t.b;
      const b = t.c;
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
            /^YKZ\|M\|live\|\d+\|Dctres\|\d+\|\d+\|\d+\|[0-5]$/,
            markA,
            "in",
            20_000,
          ),
          waitLine(
            b,
            /^YKZ\|M\|live\|\d+\|Dcdos\|\d+\|\d+\|\d+\|[0-5]$/,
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
        dump(t);
        await closeTeam(t);
      }
    },
    6 * 60_000,
  );
});
