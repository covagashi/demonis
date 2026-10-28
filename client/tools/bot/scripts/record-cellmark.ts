/**
 * record-cellmark  (sprint 32, revisión final)
 *
 * Graba con el bot contra Demonis REAL (docker) un `Gf` S→C: `dctest1` (Dcuno, MJ) abre una
 * pelea contra un grupo creado con `SPAWN`, señala su propia celda durante la colocación
 * (`Gf<celda>` C→S, `game/GameClient.java:7285-7299`, `setFlag`) y el servidor responde a su
 * equipo `Gf<id>|<celda>` (`fight/Fight.java:2945-2960`, `common/SocketManager.java:1904-1910`).
 * Guarda solo las líneas `Gf` (C9 anonimizado) en `fixtures/golden/fight/cellmark.jsonl`, acaba
 * la pelea con `ENDFIGHT` y deja al personaje en casa con `resetCharacter`. Se ejecuta desde
 * `client/`: `pnpm exec tsx tools/bot/scripts/record-cellmark.ts`.
 */

import { admin } from "../src/flows/admin";
import { closeTeam, dump, openTeam, ownId, waitLine } from "./sprint20-lib";

/** Mismo grupo que `record-sprint20.ts` (`SPAWN <idMonstruo>,<nivelMin>,<nivelMax>`). */
const SPAWN = "31,2,2";

async function main(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const gm = t.a;
  try {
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
    await gm.waitForState(
      (s) =>
        s.fight?.phase === "placement" &&
        s.fight.fighters.get(ownId(gm))?.cell !== undefined,
      { timeoutMs: 10_000 },
    );
    const cell = gm.state.fight?.fighters.get(ownId(gm))?.cell;
    if (cell === undefined) throw new Error("sin celda en la colocación");
    const mark = gm.mark();
    t.h.transport.send(gm.id, `Gf${cell}`);
    const reply = await waitLine(gm, /^Gf-?\d+\|\d+$/, mark);
    console.log(`Gf: ${reply.line}`);
    const out = dump(t, mark, [gm], "golden/fight/cellmark.jsonl", {
      filter: (e) => e.line.startsWith("Gf"),
    });
    console.log(`${out.file}: ${out.lines} líneas (${out.inLines} in)`);
    // Como `endFight` de `record-sprint20.ts`: la pelea se acaba ya empezada.
    gm.do({ type: "fightReady", ready: true });
    await gm.waitForState((s) => s.fight?.phase === "active", {
      timeoutMs: 10_000,
    });
    const end = gm.mark();
    await admin(gm, "ENDFIGHT 1", { quietMs: 300 });
    await gm.waitForPacket("fight.end", { since: end, timeoutMs: 10_000 });
    await gm.waitForState(
      (s) => s.phase === "world" && s.fight === null && s.map?.loaded === true,
      { timeoutMs: 15_000 },
    );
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
