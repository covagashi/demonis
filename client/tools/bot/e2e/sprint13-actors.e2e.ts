/**
 * E2E del sprint 13 (T7) contra Demonis REAL en docker. PENDIENTE-SERVIDOR: necesita el servidor
 * levantado (`cd ../server && docker compose up -d`) y `pnpm bot setup` ejecutado una vez (cuenta
 * `dctest1` con `Dcuno` como MJ). Proyecto Vitest `e2e` (`pnpm test:e2e -- sprint13`); `pnpm check`
 * no lo ejecuta (excluye `**\/e2e/**`).
 *
 * Comprueba que los `GM` reales parsean y llegan al estado: el propio actor tras `GDK`, el alta y
 * la baja de otro héroe teletransportado con `TP <mapa> <celda> <personaje>`
 * (`CommandAdmin.java:440-513`) y el recorrido de cinco mapas sin ningún `malformed`.
 * Con `DC_RECORD_GOLDEN=1` escribe además `fixtures/golden/actor/enter.jsonl` y `change.jsonl`
 * (líneas `in` de `dctest1`, formato C9 anonimizado), que lee el test golden de `protocol`.
 * Cada test devuelve a los personajes a su sitio con `resetCharacter()`.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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
import { type BotSession, createBotSession } from "../src/session";

const GOLDEN = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "fixtures",
  "golden",
  "actor",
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

/** Líneas `in` de la sesión desde `since`. */
function inLines(bs: BotSession, since: number) {
  return bs.log.entries.flatMap((e) =>
    e.seq >= since &&
    e.kind === "line" &&
    e.dir === "in" &&
    e.sessionId === bs.id
      ? [e]
      : [],
  );
}

/** Errores de los `GM`/`eD` recibidos desde `since` (vacío si todos parsean). */
function malformedActors(bs: BotSession, since: number): string[] {
  return inLines(bs, since).flatMap((e) => {
    if (!e.line.startsWith("GM") && !e.line.startsWith("eD")) return [];
    const p = parseServer(e.line, DEFAULT_PARSE_CONTEXT);
    return p.kind === "malformed"
      ? [`${p.error}: ${e.line.slice(0, 160)}`]
      : [];
  });
}

/** Escribe las líneas `in` desde `since` como golden C9 anonimizado. */
function writeGolden(bs: BotSession, since: number, name: string): void {
  const lines = inLines(bs, since);
  const t0 = lines[0]?.t ?? 0;
  const text = lines
    .map((e) =>
      serializeRecord(
        anonymizeRecord(
          {
            t: Math.max(0, Math.round(e.t - t0)),
            dir: "in",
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

/** `TP` con la consola y espera al `GDK` del mapa nuevo (o de la celda nueva, mismo mapa). */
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
    (s) => s.map?.id === mapId && s.map.loaded && s.actors.size > 0,
    { timeoutMs: 5_000 },
  );
}

describe("sprint13", () => {
  it("sprint13: own actor present after GDK", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    const mark = gm.mark();
    try {
      await tpAndLoad(gm, 7411, 311);
      const self = gm.state.character;
      expect(self).not.toBeNull();
      const own = gm.state.actors.get(self?.id ?? -1);
      expect(own?.kind).toBe("player");
      expect(own?.cell).toBe(311);
      expect(own?.wire.type === "player" && own.wire.classId).toBe(
        self?.classId,
      );
      expect(malformedActors(gm, mark)).toEqual([]);
      if (RECORD) writeGolden(gm, mark, "enter.jsonl");
    } finally {
      await resetCharacter(gm, { admin: gm });
    }
  });

  it("sprint13: other hero added and removed", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    const other = createBotSession(h, "h2");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    await enterWorld(other, { account: "dctest2", character: "Dcdos" });
    const otherId = other.state.character?.id ?? -1;
    const otherName = other.state.character?.name ?? "Dcdos";
    try {
      await tpAndLoad(gm, 7411, 311);
      const added = gm.mark();
      await admin(gm, `TP 7411 296 ${otherName}`, { quietMs: 300 });
      await gm.waitForState((s) => s.actors.has(otherId), {
        timeoutMs: 10_000,
      });
      expect(gm.state.actors.get(otherId)?.kind).toBe("player");
      const changed = gm.mark();
      await admin(gm, `TP 10000 400 ${otherName}`, { quietMs: 300 });
      await gm.waitForState((s) => !s.actors.has(otherId), {
        timeoutMs: 10_000,
      });
      expect(malformedActors(gm, added)).toEqual([]);
      if (RECORD) {
        // Cambio de mapa con `GM` del propio `dctest1`: 7411 -> 10000.
        const own = gm.mark();
        await tpAndLoad(gm, 10000, 400);
        writeGolden(gm, own, "change.jsonl");
      }
      expect(changed).toBeGreaterThan(added);
    } finally {
      await resetCharacter(other, { admin: gm });
      await resetCharacter(gm, { admin: gm });
    }
  });

  it("sprint13: no malformed GM on 5 maps", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    const mark = gm.mark();
    const counts: Record<number, Record<string, number>> = {};
    try {
      for (const [mapId, cellId] of [
        [7411, 311],
        [10000, 400],
        [6, 311],
        [4, 311],
        [8954, 311],
      ] as const) {
        await tpAndLoad(gm, mapId, cellId);
        // El `GM` de los grupos y PNJ llega tras el `GDK`; un poco de calma antes de contar.
        await new Promise((r) => setTimeout(r, 500));
        const byKind: Record<string, number> = {};
        for (const a of gm.state.actors.values()) {
          byKind[a.kind] = (byKind[a.kind] ?? 0) + 1;
        }
        counts[mapId] = byKind;
      }
      console.log(`actores por mapa y tipo: ${JSON.stringify(counts)}`);
      expect(malformedActors(gm, mark)).toEqual([]);
      expect(Object.keys(counts)).toHaveLength(5);
    } finally {
      await resetCharacter(gm, { admin: gm });
    }
  });
});
