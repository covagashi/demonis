import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { startRecording } from "../src/record";

const POLICY = '<?xml version="1.0" encoding="UTF-8"?><cross-domain-policy/>';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fakeServer(greeting: string): Promise<{
  server: net.Server;
  port: number;
  sockets: net.Socket[];
}> {
  const sockets: net.Socket[] = [];
  const server = net.createServer((sock) => {
    sockets.push(sock);
    if (greeting !== "") sock.write(greeting);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        port: typeof addr === "object" && addr ? addr.port : 0,
        sockets,
      });
    });
  });
}

function connect(port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const s = net.createConnection(port, "127.0.0.1");
    s.once("connect", () => resolve(s));
    s.once("error", reject);
  });
}

let dir: string | undefined;
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
  dir = undefined;
});

describe("record", () => {
  it("arranca listeners, crea el fichero REC y graba al cerrar", async () => {
    dir = await mkdtemp(join(tmpdir(), "record-test-"));
    const loginTarget = await fakeServer(
      `${POLICY}\0HCclave32caracteresexactamente00\0`,
    );
    const gameTarget = await fakeServer("");
    const h = await startRecording({
      name: "test-boot",
      loginListen: { host: "127.0.0.1", port: 0 },
      gameListen: { host: "127.0.0.1", port: 0 },
      loginTarget: { host: "127.0.0.1", port: loginTarget.port },
      gameTarget: { host: "127.0.0.1", port: gameTarget.port },
      outDir: dir,
      timestamp: () => "00000000-000000",
    });
    try {
      expect(h.outPath.endsWith("00000000-000000-test-boot.jsonl")).toBe(true);
      expect(existsSync(h.outPath)).toBe(true);
      const le = h.proxy.loginEndpoint();
      const ge = h.proxy.gameEndpoint();
      expect(le.host).toBe("127.0.0.1");
      expect(le.port).toBeGreaterThan(0);
      expect(ge.port).toBeGreaterThan(0);

      const client = await connect(le.port);
      client.write("dctest1\n#1SECRETO\n\0");
      client.write("Af\n\0");
      await sleep(150);
      client.destroy();

      await h.recorder.close();
      const lines = (await readFile(h.outPath, "utf8"))
        .split("\n")
        .filter((l) => l.trim() !== "")
        .map((l) => JSON.parse(l) as { dir: string; line: string });
      expect(lines.filter((r) => r.dir === "in").map((r) => r.line)).toContain(
        "HCclave32caracteresexactamente00",
      );
      const outs = lines.filter((r) => r.dir === "out").map((r) => r.line);
      expect(outs).toEqual(["dctest1", "#1<REDACTED>", "Af"]);
    } finally {
      await h.proxy.close();
      await h.recorder.close();
      for (const s of [...loginTarget.sockets, ...gameTarget.sockets])
        s.destroy();
      loginTarget.server.close();
      gameTarget.server.close();
    }
  });
});
