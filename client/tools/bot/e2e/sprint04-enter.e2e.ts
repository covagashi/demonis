/**
 * E2E del sprint 04 contra Demonis REAL en docker. PENDIENTE-SERVIDOR: necesitan el servidor
 * levantado (`cd ../server && docker compose up -d`) y `pnpm bot setup` ejecutado
 * una vez (cuentas `dctest1`..`dctest9`, sus personajes y `Dcuno` como MJ en el game).
 * Proyecto Vitest `e2e` (`pnpm test:e2e -- sprint04`); `pnpm check` no los ejecuta. Se ejecutan
 * en serie, sin `sleep` fijos (todo con `waitFor*`), y cada test deja el mundo como lo encontró.
 *
 * No lanzar a la vez que el Flash, el oráculo o otro `pnpm bot`: comparten IP y la cola
 * antiflood es por proceso.
 */

import { afterEach, describe, expect, it } from "vitest";
import { admin } from "../src/flows/admin";
import { defaultPassword, enterWorld } from "../src/flows/enterWorld";
import { rawLogin } from "../src/flows/rawLogin";
import { HOME, resetCharacter } from "../src/flows/resetCharacter";
import { type BotHarness, createBotHarness } from "../src/harness";
import { createBotSession } from "../src/session";

const harnesses: BotHarness[] = [];

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.close();
});

function newHarness(): BotHarness {
  const h = createBotHarness();
  harnesses.push(h);
  return h;
}

const SENT_PREFIXES = [
  "1.43.7e|es",
  "dctest9",
  "#1",
  "Af",
  "Ax",
  "AX2",
  "AT",
  "AV",
  "Ages",
  "AL",
  "AS",
  "YSS1",
  "GC1",
  "GD",
  "GI",
] as const;

/** Líneas `out` de una sesión del arnés, partidas como las ve el servidor. */
function outLines(h: BotHarness, sessionId: string): string[] {
  return h.log.entries.flatMap((e) =>
    e.kind === "line" && e.dir === "out" && e.sessionId === sessionId
      ? [e.line]
      : [],
  );
}

/** Desde el último `1.43.7e|es` (si hubo un reintento por `AlEd`, solo el intento bueno). */
function lastAttempt(lines: string[]): string[] {
  const at = lines.lastIndexOf("1.43.7e|es");
  return at === -1 ? lines : lines.slice(at);
}

/** Cifrado `#1...` distinto en cada conexión (clave aleatoria): se compara solo el prefijo. */
const normalize = (line: string): string =>
  line.startsWith("#1") ? "#1" : line;

describe("sprint04", () => {
  it("sprint04: dctest9 enters the world", async () => {
    // Referencia: el flujo de `rawLogin` (sprint 03) para la misma cuenta, antes.
    const ref = newHarness();
    // Sprint 54: `dctest9` (un solo personaje); `dctest1` puede tener personajes de más.
    await rawLogin(ref, "h2", {
      account: "dctest9",
      password: defaultPassword("dctest9"),
    });
    const referenceLines = outLines(ref, "h2").map(normalize);
    await ref.close();

    const h = newHarness();
    const bs = createBotSession(h, "h1");
    await enterWorld(bs, { account: "dctest9" });
    expect(bs.state.phase).toBe("world");
    expect(bs.state.map?.loaded).toBe(true);

    const sent = lastAttempt(outLines(h, "h1"));
    SENT_PREFIXES.forEach((prefix, i) => {
      expect(sent[i]?.startsWith(prefix), `línea ${i}: ${sent[i]}`).toBe(true);
    });
    expect(sent.slice(0, 10).map(normalize)).toEqual(
      referenceLines.slice(0, 10),
    );
    // Exactamente un GI por cada GDM recibido.
    const gdm = h.log.entries.filter(
      (e) =>
        e.kind === "line" &&
        e.dir === "in" &&
        e.line.startsWith("GDM") &&
        e.line.split("|").length === 4,
    ).length;
    expect(sent.filter((l) => l === "GI")).toHaveLength(gdm);
    await h.close();
  });

  it("sprint04: two accounts enter the world at once", async () => {
    const h = newHarness();
    const s1 = createBotSession(h, "h1");
    const s2 = createBotSession(h, "h2");
    const started = Date.now();
    await Promise.all([
      enterWorld(s1, { account: "dctest9" }),
      enterWorld(s2, { account: "dctest2" }),
    ]);
    expect(Date.now() - started).toBeLessThan(30_000);
    expect(s1.state.phase).toBe("world");
    expect(s2.state.phase).toBe("world");

    for (const role of ["login", "game"] as const) {
      const starts = h.log.entries
        .filter(
          (e) =>
            e.kind === "status" && e.status === "connecting" && e.role === role,
        )
        .map((e) => e.t)
        .sort((a, b) => a - b);
      // Dos conexiones al mismo host:port, separadas por la cola antiflood (750 ms, con 5 ms
      // de redondeo de `Date.now()`).
      expect(starts.length, role).toBeGreaterThanOrEqual(2);
      expect(
        (starts[1] as number) - (starts[0] as number),
        role,
      ).toBeGreaterThanOrEqual(745);
    }
    for (const [bs, id] of [
      [s1, "h1"],
      [s2, "h2"],
    ] as const) {
      const ticket = bs.state.account?.ticket;
      expect(ticket, id).toBeTruthy();
      expect(outLines(h, id)).toContain(`AT${ticket}`);
    }
    expect(s1.state.account?.ticket).not.toBe(s2.state.account?.ticket);
    await h.close();
  });

  it("sprint04: wrong password ends closed with AlEf", async () => {
    const h = newHarness();
    const bs = createBotSession(h, "h3");
    const error = await enterWorld(bs, {
      account: "dctest3",
      password: "malamala",
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(bs.state.phase).toBe("closed");
    expect(bs.state.account?.lastError?.code).toBe("f");
    expect(bs.state.link.status).toBe("closed");
    await h.close();
  });

  it("sprint04: resetCharacter brings Dcdos home from another map", async () => {
    const h = newHarness();
    const gm = createBotSession(h, "h1");
    const player = createBotSession(h, "h2");
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    await enterWorld(player, { account: "dctest2", character: "Dcdos" });
    try {
      const mark = player.mark();
      await admin(gm, "TP 7423 233 Dcdos", {
        expect: /a ete teleporte|ha sido teletransportado/,
      });
      await player.waitForPacket(
        (p) => p.kind === "map.data" && p.mapId === 7423,
        { since: mark, timeoutMs: 10_000 },
      );
    } finally {
      await resetCharacter(player, { admin: gm });
    }
    expect(player.state.phase).toBe("world");
    expect(player.state.map?.id).toBe(HOME.mapId);
    await h.close();
  });

  it("sprint04: a second login of a connected account gets AlEd and the retry enters", async () => {
    const h = newHarness();
    const first = createBotSession(h, "h1");
    const second = createBotSession(h, "h2");
    await enterWorld(first, { account: "dctest4" });
    const error = await enterWorld(second, {
      account: "dctest4",
      retryOnAlreadyConnected: false,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(second.state.phase).toBe("closed");
    expect(second.state.account?.lastError?.code).toBe("d");
    // El login expulsa al personaje conectado (`WK`): el primero pasa a closed.
    await first.waitForPhase("closed", { timeoutMs: 10_000 });
    const result = await enterWorld(second, { account: "dctest4" });
    expect(second.state.phase).toBe("world");
    expect(result.name).toBe("Dccuatro");
    await h.close();
  });
});
