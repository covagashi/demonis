/**
 * Login completo contra un Demonis FALSO en 127.0.0.1 (puertos efímeros): ejercita el
 * `NodeTcpTransport` real, la cola antiflood, el cifrado `#1` y `rawLogin` sin Docker. No
 * sustituye a los e2e de `tools/bot/e2e/` (servidor real, PENDIENTE-SERVIDOR).
 */

import net from "node:net";

import { selectMapGrid } from "@dc/game-core";
import { decryptPassword } from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { enterWorld } from "../src/flows/enterWorld";
import { RawLoginError, rawLogin } from "../src/flows/rawLogin";
import { type BotHarness, createBotHarness } from "../src/harness";
import { createBotSession } from "../src/session";
import { waitForStatus } from "../src/waitFor";
import { KEY } from "./synthetic";

const POLICY =
  '<?xml version="1.0"?><cross-domain-policy><allow-access-from domain="*" to-ports="*" /></cross-domain-policy>';
const nul = (s: string): Buffer => Buffer.from(`${s}\0`, "utf8");

interface Fake {
  port: number;
  connections: number[];
  close(): Promise<void>;
}

const closers: Array<() => Promise<void>> = [];
const harnesses: BotHarness[] = [];

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.close();
  for (const close of closers.splice(0)) await close();
});

/** Servidor que parte lo recibido en mensajes `\0` y líneas `\n`, como el decoder de Mina. */
async function listen(
  onConnect: (socket: net.Socket) => void,
  onLine: (socket: net.Socket, line: string) => void,
): Promise<Fake> {
  const sockets: net.Socket[] = [];
  const connections: number[] = [];
  const server = net.createServer((socket) => {
    sockets.push(socket);
    connections.push(Date.now());
    let pending = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      pending += chunk;
      let at = pending.indexOf("\0");
      while (at !== -1) {
        const frame = pending.slice(0, at);
        pending = pending.slice(at + 1);
        for (const line of frame.split("\n")) {
          if (line !== "") onLine(socket, line);
        }
        at = pending.indexOf("\0");
      }
    });
    socket.on("error", () => {});
    onConnect(socket);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as net.AddressInfo).port;
  const fake: Fake = {
    port,
    connections,
    close: () =>
      new Promise<void>((resolve) => {
        for (const s of sockets) s.destroy();
        server.close(() => resolve());
      }),
  };
  closers.push(() => fake.close());
  return fake;
}

/** Un personaje por cuenta; el ticket de `AYK` es el id de cuenta (`guid`). */
const CHARACTERS = [
  { account: "dctest1", guid: 17, id: 38, name: "Dcuno" },
  { account: "dctest2", guid: 18, id: 39, name: "Dcdos" },
] as const;

/** Login + game falsos. Cuentas válidas: `dctest1` y `dctest2` con contraseña `dctest`. */
async function fakeDemonis() {
  const owner = new WeakMap<net.Socket, (typeof CHARACTERS)[number]>();
  // Como el game 1.8.102: `GC` sin `YSS1` previo no crea la partida (GameClient.java:6378-6382).
  const soulStone = new WeakSet<net.Socket>();
  const game = await listen(
    (socket) => {
      socket.write(nul(POLICY));
      socket.write(nul("HG"));
    },
    (socket, line) => {
      const character = owner.get(socket);
      if (line.startsWith("AT")) {
        const found = CHARACTERS.find((c) => `AT${c.guid}` === line);
        if (found !== undefined) {
          owner.set(socket, found);
          socket.write(nul("ATK0"));
        }
      } else if (line === "AV") socket.write(nul("AV0"));
      else if (line === "AL" && character !== undefined) {
        socket.write(
          nul(
            `ALK86400000|1|${character.id};${character.name};1;80;-1;-1;-1;,,,,;0;2;0`,
          ),
        );
      } else if (line.startsWith("AS") && character !== undefined) {
        socket.write(
          nul(`ASK|${character.id}|${character.name}|1|8|0|80|-1|-1|-1|`),
        );
      } else if (line === "YSS1") {
        soulStone.add(socket);
      } else if (
        line === "GC1" &&
        character !== undefined &&
        soulStone.has(socket)
      ) {
        socket.write(nul(`GCK|1|${character.name}`));
        socket.write(nul("GDM|10298|0802221745|3a045c1f"));
      } else if (line === "GD") {
        // Respuesta de Demonis a GD: mapa 15x17 descifrado (SocketManager.java:338-349).
        socket.write(
          nul(
            `GDM|10298|0802221745||15|17|0|0|0|0|0|${"HhGaeaaaaa".repeat(479)}|1`,
          ),
        );
      } else if (line === "GI") {
        socket.write(nul("GDK"));
      }
    },
  );
  const account = new WeakMap<net.Socket, string>();
  const login = await listen(
    (socket) => {
      socket.write(nul(POLICY));
      socket.write(nul(`HC${KEY}`));
    },
    (socket, line) => {
      if (line.startsWith("1.43.7")) return;
      if (line === "Af") return;
      if (line.startsWith("#1")) {
        const password = decryptPassword(line, KEY);
        if (
          account.get(socket)?.startsWith("dctest") &&
          password === "dctest"
        ) {
          socket.write(nul("Af0|0|0|1|-1"));
          socket.write(nul("AdDcuno"));
          socket.write(nul("Ac0"));
          socket.write(nul("AH1;0;110;1|2;1;110;1"));
          socket.write(nul("AlK1"));
          socket.write(nul("AQDOFUS?"));
        } else {
          socket.write(nul("AlEf"));
          socket.end();
        }
        return;
      }
      if (line === "Ax") socket.write(nul("AxK86400000|2,1"));
      else if (line === "AX2") {
        const guid =
          CHARACTERS.find((c) => c.account === account.get(socket))?.guid ?? 17;
        socket.write(nul(`AYK127.0.0.1:${game.port};${guid}`));
        socket.end();
      } else account.set(socket, line);
    },
  );
  return { login, game };
}

