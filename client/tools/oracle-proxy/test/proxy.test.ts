import { mkdtempSync, readFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FixtureRecord } from "@dc/protocol";
import { parseRecord } from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";
import type { OracleProxy } from "../src/proxy";
import { startProxy } from "../src/proxy";
import { createRecorder } from "../src/recorder";
import { createClientSplitter, createServerSplitter } from "../src/splitters";

const POLICY =
  '<?xml version="1.0" encoding="UTF-8"?><cross-domain-policy><site-control permitted-cross-domain-policies="all"/></cross-domain-policy>';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cond: () => boolean, ms = 3000): Promise<void> {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("waitFor agotado");
    await sleep(10);
  }
}

interface FakeServer {
  server: net.Server;
  port: number;
  sockets: net.Socket[];
  received: Buffer[];
}

function fakeServer(onConn?: (sock: net.Socket) => void): Promise<FakeServer> {
  const fs: FakeServer = {
    server: net.createServer(),
    port: 0,
    sockets: [],
    received: [],
  };
  fs.server.on("connection", (sock) => {
    fs.sockets.push(sock);
    sock.on("data", (d) => fs.received.push(d));
    onConn?.(sock);
  });
  return new Promise((resolve) => {
    fs.server.listen(0, "127.0.0.1", () => {
      const addr = fs.server.address();
      fs.port = typeof addr === "object" && addr ? addr.port : 0;
      resolve(fs);
    });
  });
}

interface Fixture {
  dir: string;
  recPath: string;
  proxy: OracleProxy;
  loginTarget: FakeServer;
  gameTarget: FakeServer;
}

const fixtures: Fixture[] = [];

async function setup(opts: {
  onLoginConn?: (sock: net.Socket) => void;
  onGameConn?: (sock: net.Socket) => void;
}): Promise<Fixture> {
  const dir = mkdtempSync(join(tmpdir(), "oracle-proxy-test-"));
  const recPath = join(dir, "rec.jsonl");
  const loginTarget = await fakeServer(opts.onLoginConn);
  const gameTarget = await fakeServer(opts.onGameConn);
  const recorder = createRecorder(recPath);
  const proxy = await startProxy({
    loginListen: { host: "127.0.0.1", port: 0 },
    gameListen: { host: "127.0.0.1", port: 0 },
    loginTarget: { host: "127.0.0.1", port: loginTarget.port },
    gameTarget: { host: "127.0.0.1", port: gameTarget.port },
    recorder,
    identifyTimeoutMs: 300,
  });
  const fx: Fixture = { dir, recPath, proxy, loginTarget, gameTarget };
  fixtures.push(fx);
  return fx;
}

async function teardown(fx: Fixture) {
  await fx.proxy.close();
  for (const s of [...fx.loginTarget.sockets, ...fx.gameTarget.sockets])
    s.destroy();
  await new Promise<void>((r) => {
    fx.loginTarget.server.close(() => r());
    fx.gameTarget.server.close(() => undefined);
  });
}

function readRecords(path: string): FixtureRecord[] {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map(parseRecord);
}

function connect(port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const s = net.createConnection(port, "127.0.0.1");
    s.once("connect", () => resolve(s));
    s.once("error", reject);
  });
}

afterEach(async () => {
  while (fixtures.length > 0) {
    const fx = fixtures.pop();
    if (fx) await teardown(fx);
  }
});

describe("splitters", () => {
  it("server splitter handles several messages and a partial one in the same chunk", () => {
    const sp = createServerSplitter();
    const first = sp.push(Buffer.from("aa\0bb\0cc"));
    expect(first.map((b) => b.toString())).toEqual(["aa", "bb"]);
    const second = sp.push(Buffer.from("c\0dd\0"));
    expect(second.map((b) => b.toString())).toEqual(["ccc", "dd"]);
  });

  it("server splitter does not break a multibyte UTF-8 char split across chunks", () => {
    const sp = createServerSplitter();
    const full = Buffer.from("élève\0", "utf8"); // C3 A9 6C C3 A8 76 65 00
    const out1 = sp.push(full.subarray(0, 4)); // corta en mitad del è (0xC3 sin su 0xA8)
    expect(out1).toHaveLength(0);
    const out2 = sp.push(full.subarray(4));
    const joined = Buffer.concat(out2).toString("utf8");
    expect(joined).toBe("élève");
    expect(joined).not.toContain("�");
  });

  it("client splitter splits frames on the terminator and on internal newline", () => {
    const sp = createClientSplitter();
    expect(sp.push(Buffer.from("acct\n#1HASH\n\0", "utf8"))).toEqual([
      "acct",
      "#1HASH",
    ]);
    expect(sp.push(Buffer.from("<policy-file-request/>\0", "utf8"))).toEqual([
      "<policy-file-request/>",
    ]);
    expect(sp.push(Buffer.from("AB\0", "utf8"))).toEqual(["AB"]);
  });
});

