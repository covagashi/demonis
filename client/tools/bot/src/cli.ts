/**
 * CLI del bot headless (`pnpm bot ...`).
 *
 *   pnpm bot login --account <a> [--password <p>] [--server <id>] [--login <host:port>] [--record <ruta.jsonl>]
 *     -> `OK login <a> gm=<0|1> server=<id> characters=<n>` y código 0;
 *        error de servidor -> `ERROR <código>` y código 1; uso o red -> mensaje y código 2.
 *   pnpm bot replay <ruta.jsonl> [--session h1]
 *     -> reproduce el fichero con `ReplayTransport` (speed 0, sin puerta), imprime
 *        `<t> <kind> <prefijo3>` por línea `in` y al final
 *        `OK <n> lines unknown=<u> malformed=<m>` (código 1 si `m > 0`).
 *
 *   pnpm bot enter --account <a> [--character <nombre|id>] [--server <id>] [--record <ruta.jsonl>] [--stay <ms>]
 *     -> `OK enter <a> character=<nombre>(<id>) map=<mapa> phase=world` (sesión de game-core).
 *   pnpm bot admin "<comando>" [--account dctest1]   -> una línea por `BAT` recibido.
 *   pnpm bot reset --name <personaje> [--map <id> --cell <id>]   -> `OK reset <nombre>`.
 *   pnpm bot setup [--restart-game auto|never|always]   -> tabla de cuentas y `OK setup`.
 *
 * Contraseña: `--password`, si no `DC_TEST_PASSWORD`, si no `dctest` para cuentas
 * `^dctest[1-8]$`; nunca se imprime. Destino: `--login`, si no `DC_LOGIN`, si no `127.0.0.1:1135`.
 */

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import {
  createReplayTransport,
  type Endpoint,
  isValidSessionId,
  type SessionId,
  systemClock,
  type Transport,
} from "@dc/game-core";
import {
  DEFAULT_PARSE_CONTEXT,
  type FixtureRecord,
  isPolicyLine,
  parseRecord,
  parseServer,
} from "@dc/protocol";
import {
  type CliIo,
  parseFlags,
  parseHostPort,
  resolvePassword,
  UsageError,
} from "./cliCommon";
import { runAdmin, runEnter, runReset, runSetupCommand } from "./cliWorld";
import { DEFAULT_LOGIN, RawLoginError, rawLogin } from "./flows/rawLogin";
import { createBotHarness } from "./harness";

export type { CliIo } from "./cliCommon";
export { resolvePassword } from "./cliCommon";

const USAGE = [
  "uso:",
  "  bot login --account <a> [--password <p>] [--server <id>] [--login <host:port>] [--record <ruta.jsonl>]",
  "  bot replay <ruta.jsonl> [--session h1]",
  "  bot enter --account <a> [--password <p>] [--character <nombre|id>] [--server <id>] [--login <host:port>] [--record <ruta.jsonl>] [--stay <ms>]",
  '  bot admin "<comando>" [--account dctest1] [--password <p>] [--login <host:port>]',
  "  bot reset --name <personaje> [--map <id> --cell <id>] [--login <host:port>]",
  "  bot setup [--restart-game auto|never|always]",
].join("\n");

async function runLogin(argv: readonly string[], io: CliIo): Promise<number> {
  const { positional, flags } = parseFlags(argv, [
    "account",
    "password",
    "server",
    "login",
    "record",
  ]);
  if (positional.length > 0) {
    throw new UsageError(`argumento inesperado: ${positional[0]}`);
  }
  const account = flags.get("account");
  if (account === undefined || account === "") {
    throw new UsageError("falta --account");
  }
  const password = resolvePassword(account, flags.get("password"), io.env);
  const serverFlag = flags.get("server");
  let serverId: number | undefined;
  if (serverFlag !== undefined) {
    serverId = Number(serverFlag);
    if (!Number.isInteger(serverId) || serverId < 0) {
      throw new UsageError("--server debe ser un entero");
    }
  }
  const loginText = flags.get("login") ?? io.env.DC_LOGIN;
  const login =
    loginText === undefined || loginText === ""
      ? { ...DEFAULT_LOGIN }
      : parseHostPort(loginText, "--login");
  const recordPath = flags.get("record");

  const harnessOpts: { recordPath?: string; password: string } = { password };
  if (recordPath !== undefined) harnessOpts.recordPath = recordPath;
  const harness = (io.createHarness ?? createBotHarness)(harnessOpts);
  try {
    const result = await rawLogin(harness, "h1", {
      account,
      password,
      ...(serverId === undefined ? {} : { serverId }),
      login,
    });
    io.out(
      `OK login ${account} gm=${result.isGm ? 1 : 0} server=${result.serverId} characters=${result.characters.length}`,
    );
    return 0;
  } catch (err) {
    if (err instanceof RawLoginError) {
      io.out(`ERROR ${err.code}`);
      return 1;
    }
    throw err;
  } finally {
    await harness.close();
  }
}

