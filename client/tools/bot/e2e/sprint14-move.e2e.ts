/**
 * E2E del sprint 14 (T6) contra Demonis REAL en docker. PENDIENTE-SERVIDOR: necesita el servidor
 * levantado (`cd ../server && docker compose up -d`) y `pnpm bot setup` ejecutado una vez.
 * Proyecto Vitest `e2e` (`pnpm test:e2e -- sprint14`); `pnpm check` no lo ejecuta.
 *
 * Usa la `Session` de `game-core`: el `GKK` sale del programador de la sesión (T3), no del test.
 * Las esperas son `waitForPacket`/`waitForLine`/`waitForState`; la única espera por reloj es la
 * del segundo clic del test 2 (hay que dejar andar al personaje un tiempo medido).
 * Con `DC_RECORD_GOLDEN=1` escribe `fixtures/golden/move/{walk,cancel,mapchange}.jsonl`
 * (líneas `in` y `out` de `dctest1`, formato C9 anonimizado).
 * Cada test devuelve a los personajes a su sitio con `resetCharacter()`.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { selectOwnLogicalCell } from "@dc/game-core";
import { cellToCode, decodePath, expandPath } from "@dc/game-core/rules";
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
import { waitForLine } from "../src/waitFor";

const GOLDEN = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "fixtures",
  "golden",
  "move",
);
const RECORD = process.env.DC_RECORD_GOLDEN === "1";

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

/** Líneas de la sesión desde `since`, en ambos sentidos. */
function lines(bs: BotSession, since: number, dir?: "in" | "out") {
  return bs.log.entries.filter(
    (e): e is LineEntry =>
      e.seq >= since &&
      e.kind === "line" &&
      e.sessionId === bs.id &&
      (dir === undefined || e.dir === dir),
  );
}

/** Escribe las líneas de `bs` desde `since` como golden C9 anonimizado (sin las `BA` de admin). */
function writeGolden(bs: BotSession, since: number, name: string): void {
  const sel = lines(bs, since).filter(
    (e) => !(e.dir === "out" && e.line.startsWith("BA")),
  );
  const t0 = sel[0]?.t ?? 0;
  const text = sel
    .map((e) =>
      serializeRecord(
        anonymizeRecord(
          {
            t: Math.max(0, Math.round(e.t - t0)),
            dir: e.dir,
            s: "h1",
            ch: e.role ?? "game",
            line: e.line,
          },
          ["dctest"],
        ),
      ),
    )
    .join("\n");
  mkdirSync(GOLDEN, { recursive: true });
  writeFileSync(join(GOLDEN, name), `${text}\n`);
}

/** `TP` con la consola y espera al `GDK` del mapa nuevo (o a la celda nueva, mismo mapa). */
async function tpAndLoad(
  gm: BotSession,
  mapId: number,
  cellId: number,
): Promise<void> {
  const mark = gm.mark();
  await admin(gm, `TP ${mapId} ${cellId}`, { quietMs: 300 });
  if (gm.state.map?.id !== mapId || !gm.state.map.loaded) {
    await gm.waitForPacket("map.loaded", { since: mark, timeoutMs: 10_000 });
  }
  await gm.waitForState(
    (s) =>
      s.map?.id === mapId &&
      s.map.loaded &&
      s.actors.get(s.character?.id ?? -1)?.cell === cellId,
    { timeoutMs: 5_000 },
  );
}

const isOwnMove = (id: number) => (p: unknown) => {
  const x = p as { kind: string; type?: number; actorId?: number | null };
  return x.kind === "move.action" && x.type === 1 && x.actorId === id;
};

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

function gaId(packet: unknown): number {
  const p = packet as { gaId: number | null };
  if (p.gaId === null) throw new Error("GA sin gaId");
  return p.gaId;
}

