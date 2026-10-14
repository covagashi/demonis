/**
 * Subcomandos de la CLI que usan la sesión de `game-core` (sprint 04): `enter`, `admin`,
 * `reset` y `setup`. Salida y códigos: `OK ...` y 0; un fallo del flujo se propaga como error y
 * `runCli` lo imprime como `error: ...` con código 2; `setup` con el MJ pendiente sale con 1.
 */

import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { systemClock } from "@dc/game-core";

import { main as dbApply } from "../scripts/db-apply";
import {
  type CliIo,
  parseFlags,
  resolveLogin,
  resolvePassword,
  UsageError,
} from "./cliCommon";
import { admin } from "./flows/admin";
import {
  probeServerOnline,
  restartGameContainer,
  runProcess,
} from "./flows/docker";
import { enterWorld } from "./flows/enterWorld";
import { DEFAULT_LOGIN } from "./flows/rawLogin";
import { HOME, resetCharacter } from "./flows/resetCharacter";
import { type RestartMode, runSetup } from "./flows/setup";
import { type BotHarness, createBotHarness } from "./harness";
import { type BotSession, createBotSession } from "./session";

const SQL_FILE = fileURLToPath(
  new URL("../sql/test-accounts.sql", import.meta.url),
);

function noPositional(positional: readonly string[]): void {
  if (positional.length > 0) {
    throw new UsageError(`argumento inesperado: ${positional[0]}`);
  }
}

function newHarness(
  io: CliIo,
  opts: { recordPath?: string; password?: string } = {},
): BotHarness {
  return (io.createHarness ?? createBotHarness)(opts);
}

async function closeAll(bs: BotSession | null, h: BotHarness): Promise<void> {
  if (bs !== null) {
    bs.do({ type: "disconnect" });
    bs.dispose();
  }
  await h.close();
}

/** `bot enter --account <a> [...]` -> `OK enter <a> character=<nombre>(<id>) map=<mapa> phase=world`. */
export async function runEnter(
  argv: readonly string[],
  io: CliIo,
): Promise<number> {
  const { positional, flags } = parseFlags(argv, [
    "account",
    "password",
    "character",
    "server",
    "login",
    "record",
    "stay",
  ]);
  noPositional(positional);
  const account = flags.get("account");
  if (account === undefined || account === "") {
    throw new UsageError("falta --account");
  }
  const password = resolvePassword(account, flags.get("password"), io.env);
  const serverFlag = flags.get("server");
  let serverId: number | undefined;
  if (serverFlag !== undefined) {
    serverId = Number(serverFlag);
    if (!Number.isInteger(serverId) || serverId <= 0) {
      throw new UsageError("--server debe ser un entero positivo");
    }
  }
  const characterFlag = flags.get("character");
  const character =
    characterFlag === undefined
      ? undefined
      : /^\d+$/.test(characterFlag)
        ? Number(characterFlag)
        : characterFlag;
  const stayFlag = flags.get("stay");
  const stay = stayFlag === undefined ? 0 : Number(stayFlag);
  if (!Number.isInteger(stay) || stay < 0) {
    throw new UsageError("--stay debe ser un entero de milisegundos");
  }
  const login = resolveLogin(flags.get("login"), io.env, DEFAULT_LOGIN);
  const recordPath = flags.get("record");
  // Un escenario se graba entero: se parte de un fichero vacío.
  if (recordPath !== undefined) rmSync(recordPath, { force: true });

  const harness = newHarness(io, {
    password,
    ...(recordPath === undefined ? {} : { recordPath }),
  });
  const bs = createBotSession(harness, "h1", { loginEndpoint: login });
  try {
    const result = await enterWorld(bs, {
      account,
      password,
      ...(serverId === undefined ? {} : { serverId }),
      ...(character === undefined ? {} : { character }),
    });
    if (stay > 0) {
      await new Promise<void>((resolve) => {
        harness.clock.setTimeout(resolve, stay);
      });
    }
    io.out(
      `OK enter ${account} character=${result.name}(${result.characterId}) map=${result.mapId} phase=world`,
    );
    return 0;
  } finally {
    await closeAll(bs, harness);
  }
}

