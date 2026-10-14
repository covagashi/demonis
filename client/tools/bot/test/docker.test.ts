import { createFakeClock } from "@dc/game-core";
import { describe, expect, it } from "vitest";

import {
  type DockerDeps,
  READY_TEXT,
  type RunResult,
  restartGameContainer,
} from "../src/flows/docker";
import { drive } from "./rig";

function setup(
  over: { readyAfter?: number; online?: boolean[]; restartCode?: number } = {},
) {
  const clock = createFakeClock(Date.parse("2026-10-10T12:00:00Z"));
  const calls: Array<{ command: string; args: readonly string[] }> = [];
  let logPolls = 0;
  const probes = [...(over.online ?? [true])];
  const deps: DockerDeps = {
    clock,
    now: () => new Date(clock.now()),
    log: () => undefined,
    probeServerOnline: async () => probes.shift() ?? false,
    run: async (command, args): Promise<RunResult> => {
      calls.push({ command, args });
      if (args[0] === "restart") {
        return { code: over.restartCode ?? 0, output: "demonis-game" };
      }
      logPolls++;
      return {
        code: 0,
        output:
          logPolls > (over.readyAfter ?? 2)
            ? `arrancando\n${READY_TEXT}\n`
            : "arrancando\n",
      };
    },
  };
  return { clock, calls, deps, polls: () => logPolls };
}

describe("restartGameContainer", () => {
  it("restarts, polls the logs every 2 s from the restart time and waits for the server", async () => {
    const { clock, calls, deps, polls } = setup({
      readyAfter: 3,
      online: [false, false, true],
    });
    const start = clock.now();
    await drive(clock, restartGameContainer(deps));
    expect(calls[0]).toEqual({
      command: "docker",
      args: ["restart", "demonis-game"],
    });
    const logCalls = calls.slice(1);
    expect(logCalls).toHaveLength(4);
    expect(polls()).toBe(4);
    for (const call of logCalls) {
      expect(call.command).toBe("docker");
      expect(call.args).toEqual([
        "logs",
        "--since",
        "2026-10-10T12:00:00.000Z",
        "demonis-game",
      ]);
    }
    // 3 esperas de 2 s entre sondeos de logs y 2 de 5 s entre sondeos del login.
    expect(clock.now() - start).toBeGreaterThanOrEqual(6000 + 10_000);
  });

  it("fails when docker restart fails", async () => {
    const { clock, deps } = setup({ restartCode: 1 });
    const error = await drive(clock, restartGameContainer(deps)).catch(
      (e: unknown) => e,
    );
    expect((error as Error).message).toContain("docker restart demonis-game");
  });

  it("fails after 300 s without the ready message", async () => {
    const { clock, deps } = setup({ readyAfter: Number.POSITIVE_INFINITY });
    const start = clock.now();
    const error = await drive(clock, restartGameContainer(deps), 500).catch(
      (e: unknown) => e,
    );
    expect((error as Error).message).toContain(READY_TEXT);
    expect(clock.now() - start).toBeGreaterThanOrEqual(300_000);
    expect(clock.now() - start).toBeLessThan(310_000);
  });

  it("fails after 12 probes when the login never shows server 2 online", async () => {
    const { clock, deps } = setup({ online: [] });
    let probes = 0;
    deps.probeServerOnline = async () => {
      probes++;
      return false;
    };
    const error = await drive(clock, restartGameContainer(deps), 500).catch(
      (e: unknown) => e,
    );
    expect(probes).toBe(12);
    expect((error as Error).message).toContain("12 intentos");
  });
});
