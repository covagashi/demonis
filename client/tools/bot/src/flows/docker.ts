/**
 * Reinicio del contenedor `demonis-game` para que cachee el grupo MJ de `Dcuno`
 * (`02-game/src/kernel/Main.java:69` imprime `Server is ready ! Waiting for connection..`).
 * Los procesos hijos se lanzan con `spawn` sin shell; todo lo externo entra por `DockerDeps`.
 */

import { spawn } from "node:child_process";

import type { Clock } from "@dc/game-core";

import type { BotHarness } from "../harness";
import { createBotSession } from "../session";

export const GAME_CONTAINER = "demonis-game";
export const READY_TEXT = "Server is ready ! Waiting for connection..";

export interface RunResult {
  code: number;
  /** Salida estándar y de error juntas (docker logs escribe en las dos). */
  output: string;
}

export interface DockerDeps {
  run(command: string, args: readonly string[]): Promise<RunResult>;
  clock: Clock;
  now(): Date;
  /** `true` si el login ve el servidor 2 en línea. */
  probeServerOnline(): Promise<boolean>;
  log(line: string): void;
  /** Plazos; los tests los reducen. */
  readyTimeoutMs?: number;
  readyPollMs?: number;
  probeAttempts?: number;
  probePollMs?: number;
}

/** `spawn` sin shell, recogiendo salida y código. */
export function runProcess(
  command: string,
  args: readonly string[],
): Promise<RunResult> {
  return new Promise<RunResult>((resolve, reject) => {
    const child = spawn(command, [...args], { shell: false });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      output += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, output }));
  });
}

function sleep(clock: Clock, ms: number): Promise<void> {
  return new Promise((resolve) => {
    clock.setTimeout(resolve, ms);
  });
}

/** `docker restart`, espera el mensaje de listo (300 s) y a que el login vea el servidor 2. */
export async function restartGameContainer(deps: DockerDeps): Promise<void> {
  const readyTimeoutMs = deps.readyTimeoutMs ?? 300_000;
  const readyPollMs = deps.readyPollMs ?? 2000;
  const probeAttempts = deps.probeAttempts ?? 12;
  const probePollMs = deps.probePollMs ?? 5000;

  const since = deps.now().toISOString();
  deps.log(`docker restart ${GAME_CONTAINER}`);
  const restarted = await deps.run("docker", ["restart", GAME_CONTAINER]);
  if (restarted.code !== 0) {
    throw new Error(
      `docker restart ${GAME_CONTAINER} falló (código ${restarted.code})`,
    );
  }

  const start = deps.clock.now();
  for (;;) {
    const logs = await deps.run("docker", [
      "logs",
      "--since",
      since,
      GAME_CONTAINER,
    ]);
    if (logs.output.includes(READY_TEXT)) break;
    if (deps.clock.now() - start >= readyTimeoutMs) {
      throw new Error(
        `${GAME_CONTAINER} no dijo "${READY_TEXT}" en ${Math.round(readyTimeoutMs / 1000)} s`,
      );
    }
    await sleep(deps.clock, readyPollMs);
  }
  deps.log(`${GAME_CONTAINER} listo; esperando al servidor 2 en el login`);

  for (let attempt = 1; attempt <= probeAttempts; attempt++) {
    if (await deps.probeServerOnline()) return;
    if (attempt < probeAttempts) await sleep(deps.clock, probePollMs);
  }
  throw new Error(
    `el login no ve el servidor 2 en línea tras ${probeAttempts} intentos`,
  );
}

/** Login de `dctest1` solo para mirar `AH`: el servidor 2 con estado 1. */
export async function probeServerOnline(
  h: BotHarness,
  password: string,
): Promise<boolean> {
  const bs = createBotSession(h, "h1");
  try {
    const login = bs.do({ type: "login", account: "dctest1", password });
    if (!login.ok) return false;
    const state = await bs
      .waitForState(
        (s) =>
          s.phase === "closed" ||
          (s.account?.servers.length ?? 0) > 0 ||
          (s.account?.lastError ?? null) !== null,
        { timeoutMs: 15_000 },
      )
      .catch(() => null);
    if (state === null) return false;
    return (state.account?.servers ?? []).some(
      (s) => s.id === 2 && s.state === 1,
    );
  } finally {
    bs.do({ type: "disconnect" });
    bs.dispose();
  }
}
