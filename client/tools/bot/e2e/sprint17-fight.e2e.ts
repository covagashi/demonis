/**
 * E2E del sprint 17 (T7) contra Demonis REAL en docker. PENDIENTE-SERVIDOR: necesita el servidor
 * levantado (`cd ../server && docker compose up -d`) y `pnpm bot setup` hecho una vez.
 * Proyecto Vitest `e2e` (`pnpm exec vitest run --project e2e sprint17`); `pnpm check` no lo ejecuta.
 *
 * Usa la `Session` de `game-core`: los `GKK`, el `Gt` y el `GC1` salen del programador de la
 * sesión, no del test. Las esperas son `waitForPacket`/`waitForState`/`waitForOut`, sin `sleep`.
 * Con `DC_RECORD_SCENARIOS=1` escribe `fixtures/scenarios/fight-{duel,pvm}.jsonl` y con
 * `DC_RECORD_GOLDEN=1` los goldens `fixtures/golden/fight/{duel,pvm}.jsonl` (formato C9
 * anonimizado, sin las líneas de la consola de admin `BA`/`BAT`).
 * Cada test deja a los personajes en casa con `resetCharacter()`.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  type LangData,
  type SessionState,
  selectIsMyTurn,
  selectPlayedId,
  selectReachable,
  selectSpellCast,
} from "@dc/game-core";
import { distance } from "@dc/game-core/rules";
import {
  anonymizeRecord,
  DEFAULT_PARSE_CONTEXT,
  parseServer,
  serializeRecord,
} from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import { type BotHarness, createBotHarness } from "../src/harness";
import type { LogEntry } from "../src/recordingTransport";
import { type BotSession, createBotSession } from "../src/session";

const FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "fixtures",
);
const RECORD_SCENARIOS = process.env.DC_RECORD_SCENARIOS === "1";
const RECORD_GOLDEN = process.env.DC_RECORD_GOLDEN === "1";

const MAP = 10000;
const WIDTH = 15;

/** Fila `l1` de Pression (141) del lang real: 5 PA, alcance 1 a 2, línea de visión, zona `Pa`. */
const LANG: LangData = {
  spells: {
    S: {
      "141": {
        l1: [
          [],
          [],
          5,
          1,
          2,
          40,
          100,
          false,
          true,
          false,
          false,
          0,
          0,
          0,
          0,
          "PaPa",
          [],
          [1, 3, 18, 19, 41],
          1,
          false,
        ],
      },
    },
  },
};

const isEnded = (s: SessionState): boolean =>
  s.fight === null || s.fight.phase === "ended";

const harnesses: BotHarness[] = [];

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.close();
});

function newHarness(): BotHarness {
  const h = createBotHarness();
  harnesses.push(h);
  return h;
}

type LineEntry = Extract<LogEntry, { kind: "line" }>;

const isConsole = (e: LineEntry): boolean =>
  (e.dir === "out" && e.line.startsWith("BA")) ||
  (e.dir === "in" && e.line.startsWith("BAT"));

/** Líneas de `sessions` desde `since` (sin las de la consola de admin). */
function lines(
  h: BotHarness,
  sessions: readonly BotSession[],
  since: number,
  dir?: "in" | "out",
): LineEntry[] {
  const ids = new Set(sessions.map((s) => s.id));
  return h.log.entries.filter(
    (e): e is LineEntry =>
      e.seq >= since &&
      e.kind === "line" &&
      ids.has(e.sessionId) &&
      !isConsole(e) &&
      (dir === undefined || e.dir === dir),
  );
}

