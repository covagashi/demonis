import { createFakeClock } from "@dc/game-core";
import { afterEach, describe, expect, it } from "vitest";

import { closeRigs, drive, rig, tick } from "./rig";

afterEach(closeRigs);

describe("BotSession", () => {
  it("waitForPhase resolves at once when the phase already matches", async () => {
    const { session } = rig();
    const bs = session("h1");
    const state = await bs.waitForPhase("idle");
    expect(state.phase).toBe("idle");
  });

  it("waitForPhase follows the login to the world without polling", async () => {
    const { session } = rig();
    const bs = session("h1");
    const world = bs.waitForPhase("world", { timeoutMs: 1000 });
    expect(
      bs.do({
        type: "login",
        account: "dctest1",
        password: "dctest",
        serverId: 2,
        characterId: 38,
      }),
    ).toEqual({ ok: true });
    const state = await world;
    expect(state.character?.name).toBe("Dcuno");
    expect(bs.state).toBe(state);
  });

  it("waitForState rejects on timeout with the phase, lastError and recent lines", async () => {
    const clock = createFakeClock(0);
    const { session } = rig({ clock });
    const bs = session("h1");
    bs.do({ type: "login", account: "dctest1", password: "dctest" });
    const error = await drive(
      clock,
      bs.waitForState((s) => s.phase === "world", { timeoutMs: 800 }),
    ).catch((e: unknown) => e);
    const message = (error as Error).message;
    expect(message).toContain("timeout (800 ms)");
    expect(message).toContain("fase=serverPick");
    expect(message).toContain("lastError=null");
    expect(message).toContain("-> Ax");
    // Las líneas salen anonimizadas: la contraseña cifrada no aparece.
    expect(message).toContain("#1<REDACTED>");
    expect(message).not.toMatch(/#1[A-Za-z0-9_-]{4}/);
  });

  it("waitForState rejects early when the session closes first", async () => {
    const { session } = rig();
    const bs = session("h1");
    bs.do({ type: "login", account: "dctest1", password: "malamala" });
    const error = await bs
      .waitForState((s) => s.phase === "world")
      .catch((e: unknown) => e);
    expect((error as Error).message).toContain("se cerró antes de cumplirse");
    expect((error as Error).message).toContain('lastError={"code":"f"}');
    // Esperar justo `closed` sí funciona.
    expect((await bs.waitForPhase("closed")).phase).toBe("closed");
  });

  it("waitForPacket sees what the session received, from a mark", async () => {
    const { session } = rig();
    const bs = session("h1");
    const mark = bs.mark();
    bs.do({
      type: "login",
      account: "dctest1",
      password: "dctest",
      serverId: 2,
    });
    const packet = await bs.waitForPacket("login.ok", { since: mark });
    expect(packet).toEqual({ kind: "login.ok", isGm: true });
    await tick();
  });

  it("dispose stops the session and closes its link", async () => {
    const { session, server } = rig();
    const bs = session("h1");
    bs.do({ type: "login", account: "dctest1", password: "dctest" });
    const before = server.received.length;
    bs.dispose();
    await tick();
    expect(server.received.length).toBe(before);
    expect(bs.do({ type: "disconnect" })).toEqual({
      ok: false,
      reason: "phase",
    });
  });
});