function newHarness(): BotHarness {
  const h = createBotHarness();
  harnesses.push(h);
  return h;
}

describe("fake Demonis over real TCP", () => {
  it("raw login reaches the character list over the NodeTcpTransport", async () => {
    const { login } = await fakeDemonis();
    const h = newHarness();
    const result = await rawLogin(h, "h1", {
      account: "dctest1",
      password: "dctest",
      login: { host: "127.0.0.1", port: login.port },
      timeoutMs: 3000,
    });
    expect(result).toMatchObject({
      isGm: true,
      serverId: 2,
      ticket: "17",
      rejoin: false,
    });
    expect(result.characters).toHaveLength(1);
  });

  it("wrong password ends with AlEf and a closed login link", async () => {
    const { login } = await fakeDemonis();
    const h = newHarness();
    const error = await rawLogin(h, "h3", {
      account: "dctest3",
      password: "malamala",
      login: { host: "127.0.0.1", port: login.port },
      timeoutMs: 3000,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RawLoginError);
    expect((error as RawLoginError).code).toBe("f");
    // El servidor cierra tras AlEf: se espera el `closed` del enlace de login.
    await waitForStatus(h.log, "h3", "closed", { since: 0, timeoutMs: 3000 });
  });

  it("two parallel logins are spaced by the connect queue", async () => {
    const { login, game } = await fakeDemonis();
    const h = newHarness();
    const target = { host: "127.0.0.1", port: login.port };
    const [a, b] = await Promise.all([
      rawLogin(h, "h1", {
        account: "dctest1",
        password: "dctest",
        login: target,
        timeoutMs: 5000,
      }),
      rawLogin(h, "h2", {
        account: "dctest2",
        password: "dctest",
        login: target,
        timeoutMs: 5000,
      }),
    ]);
    expect(a.characters).toHaveLength(1);
    expect(b.characters).toHaveLength(1);
    const starts = (role: "login" | "game") =>
      h.log.entries
        .filter(
          (e) =>
            e.kind === "status" && e.status === "connecting" && e.role === role,
        )
        .map((e) => e.t)
        .sort((x, y) => x - y);
    const loginStarts = starts("login");
    expect(loginStarts).toHaveLength(2);
    expect(
      (loginStarts[1] as number) - (loginStarts[0] as number),
    ).toBeGreaterThanOrEqual(745);
    // Los dos game también salen de la misma cola `host:port`.
    expect(game.connections).toHaveLength(2);
    const gameStarts = starts("game");
    expect(gameStarts).toHaveLength(2);
    expect(
      (gameStarts[1] as number) - (gameStarts[0] as number),
    ).toBeGreaterThanOrEqual(745);
  });
});

/** Sesión de bot apuntando al login falso. */
function botSession(h: BotHarness, id: string, loginPort: number) {
  return createBotSession(h, id, {
    loginEndpoint: { host: "127.0.0.1", port: loginPort },
  });
}

const outLines = (h: BotHarness, sessionId: string): string[] =>
  h.log.entries.flatMap((e) =>
    e.kind === "line" && e.dir === "out" && e.sessionId === sessionId
      ? [e.line]
      : [],
  );

const SENT_PREFIXES = [
  "1.43.7e|es",
  "dctest1",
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
];

describe("session over real TCP (logic of the sprint04 e2e)", () => {
  it("enterWorld reaches the world and sends the 15 lines in order, one GD and one GI per GDM", async () => {
    const { login } = await fakeDemonis();
    const h = newHarness();
    const bs = botSession(h, "h1", login.port);
    const result = await enterWorld(bs, {
      account: "dctest1",
      password: "dctest",
      timeoutMs: 5000,
    });
    expect(result).toEqual({ characterId: 38, name: "Dcuno", mapId: 10298 });
    expect(bs.state.phase).toBe("world");
    expect(bs.state.map?.loaded).toBe(true);
    // La respuesta a GD construyó la rejilla.
    expect(selectMapGrid(bs.state)?.cellCount).toBe(479);
    const sent = outLines(h, "h1");
    SENT_PREFIXES.forEach((prefix, i) => {
      expect(sent[i]?.startsWith(prefix), `línea ${i}: ${sent[i]}`).toBe(true);
    });
    const gdm = h.log.entries.filter(
      (e) =>
        e.kind === "line" &&
        e.dir === "in" &&
        e.line.startsWith("GDM") &&
        e.line.split("|").length === 4,
    );
    expect(sent.filter((l) => l === "GI")).toHaveLength(gdm.length);
    // El login se cerró tras AYK (esperado): se llegó al mundo sin pasar por `closed`.
    expect(
      h.log.entries.some(
        (e) =>
          e.kind === "status" && e.role === "login" && e.status === "closed",
      ),
    ).toBe(true);
  });

  it("two accounts enter the world at once, spaced by the queue, each with its own ticket", async () => {
    const { login } = await fakeDemonis();
    const h = newHarness();
    const s1 = botSession(h, "h1", login.port);
    const s2 = botSession(h, "h2", login.port);
    const [a, b] = await Promise.all([
      enterWorld(s1, {
        account: "dctest1",
        password: "dctest",
        timeoutMs: 8000,
      }),
      enterWorld(s2, {
        account: "dctest2",
        password: "dctest",
        timeoutMs: 8000,
      }),
    ]);
    expect([a.name, b.name]).toEqual(["Dcuno", "Dcdos"]);
    expect(s1.state.phase).toBe("world");
    expect(s2.state.phase).toBe("world");
    const starts = (role: "login" | "game"): number[] =>
      h.log.entries
        .filter(
          (e) =>
            e.kind === "status" && e.status === "connecting" && e.role === role,
        )
        .map((e) => e.t)
        .sort((x, y) => x - y);
    for (const role of ["login", "game"] as const) {
      const t = starts(role);
      expect(t, role).toHaveLength(2);
      expect((t[1] as number) - (t[0] as number), role).toBeGreaterThanOrEqual(
        745,
      );
    }
    expect(outLines(h, "h1").find((l) => l.startsWith("AT"))).toBe("AT17");
    expect(outLines(h, "h2").find((l) => l.startsWith("AT"))).toBe("AT18");
  });

  it("a wrong password ends closed with AlEf over real TCP", async () => {
    const { login } = await fakeDemonis();
    const h = newHarness();
    const bs = botSession(h, "h3", login.port);
    const error = await enterWorld(bs, {
      account: "dctest3",
      password: "malamala",
      timeoutMs: 5000,
    }).catch((e: unknown) => e);
    expect((error as Error).message).toContain('"code":"f"');
    expect(bs.state.phase).toBe("closed");
    expect(bs.state.account?.lastError?.code).toBe("f");
    expect(bs.state.link.status).toBe("closed");
  });

  it("an unexpected remote close of the game link ends the session as closed", async () => {
    const { login } = await fakeDemonis();
    const h = newHarness();
    const bs = botSession(h, "h1", login.port);
    await enterWorld(bs, {
      account: "dctest1",
      password: "dctest",
      timeoutMs: 5000,
    });
    // El servidor falso corta la conexión del game.
    const closed = bs.waitForPhase("closed", { timeoutMs: 3000 });
    await new Promise<void>((resolve) => setImmediate(resolve));
    // Sprint 29: el `YEQ` tras la carga del mapa debe llegar al servidor falso antes de cerrar
    // (si no, el cierre con datos sin leer da `error` en vez de `remote`).
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
    // Se cierran los sockets del servidor desde fuera: el cliente ve `remote`.
    for (const close of closers.splice(0)) await close();
    const state = await closed;
    expect(state.link).toMatchObject({ role: "game", status: "closed" });
    expect(state.link.detail).toBe("remote");
  });
});