describe("sprint14", () => {
  it("sprint14: walk is acked after timeline", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    const ownId = gm.state.character?.id ?? -1;
    try {
      await tpAndLoad(gm, 10000, 400);
      const mark = gm.mark();
      expect(gm.do({ type: "moveTo", cell: 100 }).ok).toBe(true);
      const broadcast = await gm.waitForPacket(isOwnMove(ownId), {
        since: mark,
        timeoutMs: 5_000,
      });
      const id = gaId(broadcast);
      const bEntry = lines(gm, mark, "in").find((e) =>
        e.line.startsWith(`GA${id};1;${ownId};`),
      ) as LineEntry;
      const total =
        gm.state.actors.get(ownId)?.movement?.timeline.totalMs ?? Number.NaN;
      expect(total).toBeGreaterThan(1000);
      const gkk = await waitForOut(gm, new RegExp(`^GKK${id}$`), mark);
      const elapsed = gkk.t - bEntry.t;
      console.log(
        `GKK${id}: totalMs=${total.toFixed(1)} difusión->GKK=${elapsed} ms (diferencia ${(elapsed - total).toFixed(1)} ms)`,
      );
      expect(elapsed).toBeGreaterThanOrEqual(total - 50);
      expect(elapsed).toBeLessThan(total + 1500);
      await gm.waitForPacket("basic.noop", {
        since: gkk.seq,
        timeoutMs: 5_000,
      });
      // El servidor cerró el movimiento: el segundo clic no recibe `GA;0`.
      const second = gm.mark();
      expect(gm.do({ type: "moveTo", cell: 400 }).ok).toBe(true);
      const again = await gm.waitForPacket(
        (p) => p.kind === "move.action" && (p.type === 1 || p.type === 0),
        { since: second, timeoutMs: 5_000 },
      );
      expect(again).toMatchObject({ type: 1, actorId: ownId });
      if (RECORD) {
        const stop = await waitForOut(
          gm,
          new RegExp(`^GKK${gaId(again)}$`),
          second,
        );
        await gm.waitForPacket("basic.noop", {
          since: stop.seq,
          timeoutMs: 5_000,
        });
        writeGolden(gm, mark, "walk.jsonl");
      }
    } finally {
      await resetCharacter(gm, { admin: gm });
    }
  });

  it("sprint14: second click sends GKE then GA001", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    const ownId = gm.state.character?.id ?? -1;
    try {
      await tpAndLoad(gm, 10000, 400);
      const mark = gm.mark();
      expect(gm.do({ type: "moveTo", cell: 100 }).ok).toBe(true);
      const first = await gm.waitForPacket(isOwnMove(ownId), {
        since: mark,
        timeoutMs: 5_000,
      });
      const id = gaId(first);
      const path = (first as { params: string }).params;
      expect(path.startsWith("a")).toBe(true);
      // Mapa 10000: 15 de ancho y 479 celdas. Celdas de la primera difusión, para validar el `GKE`.
      const firstCells = expandPath(decodePath(path), 15, 479);
      expect(firstCells).not.toBeNull();
      // El segundo clic tiene que pasar de `CLICK_MIN_DELAY` (800 ms) desde el `GA001`: el spec
      // decía 600 ms, que el propio Flash descarta (`tooFast`); se usa 900 ms. Es una espera por
      // el reloj de la sesión, no un `sleep` del test.
      await new Promise<void>((resolve) => gm.clock.setTimeout(resolve, 900));
      const second = gm.mark();
      const logical = selectOwnLogicalCell(gm.state, gm.clock.now());
      expect(logical).not.toBeNull();
      expect(gm.do({ type: "moveTo", cell: 428 }).ok).toBe(true);
      const sent = lines(gm, second, "out").map((e) => e.line);
      expect(sent).toHaveLength(3);
      expect(sent[0]).toMatch(new RegExp(`^GKE${id}\\|\\d+$`));
      expect(sent[1]).toBe("YAC");
      expect(sent[2]).toMatch(/^GA001/);
      const cut = Number(/\|(\d+)$/.exec(sent[0] as string)?.[1]);
      expect(cut).toBe(logical);
      expect(firstCells).toContain(cut);
      // `BN` del `GKE` y la difusión del camino nuevo, que empieza en la celda cortada.
      await gm.waitForPacket("basic.noop", { since: second, timeoutMs: 5_000 });
      const next = await gm.waitForPacket(
        (p) =>
          p.kind === "move.action" &&
          p.type === 1 &&
          p.actorId === ownId &&
          p.gaId !== id,
        { since: second, timeoutMs: 5_000 },
      );
      // La nueva difusión empieza en la celda cortada: `a` + código de 2 caracteres de `cut`.
      const nextParams = (next as { params: string }).params;
      expect(nextParams.startsWith(`a${cellToCode(cut)}`)).toBe(true);
      const nid = gaId(next);
      const gkk = await waitForOut(gm, new RegExp(`^GKK${nid}$`), second);
      await gm.waitForPacket("basic.noop", {
        since: gkk.seq,
        timeoutMs: 5_000,
      });
      if (RECORD) writeGolden(gm, mark, "cancel.jsonl");
    } finally {
      await resetCharacter(gm, { admin: gm });
    }
  });

  it("sprint14: exit cell 457 changes map to 9921", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    const ownId = gm.state.character?.id ?? -1;
    try {
      await tpAndLoad(gm, 10000, 400);
      const mark = gm.mark();
      expect(gm.do({ type: "moveTo", cell: 457 }).ok).toBe(true);
      const move = await gm.waitForPacket(isOwnMove(ownId), {
        since: mark,
        timeoutMs: 5_000,
      });
      const gkk = await waitForOut(gm, new RegExp(`^GKK${gaId(move)}$`), mark);
      await gm.waitForPacket(
        (p) => p.kind === "move.action" && p.type === 2 && p.actorId === ownId,
        { since: gkk.seq, timeoutMs: 5_000 },
      );
      await gm.waitForPacket((p) => p.kind === "map.data" && p.mapId === 9921, {
        since: gkk.seq,
        timeoutMs: 10_000,
      });
      await gm.waitForPacket("map.loaded", {
        since: gkk.seq,
        timeoutMs: 10_000,
      });
      await gm.waitForState(
        (s) =>
          s.map?.id === 9921 &&
          s.map.loaded &&
          s.actors.get(ownId)?.cell === 37,
        { timeoutMs: 5_000 },
      );
      const malformed = lines(gm, mark, "in").flatMap((e) => {
        const p = parseServer(e.line, DEFAULT_PARSE_CONTEXT);
        return p.kind === "malformed" ? [`${p.error}: ${e.line}`] : [];
      });
      expect(malformed).toEqual([]);
      if (RECORD) writeGolden(gm, mark, "mapchange.jsonl");
    } finally {
      await resetCharacter(gm, { admin: gm });
    }
  });

  it("sprint14: zaap save replies Im06", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    try {
      await tpAndLoad(gm, 7411, 311);
      const mark = gm.mark();
      const r = gm.do({ type: "useObject", cell: 297, skillId: 44 });
      expect(r.ok).toBe(true);
      const sent = lines(gm, mark, "out").map((e) => e.line);
      // Decisión provisional (T4): desde una celda vecina solo `YAC` y `GA500`, sin `GA001`.
      expect(sent).toEqual(["YAC", "GA500297;44"]);
      const im = await waitForLine(gm.log, gm.id, /^Im06/, {
        since: mark,
        timeoutMs: 3_000,
      });
      expect(im.startsWith("Im06")).toBe(true);
    } finally {
      await resetCharacter(gm, { admin: gm });
    }
  });

  it("sprint14: two heroes walk and ack independently", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    const other = createBotSession(h, "h2");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    await enterWorld(other, { account: "dctest2", character: "Dcdos" });
    const idA = gm.state.character?.id ?? -1;
    const idB = other.state.character?.id ?? -1;
    const nameB = other.state.character?.name ?? "Dcdos";
    try {
      await tpAndLoad(gm, 10000, 400);
      await admin(gm, `TP 10000 414 ${nameB}`, { quietMs: 300 });
      await other.waitForState(
        (s) =>
          s.map?.id === 10000 &&
          s.map.loaded &&
          s.actors.get(idB)?.cell === 414,
        { timeoutMs: 10_000 },
      );
      await gm.waitForState((s) => s.actors.has(idB), { timeoutMs: 5_000 });
      const markA = gm.mark();
      const markB = other.mark();
      expect(gm.do({ type: "moveTo", cell: 100 }).ok).toBe(true);
      expect(other.do({ type: "moveTo", cell: 142 }).ok).toBe(true);
      const [moveA, moveB] = await Promise.all([
        gm.waitForPacket(isOwnMove(idA), { since: markA }),
        other.waitForPacket(isOwnMove(idB), { since: markB }),
      ]);
      // Cada una ve el movimiento del otro con el id del otro actor.
      const [seenByA, seenByB] = await Promise.all([
        gm.waitForPacket(isOwnMove(idB), { since: markA }),
        other.waitForPacket(isOwnMove(idA), { since: markB }),
      ]);
      expect(seenByA).toMatchObject({ actorId: idB, gaId: gaId(moveB) });
      expect(seenByB).toMatchObject({ actorId: idA, gaId: gaId(moveA) });
      // Cada sesión confirma el suyo por su propio transporte.
      const [gkkA, gkkB] = await Promise.all([
        waitForOut(gm, new RegExp(`^GKK${gaId(moveA)}$`), markA),
        waitForOut(other, new RegExp(`^GKK${gaId(moveB)}$`), markB),
      ]);
      await Promise.all([
        gm.waitForPacket("basic.noop", { since: gkkA.seq }),
        other.waitForPacket("basic.noop", { since: gkkB.seq }),
      ]);
      await Promise.all([
        gm.waitForState((s) => s.pending.move.status === "idle"),
        other.waitForState((s) => s.pending.move.status === "idle"),
      ]);
      expect(lines(gm, markA, "out").some((e) => /^GKK/.test(e.line))).toBe(
        true,
      );
      expect(
        lines(other, markB, "out").filter((e) => /^GKK/.test(e.line)),
      ).toHaveLength(1);
    } finally {
      await resetCharacter(other, { admin: gm });
      await resetCharacter(gm, { admin: gm });
    }
  });
});
