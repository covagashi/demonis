import {
  createFakeClock,
  createReplayTransport,
  type Endpoint,
} from "@dc/game-core";
import { describe, expect, it } from "vitest";

import { createRecordingTransport } from "../src/recordingTransport";
import { waitForLine, waitForPacket, waitForStatus } from "../src/waitFor";
import { syntheticLogin } from "./synthetic";

const login: Endpoint = { host: "127.0.0.1", port: 1135, role: "login" };

function setup(speed = 0) {
  const clock = createFakeClock(0);
  const rec = createRecordingTransport(
    createReplayTransport(syntheticLogin(), { clock, speed }),
    { clock },
  );
  return { clock, rec };
}

describe("waitFor", () => {
  it("waitForPacket rejects with the last lines on timeout", async () => {
    const { clock, rec } = setup();
    const opened = rec.open("h1", login);
    clock.advance(0);
    await opened;
    rec.send("h1", "dctest1\n#1secretisimo");
    const pending = waitForPacket(rec.log, "h1", "char.list", {
      timeoutMs: 5000,
      clock,
    });
    const outcome = pending.then(
      () => "resolved",
      (e: Error) => e.message,
    );
    clock.advance(5000);
    const message = await outcome;
    expect(message).toContain("timeout (5000 ms)");
    expect(message).toContain("waitForPacket(char.list)");
    expect(message).toContain("<- HCabcdefghijklmnopqrstuvwxyzabcdef");
    expect(message).toContain("-> dctest1");
    // Anonimizado: la contraseña cifrada no aparece.
    expect(message).toContain("-> #1<REDACTED>");
    expect(message).not.toContain("secretisimo");
  });

  it("waitForPacket dumps at most the last 20 lines", async () => {
    const { clock, rec } = setup();
    const opened = rec.open("h1", login);
    clock.advance(0);
    await opened;
    for (let i = 0; i < 30; i++) rec.send("h1", `L${i}`);
    const pending = waitForPacket(rec.log, "h1", "char.list", {
      timeoutMs: 1,
      clock,
    });
    const outcome = pending.catch((e: Error) => e.message);
    clock.advance(1);
    const message = await outcome;
    expect(message).toContain("-> L29");
    expect(message).toContain("-> L10");
    expect(message).not.toContain("-> L9\n");
    expect(message).toContain("últimas 20 líneas");
  });

  it("waitForPacket finds packets already received since a mark and new ones", async () => {
    const { clock, rec } = setup(1);
    const before = rec.log.mark();
    const opened = rec.open("h1", login);
    clock.advance(0);
    await opened;
    // Aún no ha llegado nada (speed 1): la espera es sobre entradas nuevas.
    const waiting = waitForPacket(rec.log, "h1", "login.hello", {
      since: before,
      clock,
    });
    clock.advance(30);
    const hello = await waiting;
    expect(hello).toMatchObject({ kind: "login.hello" });
    // Ya existe: se resuelve sin esperar, con `since` anterior.
    await expect(
      waitForPacket(rec.log, "h1", "login.hello", { since: before, clock }),
    ).resolves.toMatchObject({ kind: "login.hello" });
    // Con la marca actual (por defecto) no mira lo anterior.
    const late = waitForPacket(rec.log, "h1", "login.hello", {
      timeoutMs: 10,
      clock,
    });
    const outcome = late.catch(() => "timeout");
    clock.advance(10);
    expect(await outcome).toBe("timeout");
    // Predicado como función.
    await expect(
      waitForPacket(rec.log, "h1", (p) => p.kind === "login.hello", {
        since: before,
        clock,
      }),
    ).resolves.toMatchObject({ kind: "login.hello" });
  });

  it("waitForPacket rejects when the link closes while waiting", async () => {
    const { clock, rec } = setup(1);
    const opened = rec.open("h1", login);
    clock.advance(0);
    await opened;
    const waiting = waitForPacket(rec.log, "h1", "char.list", { clock });
    const outcome = waiting.catch((e: Error) => e.message);
    rec.close("h1");
    expect(await outcome).toContain("se cerró (local)");
  });

  it("waitForLine and waitForStatus match lines and states", async () => {
    const { clock, rec } = setup();
    const mark = rec.log.mark();
    const opened = rec.open("h1", login);
    clock.advance(0);
    await opened;
    await expect(
      waitForLine(rec.log, "h1", /^HC[a-z]{32}$/, { since: mark, clock }),
    ).resolves.toMatch(/^HC/);
    await expect(
      waitForStatus(rec.log, "h1", "open", { since: mark, clock }),
    ).resolves.toBeUndefined();
    const closed = waitForStatus(rec.log, "h1", "closed", { clock });
    rec.close("h1");
    await expect(closed).resolves.toBeUndefined();
    // Otra sesión no cuenta.
    const other = waitForStatus(rec.log, "h2", "open", {
      since: mark,
      timeoutMs: 5,
      clock,
    });
    const outcome = other.catch(() => "timeout");
    clock.advance(5);
    expect(await outcome).toBe("timeout");
  });
});
