import net from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import {
  canConnect,
  checkDemonis,
  DEMONIS_DOWN_MESSAGE,
  DEMONIS_TARGETS,
} from "../e2e/global-setup";

const servers: net.Server[] = [];

afterEach(async () => {
  for (const server of servers.splice(0)) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

/** Servidor en 127.0.0.1 con puerto efímero que cuenta conexiones y bytes recibidos. */
async function listen(): Promise<{
  port: number;
  stats: { connections: number; bytes: number };
}> {
  const stats = { connections: 0, bytes: 0 };
  const server = net.createServer((socket) => {
    stats.connections++;
    socket.on("data", (chunk) => {
      stats.bytes += chunk.length;
    });
    socket.on("error", () => undefined);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { port: (server.address() as net.AddressInfo).port, stats };
}

/** Un puerto efímero libre que acaba de cerrarse (nadie escucha). */
async function closedPort(): Promise<number> {
  const { port } = await listen();
  const server = servers.pop() as net.Server;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

describe("e2e global setup", () => {
  it("global setup targets the documented Demonis ports", () => {
    expect(DEMONIS_TARGETS.map((t) => `${t.host}:${t.port}`)).toEqual([
      "127.0.0.1:1135",
      "127.0.0.1:15555",
    ]);
    expect(DEMONIS_DOWN_MESSAGE).toBe(
      "Demonis no responde: cd ../Demonis && docker compose -p demonis up -d",
    );
  });

  it("global setup connects and closes without sending anything", async () => {
    const { port, stats } = await listen();
    expect(await canConnect("127.0.0.1", port, 1000)).toBe(true);
    await checkDemonis([{ name: "fake", host: "127.0.0.1", port }], 1000);
    await expect.poll(() => stats.connections).toBe(2);
    expect(stats.bytes).toBe(0);
  });

  it("global setup fails with the docker command when a port is closed", async () => {
    const up = await listen();
    const down = await closedPort();
    expect(await canConnect("127.0.0.1", down, 1000)).toBe(false);
    const error = await checkDemonis(
      [
        { name: "login", host: "127.0.0.1", port: up.port },
        { name: "game", host: "127.0.0.1", port: down },
      ],
      1000,
    ).catch((e: unknown) => e);
    expect((error as Error).message).toContain(DEMONIS_DOWN_MESSAGE);
    expect((error as Error).message).toContain(`game 127.0.0.1:${down}`);
    expect((error as Error).message).not.toContain("login 127.0.0.1");
  });
});
