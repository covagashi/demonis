/**
 * Piezas comunes de la CLI del bot: E/S inyectable, errores de uso y lectura de opciones.
 */

import type { BotHarness } from "./harness";

export interface CliIo {
  out(line: string): void;
  err(line: string): void;
  env: Readonly<Record<string, string | undefined>>;
  /** Para tests: crea el arnés (por defecto `createBotHarness`). */
  createHarness?: (opts: {
    recordPath?: string;
    password?: string;
  }) => BotHarness;
  /** Para tests de `setup`: sustituye a `db-apply` (por defecto el de `scripts/db-apply.ts`). */
  applySql?: () => Promise<void>;
  /** Para tests de `setup`: sustituye al reinicio real del contenedor `demonis-game`. */
  restartGame?: (harness: BotHarness) => Promise<void>;
}

export class UsageError extends Error {}

export interface Parsed {
  positional: string[];
  flags: Map<string, string>;
}

export function parseFlags(
  argv: readonly string[],
  known: readonly string[],
): Parsed {
  const positional: string[] = [];
  const flags = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const name = arg.slice(2);
    if (!known.includes(name))
      throw new UsageError(`opción desconocida: ${arg}`);
    const value = argv[++i];
    if (value === undefined || value.startsWith("--")) {
      throw new UsageError(`${arg} necesita un valor`);
    }
    flags.set(name, value);
  }
  return { positional, flags };
}

export function parseHostPort(
  text: string,
  what: string,
): { host: string; port: number } {
  const at = text.lastIndexOf(":");
  const host = text.slice(0, at);
  const port = Number(text.slice(at + 1));
  if (at <= 0 || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new UsageError(`${what}: se esperaba <host:port>`);
  }
  return { host, port };
}

/** Contraseña: `--password`, `DC_TEST_PASSWORD`, o `dctest` para `dctest1`..`dctest8`. */
export function resolvePassword(
  account: string,
  flag: string | undefined,
  env: CliIo["env"],
): string {
  if (flag !== undefined) return flag;
  const fromEnv = env.DC_TEST_PASSWORD;
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;
  if (/^dctest[1-8]$/.test(account)) return "dctest";
  throw new UsageError(
    "falta la contraseña: use --password o DC_TEST_PASSWORD",
  );
}

/** Destino del login: `--login`, si no `DC_LOGIN`, si no `127.0.0.1:1135`. */
export function resolveLogin(
  flag: string | undefined,
  env: CliIo["env"],
  fallback: { host: string; port: number },
): { host: string; port: number } {
  const text = flag ?? env.DC_LOGIN;
  return text === undefined || text === ""
    ? { ...fallback }
    : parseHostPort(text, "--login");
}