/** Escribe `<carpeta>/<nombre>` con las líneas de `sessions` desde `since`, anonimizadas (C9). */
function writeRecords(
  h: BotHarness,
  sessions: readonly BotSession[],
  since: number,
  file: string,
  sessionAlias: (id: string) => string = (id) => id,
): void {
  const sel = lines(h, sessions, since);
  const t0 = sel[0]?.t ?? 0;
  const text = sel
    .map((e) =>
      serializeRecord(
        anonymizeRecord(
          {
            t: Math.max(0, Math.round(e.t - t0)),
            dir: e.dir,
            s: sessionAlias(e.sessionId),
            ch: e.role ?? "game",
            line: e.line,
          },
          ["dctest"],
        ),
      ),
    )
    .join("\n");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${text}\n`);
}

/** Espera a que la sesión envíe una línea que cumpla `re` desde `since`. */
function waitForOut(
  bs: BotSession,
  re: RegExp,
  since: number,
  timeoutMs = 10_000,
): Promise<LineEntry> {
  return new Promise((resolve, reject) => {
    const found = (e: LogEntry): e is LineEntry =>
      e.kind === "line" &&
      e.sessionId === bs.id &&
      e.dir === "out" &&
      e.seq >= since &&
      re.test(e.line);
    const hit = bs.log.entries.find(found);
    if (hit !== undefined) return resolve(hit);
    const timer = bs.clock.setTimeout(() => {
      off();
      reject(new Error(`waitForOut(${re}): timeout en ${bs.id}`));
    }, timeoutMs);
    const off = bs.log.subscribe((e) => {
      if (!found(e)) return;
      bs.clock.clearTimeout(timer);
      off();
      resolve(e);
    });
  });
}

/** `TP` con la consola y espera al mapa cargado y a la celda (o al `GDK` del mapa nuevo). */
async function tpAndLoad(
  gm: BotSession,
  mapId: number,
  cellId: number,
  target?: BotSession,
): Promise<void> {
  const who = target ?? gm;
  const mark = who.mark();
  const name = target === undefined ? "" : ` ${target.state.character?.name}`;
  await admin(gm, `TP ${mapId} ${cellId}${name}`, { quietMs: 300 });
  if (who.state.map?.id !== mapId || !who.state.map.loaded) {
    await who.waitForPacket("map.loaded", { since: mark, timeoutMs: 10_000 });
  }
  await who.waitForState(
    (s) =>
      s.map?.id === mapId &&
      s.map.loaded &&
      s.actors.get(s.character?.id ?? -1)?.cell === cellId,
    { timeoutMs: 10_000 },
  );
}

/** `resetCharacter` que no tapa el fallo original del test si el reset también falla. */
async function safeReset(target: BotSession, gm: BotSession): Promise<void> {
  try {
    await resetCharacter(target, { admin: gm });
  } catch (err) {
    console.error(`resetCharacter falló: ${(err as Error).message}`);
  }
}

const ownId = (bs: BotSession): number => bs.state.character?.id ?? -1;

const isAction =
  (type: number | readonly number[], actor: number) => (p: unknown) => {
    const x = p as { kind: string; type?: number; actorId?: number | null };
    const types = typeof type === "number" ? [type] : type;
    return (
      x.kind === "move.action" &&
      x.type !== undefined &&
      types.includes(x.type) &&
      x.actorId === actor
    );
  };

function gaId(packet: unknown): number {
  const p = packet as { gaId: number | null };
  if (p.gaId === null) throw new Error("GA sin gaId");
  return p.gaId;
}

/** Celda del luchador más cercano de otro equipo. */
function enemyCell(bs: BotSession): number {
  const fight = bs.state.fight;
  const me = fight?.fighters.get(selectPlayedId(bs.state) ?? -1);
  if (fight === undefined || fight === null || me === undefined) return -1;
  let best = -1;
  let bestD = Number.POSITIVE_INFINITY;
  for (const f of fight.fighters.values()) {
    if (f.team === me.team || f.dead) continue;
    const d = distance(me.cell, f.cell, WIDTH);
    if (d < bestD) {
      bestD = d;
      best = f.cell;
    }
  }
  return best;
}

/** `fightMove` a la celda alcanzable más cercana al enemigo y espera su `GKK` y el estado en reposo. */
async function moveTowardEnemy(
  bs: BotSession,
): Promise<{ gaId: number; gkk: LineEntry } | null> {
  const me = bs.state.fight?.fighters.get(selectPlayedId(bs.state) ?? -1);
  const target = enemyCell(bs);
  if (me === undefined || target < 0) return null;
  let bestCell = -1;
  let bestD = distance(me.cell, target, WIDTH);
  for (const [cell, cost] of selectReachable(bs.state)) {
    if (cost <= 0) continue;
    const d = distance(cell, target, WIDTH);
    if (d >= 1 && d < bestD) {
      bestD = d;
      bestCell = cell;
    }
  }
  if (bestCell < 0) return null;
  const mark = bs.mark();
  const r = bs.do({ type: "fightMove", cell: bestCell });
  if (!r.ok) throw new Error(`fightMove rechazado: ${r.reason}`);
  const move = await bs.waitForPacket(
    isAction(1, selectPlayedId(bs.state) ?? -1),
    {
      since: mark,
      timeoutMs: 5_000,
    },
  );
  const id = gaId(move);
  // El `GKK` de pelea sale del programador al terminar la línea de tiempo.
  const gkk = await waitForOut(bs, new RegExp(`^GKK${id}$`), mark, 10_000);
  await bs.waitForState(
    (s) => s.pending.move.status === "idle" && s.pending.acks.length === 0,
    { timeoutMs: 5_000 },
  );
  return { gaId: id, gkk };
}

/** Lanza el primer hechizo que `checkSpellCast` acepte sobre `cell`; `null` si no hay. */
async function castFirst(bs: BotSession, cell: number): Promise<number | null> {
  for (const spellId of [...bs.state.spells.byId.keys()]) {
    if (!selectSpellCast(bs.state, LANG, spellId, cell).ok) continue;
    const mark = bs.mark();
    const r = bs.do({ type: "castSpell", spellId, cell });
    if (!r.ok) throw new Error(`castSpell rechazado: ${r.reason}`);
    await waitForOut(bs, new RegExp(`^GA300${spellId};${cell}$`), mark);
    // Lanzamiento (300) o fallo crítico (302, `Fight.java:3303-3306`).
    await bs.waitForPacket(
      isAction([300, 302], selectPlayedId(bs.state) ?? -1),
      {
        since: mark,
        timeoutMs: 5_000,
      },
    );
    // `GA;102 -0` (o el cierre a los 1500 ms) deja libre el lanzamiento.
    await bs.waitForState(
      (s) => isEnded(s) || s.pending.fight.castOpenSince === null,
      { timeoutMs: 5_000 },
    );
    return spellId;
  }
  return null;
}

/** `passTurn` y espera al `GTF` propio: el servidor aceptó el `Gt` (su `curAction` estaba libre). */
async function passAndWaitEnd(bs: BotSession): Promise<{ queued: boolean }> {
  const mark = bs.mark();
  const id = selectPlayedId(bs.state) ?? -1;
  const r = bs.do({ type: "passTurn" });
  if (!r.ok) throw new Error(`passTurn rechazado: ${r.reason}`);
  await waitForOut(bs, /^Gt$/, mark, 10_000);
  await bs.waitForPacket((p) => p.kind === "fight.turnEnd" && p.id === id, {
    since: mark,
    timeoutMs: 10_000,
  });
  return { queued: r.queued === true };
}

/** Espera a que sea mi turno con un `turnSerial` mayor que `after`. */
function waitMyTurn(bs: BotSession, after: number): Promise<unknown> {
  return bs.waitForState(
    (s) => selectIsMyTurn(s) && (s.fight?.turnSerial ?? 0) > after,
    { timeoutMs: 40_000 },
  );
}

const malformed = (
  h: BotHarness,
  sessions: readonly BotSession[],
  since: number,
) =>
  lines(h, sessions, since, "in").flatMap((e) => {
    const p = parseServer(e.line, {
      ...DEFAULT_PARSE_CONTEXT,
      fighting: true,
    });
    const q = parseServer(e.line, DEFAULT_PARSE_CONTEXT);
    // Una línea es mala solo si falla en los dos contextos.
    return p.kind === "malformed" && q.kind === "malformed"
      ? [`${p.error}: ${e.line}`]
      : [];
  });

describe("sprint17", () => {
  it("sprint17: duel placement turns spell and leave", async () => {
    const h = newHarness();
    const a = createBotSession(h, "h1", { lang: LANG });
    const b = createBotSession(h, "h2", { lang: LANG });
    await enterWorld(a, { account: "dctest1", character: "Dcuno" });
    await enterWorld(b, { account: "dctest2", character: "Dcdos" });
    const idA = ownId(a);
    const idB = ownId(b);
    try {
      await tpAndLoad(a, MAP, 400);
      await tpAndLoad(a, MAP, 414, b);
      await a.waitForState((s) => s.actors.has(idB), { timeoutMs: 5_000 });
      const start = a.mark();

      // Reto: las dos reciben `GA;900`.
      expect(a.do({ type: "challengePlayer", playerId: idB }).ok).toBe(true);
      await Promise.all([
        a.waitForState((s) => s.duel?.from === idA && s.duel.to === idB),
        b.waitForState((s) => s.duel?.from === idA && s.duel.to === idB),
      ]);
      expect(a.state.duel).toEqual({ from: idA, to: idB });
      expect(b.do({ type: "acceptChallenge", playerId: idA }).ok).toBe(true);
      await Promise.all(
        [a, b].map((s) =>
          s.waitForState(
            (st) => st.fight?.phase === "placement" && st.fight.myTeam !== null,
            { timeoutMs: 10_000 },
          ),
        ),
      ).catch((err: unknown) => {
        // El servidor expulsaba a los dos al aceptar (NPE en `Fight.getMobGroup`, arreglado el 22-oct-2026).
        throw new Error(
          `el duelo no llegó a la colocación (si vuelve el NPE del servidor, ver docs/server-issues.md, «Un duelo expulsa a los dos jugadores»): ${(err as Error).message}`,
        );
      });
      const joinA = lines(h, [a], start, "in").find((e) =>
        e.line.startsWith("GJK"),
      );
      expect(joinA?.line).toBe("GJK2|1|1|0|0|0");
      expect(a.state.fight?.myTeam).toBe(0);
      expect(b.state.fight?.myTeam).toBe(1);

      // Colocación: h1 en 312 (equipo 0) y h2 en 311 (equipo 1), a distancia 2.
      const cellsA = a.state.fight?.placementCells[0] ?? [];
      const cellsB = b.state.fight?.placementCells[1] ?? [];
      console.log(
        `celdas equipo 0: ${cellsA.join(",")}; equipo 1: ${cellsB.join(",")}`,
      );
      expect(cellsA).toContain(312);
      expect(cellsB).toContain(311);
      expect(a.do({ type: "fightPlace", cell: 312 }).ok).toBe(true);
      expect(b.do({ type: "fightPlace", cell: 311 }).ok).toBe(true);
      await Promise.all(
        [a, b].map((s) =>
          s.waitForState(
            (st) =>
              st.fight?.fighters.get(idA)?.cell === 312 &&
              st.fight?.fighters.get(idB)?.cell === 311,
            { timeoutMs: 5_000 },
          ),
        ),
      );

      // Listos y arranque. El `GA300` a menos de 500 ms de un `GR` lo bloquea la intención.
      expect(a.do({ type: "fightReady", ready: true }).ok).toBe(true);
      expect(b.do({ type: "fightReady", ready: true }).ok).toBe(true);
      await Promise.all(
        [a, b].map((s) =>
          s.waitForState((st) => st.fight?.phase === "active", {
            timeoutMs: 10_000,
          }),
        ),
      );

      // Turnos: el primero se mueve, lanza y pasa; el segundo lanza y pasa; en el tercero `h2` sale.
      const bySerial = async (serial: number): Promise<BotSession> => {
        const who = await Promise.race([
          waitMyTurn(a, serial - 1).then(() => a),
          waitMyTurn(b, serial - 1).then(() => b),
        ]);
        return who;
      };
      const casts: number[] = [];
      let moved = false;
      for (let serial = 1; serial <= 2; serial++) {
        const bs = await bySerial(serial);
        const turnMark = bs.mark();
        if (!moved) {
          const mv = await moveTowardEnemy(bs);
          moved = mv !== null;
          if (mv !== null) {
            console.log(
              `GKK${mv.gaId} de pelea enviado (${bs.id}); el servidor sigue aceptando acciones`,
            );
          }
        }
        const spell = await castFirst(bs, enemyCell(bs));
        if (spell !== null) casts.push(spell);
        const pass = await passAndWaitEnd(bs);
        console.log(
          `turno ${serial} de ${bs.id}: hechizo=${spell ?? "ninguno"} Gt en cola=${pass.queued}`,
        );
        expect(
          lines(h, [bs], turnMark, "out").some((e) => e.line === "Gt"),
        ).toBe(true);
      }
      expect(casts.length).toBeGreaterThan(0);
      expect(moved).toBe(true);

      const third = await bySerial(3);
      void third;
      const leaveMark = b.mark();
      const leaveMarkA = a.mark();
      expect(b.do({ type: "leaveFight" }).ok).toBe(true);
      await waitForOut(b, /^GQ$/, leaveMark);
      await Promise.all([
        a.waitForPacket("fight.end", { since: leaveMarkA, timeoutMs: 10_000 }),
        b.waitForPacket(
          (p) => p.kind === "fight.end" || p.kind === "fight.leave",
          { since: leaveMark, timeoutMs: 10_000 },
        ),
      ]);
      // `GC1` sale del programador tras `GE` y devuelve al mapa 10000.
      await waitForOut(a, /^GC1$/, leaveMarkA, 10_000);
      await Promise.all(
        [a, b].map((s) =>
          s.waitForState(
            (st) =>
              st.phase === "world" &&
              st.fight === null &&
              st.map?.id === MAP &&
              st.map.loaded,
            { timeoutMs: 15_000 },
          ),
        ),
      );
      expect(malformed(h, [a, b], start)).toEqual([]);
      if (RECORD_SCENARIOS) {
        writeRecords(
          h,
          [a, b],
          0,
          join(FIXTURES, "scenarios", "fight-duel.jsonl"),
        );
      }
      if (RECORD_GOLDEN) {
        writeRecords(
          h,
          [a],
          start,
          join(FIXTURES, "golden", "fight", "duel.jsonl"),
          () => "h1",
        );
      }
    } finally {
      await safeReset(b, a);
      await safeReset(a, a);
    }
  });

  async function pvmFight(
    h: BotHarness,
    gm: BotSession,
  ): Promise<{ groupId: number }> {
    await tpAndLoad(gm, MAP, 400);
    const before = new Set(gm.state.actors.keys());
    const texts = await admin(gm, "SPAWN 31,2,2", { quietMs: 500 });
    console.log(`SPAWN: ${JSON.stringify(texts)}`);
    await gm.waitForState(
      (s) =>
        [...s.actors.values()].some(
          (x) => x.kind === "monsterGroup" && !before.has(x.id),
        ),
      { timeoutMs: 5_000 },
    );
    const group = [...gm.state.actors.values()].find(
      (x) => x.kind === "monsterGroup" && !before.has(x.id),
    );
    if (group === undefined) throw new Error("el SPAWN no creó un grupo");
    expect(gm.do({ type: "attackGroup", groupId: group.id }).ok).toBe(true);
    await gm.waitForState(
      (s) => s.fight?.phase === "placement" && s.fight.myTeam !== null,
      { timeoutMs: 10_000 },
    );
    const mine =
      gm.state.fight?.placementCells[gm.state.fight.myTeam ?? 0] ?? [];
    const occupied = new Set(
      [...(gm.state.fight?.fighters.values() ?? [])].map((f) => f.cell),
    );
    const free = mine.find((c) => !occupied.has(c));
    if (free === undefined) throw new Error("sin celda libre de colocación");
    expect(gm.do({ type: "fightPlace", cell: free }).ok).toBe(true);
    await gm.waitForState(
      (s) => s.fight?.fighters.get(ownId(gm))?.cell === free,
      { timeoutMs: 5_000 },
    );
    expect(gm.do({ type: "fightReady", ready: true }).ok).toBe(true);
    await gm.waitForState((s) => s.fight?.phase === "active", {
      timeoutMs: 10_000,
    });
    void h;
    return { groupId: group.id };
  }

  it("sprint17: pvm against spawned group ends with GE", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1", { lang: LANG });
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    try {
      await tpAndLoad(gm, MAP, 400);
      const start = gm.mark();
      await pvmFight(h, gm);
      let last = 0;
      let turns = 0;
      let forced = false;
      while (turns < 20) {
        const next = await Promise.race([
          gm
            .waitForState(
              (s) => selectIsMyTurn(s) && (s.fight?.turnSerial ?? 0) > last,
              { timeoutMs: 40_000 },
            )
            .then(() => "turn" as const),
          gm
            .waitForState((s) => s.fight?.phase === "ended", {
              timeoutMs: 40_000,
            })
            .then(() => "end" as const),
        ]);
        if (next === "end") break;
        turns++;
        last = gm.state.fight?.turnSerial ?? last;
        let target = enemyCell(gm);
        const me = gm.state.fight?.fighters.get(ownId(gm));
        if (me !== undefined && distance(me.cell, target, WIDTH) > 1) {
          await moveTowardEnemy(gm);
          target = enemyCell(gm);
        }
        const now = gm.state.fight?.fighters.get(ownId(gm));
        const near = now === undefined ? 99 : distance(now.cell, target, WIDTH);
        // Con el hechizo si alcanza (Pression, 1 a 2); si no, con el arma (cuerpo a cuerpo).
        const spell = near <= 2 ? await castFirst(gm, target) : null;
        if (spell === null && near === 1 && !isEnded(gm.state)) {
          const attackMark = gm.mark();
          expect(gm.do({ type: "weaponAttack", cell: target }).ok).toBe(true);
          await Promise.race([
            gm.waitForState(isEnded, { timeoutMs: 10_000 }),
            gm.waitForPacket(
              (p) =>
                p.kind === "move.action" &&
                p.actorId === ownId(gm) &&
                // Arma (303), fallo crítico de arma (305) o lanzamiento (300).
                (p.type === 303 || p.type === 305 || p.type === 300),
              { since: attackMark, timeoutMs: 10_000 },
            ),
          ]);
          await gm.waitForState(
            (s) => isEnded(s) || s.pending.fight.castOpenSince === null,
            { timeoutMs: 10_000 },
          );
        }
        if (isEnded(gm.state)) break;
        await Promise.race([
          passAndWaitEnd(gm),
          gm.waitForState(isEnded, { timeoutMs: 10_000 }),
        ]);
      }
      if (!isEnded(gm.state)) {
        forced = true;
        await admin(gm, "ENDFIGHT 1", { quietMs: 300 });
      }
      const endMark = gm.mark();
      await gm.waitForState(
        (s) => s.fight?.phase === "ended" || s.fight === null,
        {
          timeoutMs: 10_000,
        },
      );
      console.log(`turnos propios: ${turns}; ENDFIGHT forzado: ${forced}`);
      const ge = lines(h, [gm], start, "in").find((e) =>
        e.line.startsWith("GE"),
      );
      expect(ge).toBeDefined();
      expect(ge?.line).toContain(`|2;${ownId(gm)};`);
      await waitForOut(gm, /^GC1$/, start, 10_000);
      await gm.waitForState(
        (s) =>
          s.phase === "world" &&
          s.fight === null &&
          s.map?.id === MAP &&
          s.map.loaded,
        { timeoutMs: 15_000 },
      );
      void endMark;
      expect(malformed(h, [gm], start)).toEqual([]);
      if (RECORD_SCENARIOS) {
        writeRecords(
          h,
          [gm],
          0,
          join(FIXTURES, "scenarios", "fight-pvm.jsonl"),
        );
      }
      if (RECORD_GOLDEN) {
        writeRecords(
          h,
          [gm],
          start,
          join(FIXTURES, "golden", "fight", "pvm.jsonl"),
          () => "h1",
        );
      }
    } finally {
      await safeReset(gm, gm);
    }
  }, 240_000);

  it("sprint17: GC1 returns to world after GE", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1", { lang: LANG });
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    const id = ownId(gm);
    try {
      await tpAndLoad(gm, MAP, 400);
      await pvmFight(h, gm);
      const mark = gm.mark();
      await admin(gm, "ENDFIGHT 1", { quietMs: 300 });
      await gm.waitForPacket("fight.end", { since: mark, timeoutMs: 10_000 });
      // `GC1` solo después de `GE` y con los acuses vaciados.
      const gc1 = await waitForOut(gm, /^GC1$/, mark, 10_000);
      const ge = lines(h, [gm], mark, "in").find((e) =>
        e.line.startsWith("GE"),
      );
      expect(ge).toBeDefined();
      expect((ge as LineEntry).seq).toBeLessThan(gc1.seq);
      await gm.waitForState(
        (s) =>
          s.phase === "world" &&
          s.fight === null &&
          s.map?.id === MAP &&
          s.map.loaded &&
          s.actors.has(id),
        { timeoutMs: 15_000 },
      );
      expect(gm.state.pending.fight.gameCreateDue).toBe(false);
      // De vuelta en el mapa, el personaje vuelve a moverse y se le acusa.
      const moveMark = gm.mark();
      expect(gm.do({ type: "moveTo", cell: 100 }).ok).toBe(true);
      const mv = await gm.waitForPacket(isAction(1, id), {
        since: moveMark,
        timeoutMs: 5_000,
      });
      await waitForOut(gm, new RegExp(`^GKK${gaId(mv)}$`), moveMark, 15_000);
    } finally {
      await safeReset(gm, gm);
    }
  });
});