/** Trozos consecutivos del mismo canal, en orden: cada uno es un `open` del `ReplayTransport`. */
function channelSegments(
  records: readonly FixtureRecord[],
): Array<Endpoint["role"]> {
  const segments: Array<Endpoint["role"]> = [];
  let current: Endpoint["role"] = "login";
  let started = false;
  for (const record of records) {
    const ch: Endpoint["role"] = record.ch ?? current;
    if (!started || ch !== current) {
      segments.push(ch);
      current = ch;
      started = true;
    }
  }
  return segments;
}

async function runReplay(argv: readonly string[], io: CliIo): Promise<number> {
  const { positional, flags } = parseFlags(argv, ["session"]);
  const path = positional[0];
  if (path === undefined || positional.length > 1) {
    throw new UsageError("uso: bot replay <ruta.jsonl> [--session h1]");
  }
  const sessionId: SessionId = flags.get("session") ?? "h1";
  if (!isValidSessionId(sessionId)) {
    throw new UsageError("--session debe ser h1..h8");
  }

  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    throw new UsageError(
      `no se puede leer ${path} (${(err as NodeJS.ErrnoException).code ?? "error"})`,
    );
  }
  const all: FixtureRecord[] = [];
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (line.trim() === "") continue;
    try {
      all.push(parseRecord(line));
    } catch (err) {
      throw new UsageError(
        `${path}, línea ${index + 1}: ${err instanceof Error ? err.message : "formato inválido"}`,
      );
    }
  }
  const records = all.filter((r) => r.s === sessionId);
  if (records.length === 0) {
    throw new UsageError(
      `${path} no tiene registros de la sesión ${sessionId}`,
    );
  }

  // `t` de cada línea `in` que llegará al cliente (la política y lo vacío se descartan).
  const inTimes = records
    .filter((r) => r.dir === "in" && r.line !== "" && !isPolicyLine(r.line))
    .map((r) => r.t);

  const replay: Transport = createReplayTransport(records, {
    clock: systemClock,
    speed: 0,
  });
  let delivered = 0;
  let unknown = 0;
  let malformed = 0;
  replay.onLine((_s, line) => {
    const packet = parseServer(line, DEFAULT_PARSE_CONTEXT);
    if (packet.kind === "unknown") unknown++;
    if (packet.kind === "malformed") malformed++;
    io.out(`${inTimes[delivered] ?? 0} ${packet.kind} ${line.slice(0, 3)}`);
    delivered++;
  });

  for (const role of channelSegments(records)) {
    // Con speed 0 y sin puerta, la réplica entrega todo el trozo al abrir.
    await replay.open(sessionId, { host: "127.0.0.1", port: 1, role });
    replay.close(sessionId);
  }

  io.out(`OK ${delivered} lines unknown=${unknown} malformed=${malformed}`);
  return malformed > 0 ? 1 : 0;
}

/** Ejecuta la CLI y devuelve el código de salida. Nunca imprime contraseñas. */
export async function runCli(
  argv: readonly string[],
  io: CliIo,
): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === "login") return await runLogin(rest, io);
    if (command === "replay") return await runReplay(rest, io);
    if (command === "enter") return await runEnter(rest, io);
    if (command === "admin") return await runAdmin(rest, io);
    if (command === "reset") return await runReset(rest, io);
    if (command === "setup") return await runSetupCommand(rest, io);
    throw new UsageError(
      command === undefined
        ? "falta el subcomando"
        : `subcomando desconocido: ${command}`,
    );
  } catch (err) {
    if (err instanceof UsageError) {
      io.err(`${err.message}\n${USAGE}`);
      return 2;
    }
    // Errores de red o del flujo (timeout, rechazo del transporte...): sin contenido de líneas.
    const message = err instanceof Error ? err.message : String(err);
    io.err(`error: ${message.split("\n")[0] ?? "desconocido"}`);
    return 2;
  }
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  runCli(process.argv.slice(2), {
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
    env: process.env,
  }).then(
    (code) => {
      process.exitCode = code;
    },
    (err: unknown) => {
      process.stderr.write(
        `error: ${err instanceof Error ? err.message : String(err)}\n`,
      );
      process.exitCode = 2;
    },
  );
}
