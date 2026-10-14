import { createReplayTransport, systemClock } from "@dc/game-core";
import type { FixtureRecord } from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { RawLoginError, rawLogin } from "../src/flows/rawLogin";
import { type BotHarness, createBotHarness } from "../src/harness";
import { type SyntheticOptions, syntheticLogin } from "./synthetic";

const harnesses: BotHarness[] = [];

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.close();
});

/** Arnés sobre una réplica con puerta: la réplica avanza al ritmo del cliente. */
function replayHarness(records: FixtureRecord[]) {
  const replay = createReplayTransport(records, {
    clock: systemClock,
    speed: 0,
    gate: true,
    gateTimeoutMs: 3000,
  });
  const h = createBotHarness({ transport: replay });
  harnesses.push(h);
  return { h, replay };
}

async function run(
  opts: SyntheticOptions = {},
  extra: { serverId?: number } = {},
) {
  const { h, replay } = replayHarness(syntheticLogin(opts));
  const result = await rawLogin(h, "h1", {
    account: "dctest1",
    password: "dctest",
    timeoutMs: 2000,
    ...extra,
  });
  return { h, replay, result };
}

describe("rawLogin", () => {
  it("rawLogin picks the only online server", async () => {
    const { replay, result } = await run();
    expect(result).toMatchObject({
      isGm: true,
      serverId: 2,
      ticket: "17",
      game: { host: "127.0.0.1", port: 15555 },
      rejoin: false,
    });
    expect(result.servers.map((s) => [s.id, s.state])).toEqual([
      [1, 0],
      [2, 1],
    ]);
    expect(result.characters).toHaveLength(1);
    expect(result.characters[0]).toMatchObject({ id: 38, name: "Dcuno" });
    // Las líneas que envió son exactamente las del flujo de referencia.
    expect(replay.sent.map((s) => s.line.split("\n")[0])).toEqual([
      "1.43.7e|es",
      "dctest1",
      "Af",
      "Ax",
      "AX2",
      "AT17",
      "AV",
      "Ages",
      "AL",
    ]);
    expect(replay.sent[1]?.line).toMatch(/^dctest1\n#1.+/);
  });

  it("rawLogin uses the requested server and flags a gm-less account", async () => {
    const { result } = await run({ verdict: "AlK0" }, { serverId: 2 });
    expect(result.isGm).toBe(false);
    expect(result.serverId).toBe(2);
  });

  it("rawLogin fails with ambiguousServer for zero or several online servers", async () => {
    for (const servers of ["1;0;110;1|2;0;110;1", "1;1;110;1|2;1;110;1"]) {
      const { h } = replayHarness(syntheticLogin({ servers }));
      await expect(
        rawLogin(h, "h1", {
          account: "dctest1",
          password: "dctest",
          timeoutMs: 2000,
        }),
      ).rejects.toMatchObject({ code: "ambiguousServer" });
    }
  });

  it("rawLogin maps login errors, server errors and ticket rejection to codes", async () => {
    const wrongPassword = replayHarness(syntheticLogin({ verdict: "AlEf" }));
    const error = await rawLogin(wrongPassword.h, "h1", {
      account: "dctest1",
      password: "malamala",
      timeoutMs: 2000,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RawLoginError);
    expect((error as RawLoginError).code).toBe("f");

    const server = replayHarness(syntheticLogin({ selected: "AXEd" }));
    await expect(
      rawLogin(server.h, "h1", {
        account: "dctest1",
        password: "dctest",
        timeoutMs: 2000,
      }),
    ).rejects.toMatchObject({ code: "AXEd" });

    const ticket = replayHarness(syntheticLogin({ ticketReply: "ATE" }));
    await expect(
      rawLogin(ticket.h, "h1", {
        account: "dctest1",
        password: "dctest",
        timeoutMs: 2000,
      }),
    ).rejects.toMatchObject({ code: "ATE" });
  });

  it("rawLogin reports a rejoin when the game answers ASK directly", async () => {
    const { result } = await run({
      tail: ["ASK|38|Dcuno|1|8|0|80|-1|-1|-1|"],
    });
    expect(result.rejoin).toBe(true);
    expect(result.characters).toEqual([]);
  });

  it("rawLogin leaves the game link open for the caller", async () => {
    const { h } = await run();
    const last = [...h.log.entries].reverse().find((e) => e.kind === "status");
    expect(last).toMatchObject({ status: "open", role: "game" });
  });
});
