/**
 * Argumentos de línea de órdenes del `main` (ampliación de C2, sprint 03):
 * `--login-endpoint=<host:port>` (repetible; por defecto `127.0.0.1:1135`),
 * `--game-endpoint=<host:port>` (repetible; por defecto ninguno), `--replay=<ruta.jsonl>`,
 * `--replay-speed=<n>` (por defecto 1), `--replay-interactive` (sprint 15: la réplica no abre sola la
 * sesión y espera a los envíos del cliente, para recorrer las pantallas previas), `--assets=<dir>` (carpeta que sirve `dca://assets/`; sprint 12)
 * `--update-base-url=<url>` (sprint 31: base de distribución; https, o http hacia 127.0.0.1 o localhost)
 * y `--dc-user-data=<dir>` (tests). Los valores también se aceptan separados (`--replay <ruta>`).
 * Los argumentos desconocidos (los de Electron y Chromium) se ignoran.
 */

import { resolve } from "node:path";

import { normalizeBaseUrl } from "./assets/baseUrl";

export interface HostPort {
  host: string;
  port: number;
}

export interface ParsedArgs {
  loginEndpoints: HostPort[];
  gameEndpoints: HostPort[];
  replay: string | null;
  replaySpeed: number;
  /** Réplica guiada por la interfaz: sin sesión automática y con la puerta del transporte. */
  replayInteractive: boolean;
  assets: string | null;
  userData: string | null;
  /** Base de distribución normalizada (sin barra final), o `null` si no se pasó. */
  updateBaseUrl: string | null;
}

export const DEFAULT_LOGIN_ENDPOINT: HostPort = Object.freeze({
  host: "127.0.0.1",
  port: 1135,
});

/**
 * Ruta de un argumento tal como la escribió quien lanzó la orden: `pnpm dev -- --replay
 * fixtures/x.jsonl` ejecuta Electron en `apps/desktop`, pero `INIT_CWD` (que fijan pnpm y npm)
 * conserva el directorio desde el que se escribió.
 */
export function resolveUserPath(
  path: string,
  env: { INIT_CWD?: string | undefined } = process.env,
  cwd: string = process.cwd(),
): string {
  return resolve(
    env.INIT_CWD !== undefined && env.INIT_CWD !== "" ? env.INIT_CWD : cwd,
    path,
  );
}

/** Error de formato de un argumento; el `main` lo imprime en stderr y sale con código 2. */
export class ArgsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArgsError";
  }
}

/** Código de salida por un argumento mal formado. */
export const ARGS_EXIT_CODE = 2;

// Espacios y caracteres de control prohibidos en el host.
// biome-ignore lint/suspicious/noControlCharactersInRegex: se buscan justo los de control
const HOST_FORBIDDEN_RE = /[\s\u0000-\u001f\u007f-\u009f]/;

function parseHostPort(flag: string, value: string): HostPort {
  const at = value.lastIndexOf(":");
  if (at <= 0 || at === value.length - 1) {
    throw new ArgsError(`${flag}: se esperaba <host:port>, llegó "${value}"`);
  }
  const host = value.slice(0, at);
  const portText = value.slice(at + 1);
  if (
    host.length > 255 ||
    HOST_FORBIDDEN_RE.test(host) ||
    host.includes(":") ||
    !/^\d{1,5}$/.test(portText)
  ) {
    throw new ArgsError(`${flag}: destino inválido "${value}"`);
  }
  const port = Number(portText);
  if (port < 1 || port > 65535) {
    throw new ArgsError(`${flag}: puerto fuera de rango en "${value}"`);
  }
  return { host, port };
}

function nonEmpty(flag: string, value: string): string {
  if (value === "") throw new ArgsError(`${flag}: falta el valor`);
  return value;
}

/** Banderas con valor: `--flag x` equivale a `--flag=x` si `x` no es otra bandera. */
const VALUE_FLAGS: ReadonlySet<string> = new Set([
  "--login-endpoint",
  "--game-endpoint",
  "--replay",
  "--replay-speed",
  "--assets",
  "--dc-user-data",
  "--update-base-url",
]);

function joinSeparatedValues(argv: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    const next = argv[i + 1];
    if (VALUE_FLAGS.has(arg) && next !== undefined && !next.startsWith("--")) {
      out.push(`${arg}=${next}`);
      i++;
    } else {
      out.push(arg);
    }
  }
  return out;
}

export function parseArgs(rawArgv: readonly string[]): ParsedArgs {
  const argv = joinSeparatedValues(rawArgv);
  const loginEndpoints: HostPort[] = [];
  const gameEndpoints: HostPort[] = [];
  let replay: string | null = null;
  let replaySpeed = 1;
  let replayInteractive = false;
  let assets: string | null = null;
  let userData: string | null = null;
  let updateBaseUrl: string | null = null;

  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    const value = eq === -1 ? "" : arg.slice(eq + 1);
    switch (flag) {
      case "--login-endpoint":
        loginEndpoints.push(parseHostPort(flag, value));
        break;
      case "--game-endpoint":
        gameEndpoints.push(parseHostPort(flag, value));
        break;
      case "--replay":
        replay = nonEmpty(flag, value);
        break;
      case "--replay-speed": {
        const speed = value === "" ? Number.NaN : Number(value);
        if (!Number.isFinite(speed) || speed < 0) {
          throw new ArgsError(
            `${flag}: se esperaba un número >= 0, llegó "${value}"`,
          );
        }
        replaySpeed = speed;
        break;
      }
      case "--replay-interactive":
        replayInteractive = true;
        break;
      case "--assets":
        assets = nonEmpty(flag, value);
        break;
      case "--dc-user-data":
        userData = nonEmpty(flag, value);
        break;
      case "--update-base-url": {
        const normalized = normalizeBaseUrl(nonEmpty(flag, value));
        if (normalized === null) {
          throw new ArgsError(
            `${flag}: se esperaba una URL https (o http hacia 127.0.0.1 o localhost), llegó "${value}"`,
          );
        }
        updateBaseUrl = normalized;
        break;
      }
      default:
        break;
    }
  }

  return {
    loginEndpoints:
      loginEndpoints.length > 0
        ? loginEndpoints
        : [{ ...DEFAULT_LOGIN_ENDPOINT }],
    gameEndpoints,
    replay,
    replaySpeed,
    replayInteractive,
    assets,
    userData,
    updateBaseUrl,
  };
}
