import { createFakeClock } from "@dc/game-core";
import { afterEach, describe, expect, it } from "vitest";

import { enterWorld } from "../src/flows/enterWorld";
import { closeRigs, rig, tick } from "./rig";

afterEach(closeRigs);

describe("enterWorld", () => {
  it("enterWorld reaches the world with the only server and character", async () => {
    const { server, session } = rig();
    const bs = session("h1");
    const result = await enterWorld(bs, {
      account: "dctest1",
      password: "dctest",
    });
    expect(result).toEqual({ characterId: 38, name: "Dcuno", mapId: 10298 });
    expect(bs.state.phase).toBe("world");
    expect(bs.state.map?.loaded).toBe(true);
    const sent = server.received.map((r) => r.line);
    expect(sent.filter((l) => l === "AX2")).toHaveLength(1);
    expect(sent.filter((l) => l === "GI")).toHaveLength(1);
  });

  it("enterWorld picks a character by name, ignoring case, or by id", async () => {
    const accounts = {
      dctest1: {
        password: "dctest",
        characters: [
          { id: 1, name: "Uno" },
          { id: 2, name: "Dos" },
        ],
      },
    };
    const byName = rig({ accounts });
    const a = await enterWorld(byName.session("h1"), {
      account: "dctest1",
      password: "dctest",
      character: "dOs",
    });
    expect(a.characterId).toBe(2);
    await byName.harness.close();

    const byId = rig({ accounts });
    const b = await enterWorld(byId.session("h1"), {
      account: "dctest1",
      password: "dctest",
      character: 1,
      serverId: 2,
    });
    expect(b.name).toBe("Uno");
  });

  it("enterWorld retries once after AlEd", async () => {
    const clock = createFakeClock(0);
    const { server, session } = rig({
      clock,
      alreadyConnectedOnce: ["dctest1"],
    });
    const bs = session("h1");
    const promise = enterWorld(bs, { account: "dctest1", password: "dctest" });
    // Todo es síncrono con el servidor falso: tras `AlEd` solo queda la espera de 2 s.
    await tick();
    expect(bs.state.phase).toBe("closed");
    expect(bs.state.account?.lastError).toEqual({ code: "d" });
    expect(server.logins).toBe(0);
    clock.advance(1999);
    await tick();
    expect(server.logins).toBe(0);
    clock.advance(1);
    const result = await promise;
    expect(result.name).toBe("Dcuno");
    expect(server.logins).toBe(1);
    const versions = server.received.filter((r) => r.line === "1.43.7e|es");
    expect(versions).toHaveLength(2);
  });

  it("enterWorld does not retry AlEd when retryOnAlreadyConnected is false", async () => {
    const { session } = rig({ alreadyConnectedOnce: ["dctest1"] });
    const error = await enterWorld(session("h1"), {
      account: "dctest1",
      password: "dctest",
      retryOnAlreadyConnected: false,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('"code":"d"');
  });

  it("enterWorld gives up after a second AlEd", async () => {
    const clock = createFakeClock(0);
    const { server, session } = rig({
      clock,
      alreadyConnected: { dctest1: 2 },
    });
    const promise = enterWorld(session("h1"), {
      account: "dctest1",
      password: "dctest",
    }).catch((e: unknown) => e);
    await tick();
    clock.advance(2000);
    const error = await promise;
    expect((error as Error).message).toContain('"code":"d"');
    expect(server.logins).toBe(0);
    expect(server.received.filter((r) => r.line === "1.43.7e|es")).toHaveLength(
      2,
    );
  });

  it("enterWorld fails with characterNotFound", async () => {
    const { session } = rig({
      accounts: {
        dctest1: {
          password: "dctest",
          characters: [
            { id: 1, name: "Uno" },
            { id: 2, name: "Dos" },
          ],
        },
        dctest2: { password: "dctest", characters: [] },
      },
    });
    const named = await enterWorld(session("h1"), {
      account: "dctest1",
      password: "dctest",
      character: "Nadie",
    }).catch((e: unknown) => e);
    expect((named as Error).message).toBe(
      "characterNotFound: ejecuta pnpm bot setup",
    );
    // Varios personajes y ninguno pedido, o cuenta sin personajes: también.
    const ambiguous = await enterWorld(session("h2"), {
      account: "dctest1",
      password: "dctest",
    }).catch((e: unknown) => e);
    expect((ambiguous as Error).message).toMatch(/^characterNotFound/);
    const empty = await enterWorld(session("h3"), {
      account: "dctest2",
      password: "dctest",
    }).catch((e: unknown) => e);
    expect((empty as Error).message).toMatch(/^characterNotFound/);
  });

  it("enterWorld ends with the closed session on a wrong password", async () => {
    const { session } = rig();
    const error = await enterWorld(session("h1"), {
      account: "dctest1",
      password: "malamala",
    }).catch((e: unknown) => e);
    expect((error as Error).message).toContain('"code":"f"');
  });

  it("enterWorld rejects an invalid login locally", async () => {
    const { server, session } = rig();
    const error = await enterWorld(session("h1"), {
      account: "dctest1",
      password: "ab",
    }).catch((e: unknown) => e);
    expect((error as Error).message).toBe(
      "enterWorld: login rechazado (invalid)",
    );
    expect(server.received).toEqual([]);
  });

  it("enterWorld reports ambiguousServer unless exactly one server is online", async () => {
    for (const servers of ["1;1;110;1|2;1;110;1", "1;0;110;1|2;0;110;1"]) {
      const { session } = rig({ servers });
      const error = await enterWorld(session("h1"), {
        account: "dctest1",
        password: "dctest",
      }).catch((e: unknown) => e);
      expect((error as Error).message, servers).toBe("ambiguousServer");
    }
    // Con --server explícito no hace falta elegir.
    const { session } = rig({ servers: "1;1;110;1|2;1;110;1" });
    const ok = await enterWorld(session("h1"), {
      account: "dctest1",
      password: "dctest",
      serverId: 2,
    });
    expect(ok.name).toBe("Dcuno");
  });
});