describe("proxy", () => {
  it("proxy forwards server messages byte-exact and records them", async () => {
    const fx = await setup({
      onLoginConn: (sock) => {
        sock.write(`${POLICY}\0HCaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\0`);
        setTimeout(() => sock.write("msg uno\0msg dos\0"), 50);
      },
    });
    const port = fx.proxy.loginEndpoint().port;
    const client = await connect(port);
    const received: Buffer[] = [];
    client.on("data", (d) => received.push(d));
    await waitFor(() => received.length > 0);
    client.write("1.43.7e|es\n\0");
    client.write("dctest1\n#1HASHHASH\n\0");
    client.write("Af\n\0");
    const expected = Buffer.concat([
      Buffer.from(`${POLICY}\0HCaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\0`),
      Buffer.from("msg uno\0msg dos\0"),
    ]);
    await waitFor(
      () => readRecords(fx.recPath).filter((r) => r.dir === "in").length >= 3,
    );
    // El proxy registra la línea antes de reenviarla: el cliente puede no tenerla aún.
    await waitFor(() => Buffer.concat(received).length >= expected.length);
    client.destroy();
    expect(Buffer.concat(received).equals(expected)).toBe(true);
    const recs = readRecords(fx.recPath);
    const inLines = recs.filter((r) => r.dir === "in").map((r) => r.line);
    expect(inLines).toEqual([
      "HCaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "msg uno",
      "msg dos",
    ]);
    const outLines = recs.filter((r) => r.dir === "out").map((r) => r.line);
    expect(outLines).toEqual(["1.43.7e|es", "dctest1", "#1<REDACTED>", "Af"]);
    expect(recs.every((r) => r.s === "h1" && r.ch === "login")).toBe(true);
  });

  it("client frame with internal newline is recorded as two out lines", async () => {
    const fx = await setup({
      onLoginConn: (sock) =>
        sock.write(`${POLICY}\0HCclave32caracteresexactamente00\0`),
    });
    const client = await connect(fx.proxy.loginEndpoint().port);
    client.write("dctest1\n#1HASHSUPER\n\0"); // un solo envio, dos paquetes
    client.write("Af\n\0");
    await waitFor(
      () => readRecords(fx.recPath).filter((r) => r.dir === "out").length >= 3,
    );
    const outLines = readRecords(fx.recPath)
      .filter((r) => r.dir === "out")
      .map((r) => r.line);
    expect(outLines.slice(0, 2)).toEqual(["dctest1", "#1<REDACTED>"]);
    // El servidor falso recibio los bytes tal cual (sin cambios C->S).
    await waitFor(() => fx.loginTarget.received.length > 0);
    expect(Buffer.concat(fx.loginTarget.received).toString("utf8")).toContain(
      "dctest1\n#1HASHSUPER\n\0",
    );
    client.destroy();
  });

  it("proxy rewrites AYK to the proxy game port and records the original", async () => {
    const fx = await setup({
      onLoginConn: (sock) => {
        sock.write(`${POLICY}\0HCclave32caracteresexactamente00\0`);
        setTimeout(
          () => sock.write("AlK0\0AxK31536000000|2,1\0AYK127.0.0.1:15555;17\0"),
          50,
        );
      },
    });
    const client = await connect(fx.proxy.loginEndpoint().port);
    const received: Buffer[] = [];
    client.on("data", (d) => received.push(d));
    client.write("1.43.7e|es\n\0");
    client.write("dctest1\n#1HASHSUPER\n\0");
    client.write("AX2\n\0");
    await waitFor(() =>
      Buffer.concat(received).toString("utf8").includes("AYK"),
    );
    const text = Buffer.concat(received).toString("utf8");
    const gamePort = fx.proxy.gameEndpoint().port;
    expect(text).toContain(`AYK127.0.0.1:${gamePort};17\0`);
    expect(text).not.toContain("AYK127.0.0.1:15555");
    const inLines = readRecords(fx.recPath)
      .filter((r) => r.dir === "in")
      .map((r) => r.line);
    expect(inLines).toContain("AYK127.0.0.1:15555;17");
    client.destroy();
  });

  it("game connection inherits the session of its AT ticket", async () => {
    const fx = await setup({
      onLoginConn: (sock) => {
        sock.write(`${POLICY}\0HCclave32caracteresexactamente00\0`);
        setTimeout(() => sock.write("AYK127.0.0.1:15555;17\0"), 50);
      },
      onGameConn: (sock) => sock.write(`${POLICY}\0HG\0`),
    });
    const login = await connect(fx.proxy.loginEndpoint().port);
    login.write("1.43.7e|es\n\0");
    login.write("dctest1\n#1HASHSUPER\n\0");
    login.write("AX2\n\0");
    await waitFor(() =>
      readRecords(fx.recPath).some((r) => r.line.includes("AYK")),
    );
    const game = await connect(fx.proxy.gameEndpoint().port);
    game.write("AT17\n\0");
    game.write("AV\n\0");
    await waitFor(
      () =>
        readRecords(fx.recPath).filter((r) => r.ch === "game" && r.s === "h1")
          .length >= 2,
    );
    const gameRecs = readRecords(fx.recPath).filter((r) => r.ch === "game");
    expect(gameRecs.every((r) => r.s === "h1")).toBe(true);
    expect(gameRecs.some((r) => r.line === "AT17")).toBe(true);
    login.destroy();
    game.destroy();
  });

  it("login connection with #S inherits the session of the switch ticket", async () => {
    const fx = await setup({
      onLoginConn: (sock) =>
        sock.write(`${POLICY}\0HCclave32caracteresexactamente00\0`),
      onGameConn: (sock) => sock.write(`${POLICY}\0HG\0`),
    });
    const game = await connect(fx.proxy.gameEndpoint().port);
    game.write("AT77\n\0"); // ticket desconocido -> g1
    await waitFor(() =>
      readRecords(fx.recPath).some((r) => r.ch === "game" && r.s === "g1"),
    );
    // El servidor manda HS<ticketDeCambio> a la conexion de game (g1).
    const gsock = fx.gameTarget.sockets[0];
    if (!gsock) throw new Error("sin socket de game en el destino");
    gsock.write("HSSW17_1791566118877_0f3a1234567890abcdef12345678\0");
    await sleep(50);
    const login2 = await connect(fx.proxy.loginEndpoint().port);
    login2.write("1.43.7e|es\n\0");
    login2.write("#S\n\0");
    login2.write("SW17_1791566118877_0f3a1234567890abcdef12345678\n\0");
    login2.write("Af\n\0");
    await waitFor(
      () =>
        readRecords(fx.recPath).filter(
          (r) => r.ch === "login" && r.s === "g1" && r.dir === "out",
        ).length >= 4,
    );
    const loginRecs = readRecords(fx.recPath).filter(
      (r) => r.ch === "login" && r.dir === "out",
    );
    expect(loginRecs.every((r) => r.s === "g1")).toBe(true);
    game.destroy();
    login2.destroy();
  });

  it("policy-only connection is not recorded", async () => {
    const fx = await setup({
      onLoginConn: (sock) => {
        sock.write(`${POLICY}\0`);
        sock.end();
      },
    });
    const client = await connect(fx.proxy.loginEndpoint().port);
    client.write("<policy-file-request/>\0");
    await waitFor(() => fx.proxy.stats().policyOnly >= 1, 1500);
    await sleep(50);
    expect(readRecords(fx.recPath)).toHaveLength(0);
    client.destroy();
  });
});
