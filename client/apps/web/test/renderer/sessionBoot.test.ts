import {
  createFakeClock,
  createReplayTransport,
  createSession,
  EMPTY_LANG,
} from "@dc/game-core";
import { describe, expect, it } from "vitest";

import {
  bootReplaySession,
  parseBootQuery,
} from "../../src/renderer/session/boot";
import { createSessionRegistry } from "../../src/renderer/session/registry";

describe("renderer session boot", () => {
  it("boot parses the replay query written by the main process", () => {
    expect(parseBootQuery("")).toEqual({ replay: null, perf: false });
    expect(parseBootQuery("?perf=1")).toEqual({ replay: null, perf: true });
    expect(parseBootQuery("?replay=h1&server=2&character=38&perf=1")).toEqual({
      replay: { sessionId: "h1", serverId: 2, characterId: 38 },
      perf: true,
    });
    expect(parseBootQuery("?replay=h1&server=abc&character=-4").replay).toEqual(
      {
        sessionId: "h1",
      },
    );
  });

  it("boot opens the replay session and the registry exposes its state", async () => {
    const clock = createFakeClock();
    const replay = createReplayTransport(
      [{ t: 0, dir: "in", s: "h1", ch: "login", line: `HC${"a".repeat(32)}` }],
      { clock, speed: 0 },
    );
    expect(bootReplaySession({ replay: null, perf: false }, replay)).toBeNull();
    const session = bootReplaySession(
      {
        replay: { sessionId: "h1", serverId: 2, characterId: 38 },
        perf: false,
      },
      replay,
    );
    expect(session?.id).toBe("h1");
    const registry = createSessionRegistry();
    expect(registry.activeState()).toBeNull();
    let notified = 0;
    registry.subscribe(() => notified++);
    if (session === null) throw new Error("sin sesión");
    registry.add(session);
    expect(registry.activeState()).toBe(session.getState());
    const before = notified;
    await clock.runUntilIdle();
    expect(notified).toBeGreaterThan(before);
    expect(registry.activeState()?.phase).toBe("login");

    // Una segunda sesión no cambia la activa hasta pedirlo.
    const other = createSession({
      id: "h2",
      transport: replay,
      lang: EMPTY_LANG,
      clock,
    });
    registry.add(other);
    expect(registry.activeState()?.sessionId).toBe("h1");
    registry.setActive("h2");
    expect(registry.activeState()?.sessionId).toBe("h2");
    registry.remove("h2");
    expect(registry.activeState()?.sessionId).toBe("h1");
    session.dispose();
    other.dispose();
  });
});