/** `bot admin "<comando>" [--account dctest1]` -> una línea por `BAT` recibido. */
export async function runAdmin(
  argv: readonly string[],
  io: CliIo,
): Promise<number> {
  const { positional, flags } = parseFlags(argv, [
    "account",
    "password",
    "character",
    "login",
  ]);
  const command = positional[0];
  if (command === undefined || positional.length > 1) {
    throw new UsageError('uso: bot admin "<comando>" [--account dctest1]');
  }
  const account = flags.get("account") ?? "dctest1";
  const password = resolvePassword(account, flags.get("password"), io.env);
  const login = resolveLogin(flags.get("login"), io.env, DEFAULT_LOGIN);
  const characterFlag = flags.get("character");
  const harness = newHarness(io, { password });
  const bs = createBotSession(harness, "h1", { loginEndpoint: login });
  try {
    await enterWorld(bs, {
      account,
      password,
      ...(characterFlag === undefined ? {} : { character: characterFlag }),
    });
    const texts = await admin(bs, command);
    for (const text of texts) io.out(text);
    if (texts.length === 0) {
      io.err("sin respuesta (¿MJ activo en el game? ejecuta pnpm bot setup)");
      return 1;
    }
    return 0;
  } finally {
    await closeAll(bs, harness);
  }
}

/** `bot reset --name <personaje> [--map <id> --cell <id>]` -> `OK reset <nombre>`. */
export async function runReset(
  argv: readonly string[],
  io: CliIo,
): Promise<number> {
  const { positional, flags } = parseFlags(argv, [
    "name",
    "map",
    "cell",
    "password",
    "login",
  ]);
  noPositional(positional);
  const name = flags.get("name");
  if (name === undefined || name === "") throw new UsageError("falta --name");
  const mapFlag = flags.get("map");
  const cellFlag = flags.get("cell");
  if ((mapFlag === undefined) !== (cellFlag === undefined)) {
    throw new UsageError("--map y --cell van juntos");
  }
  const home =
    mapFlag === undefined || cellFlag === undefined
      ? HOME
      : { mapId: Number(mapFlag), cellId: Number(cellFlag) };
  if (
    !Number.isInteger(home.mapId) ||
    !Number.isInteger(home.cellId) ||
    home.mapId < 0 ||
    home.cellId < 0
  ) {
    throw new UsageError("--map y --cell deben ser enteros");
  }
  const password = resolvePassword("dctest1", flags.get("password"), io.env);
  const login = resolveLogin(flags.get("login"), io.env, DEFAULT_LOGIN);
  const harness = newHarness(io, { password });
  // La sesión MJ temporal (`h8`, dctest1) es de este comando.
  const gm = createBotSession(harness, "h8", { loginEndpoint: login });
  try {
    await enterWorld(gm, { account: "dctest1", password, character: "Dcuno" });
    await resetCharacter(name, { admin: gm, home });
    io.out(`OK reset ${name}`);
    return 0;
  } finally {
    await closeAll(gm, harness);
  }
}

/** `bot setup [--restart-game auto|never|always]`. */
export async function runSetupCommand(
  argv: readonly string[],
  io: CliIo,
): Promise<number> {
  const { positional, flags } = parseFlags(argv, ["restart-game"]);
  noPositional(positional);
  const modeFlag = flags.get("restart-game") ?? "auto";
  if (modeFlag !== "auto" && modeFlag !== "never" && modeFlag !== "always") {
    throw new UsageError("--restart-game debe ser auto, never o always");
  }
  const mode: RestartMode = modeFlag;
  const password = resolvePassword("dctest1", undefined, io.env);
  const harness = newHarness(io, { password });
  try {
    return await runSetup(mode, {
      harness,
      applySql:
        io.applySql ??
        (async () => {
          const code = dbApply([SQL_FILE]);
          if (code !== 0) {
            throw new Error(
              `db-apply falló (código ${code}): ¿está demonis-mariadb en marcha?`,
            );
          }
        }),
      restartGame:
        io.restartGame === undefined
          ? () =>
              restartGameContainer({
                run: runProcess,
                clock: systemClock,
                now: () => new Date(),
                probeServerOnline: () => probeServerOnline(harness, password),
                log: (line) => io.out(line),
              })
          : () =>
              (io.restartGame as NonNullable<CliIo["restartGame"]>)(harness),
      out: (line) => io.out(line),
      err: (line) => io.out(line),
      password: (account) => resolvePassword(account, undefined, io.env),
    });
  } finally {
    await harness.close();
  }
}
