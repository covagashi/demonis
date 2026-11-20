/**
 * `enterWorld`: lleva una `BotSession` desde `idle` (o `closed`) hasta `world` con la sesión de
 * `game-core`: login, elección de servidor y de personaje y espera del mapa cargado. Orden real
 * del servidor en docs del sprint 04 («Orden real del servidor»).
 */

import type { SessionState } from "@dc/game-core";

import type { BotSession } from "../session";

export interface EnterWorldOptions {
  account: string;
  /** Por defecto `DC_TEST_PASSWORD`, o `dctest` para las cuentas `dctest1`..`dctest9`. */
  password?: string;
  /** Por defecto, el único servidor en línea (`state = 1`). */
  serverId?: number;
  /** Nombre (sin distinguir mayúsculas) o id; por defecto, el único personaje de la cuenta. */
  character?: string | number;
  /** Plazo total en ms (30 000 por defecto). */
  timeoutMs?: number;
  /**
   * Si el login contesta `AlEd`, o el game cierra la conexión sin código nada más abrirla (la
   * cuenta del test anterior aún no se ha soltado), espera 2 s y reintenta una vez (por defecto sí).
   */
  retryOnAlreadyConnected?: boolean;
}

export interface EnterWorldResult {
  characterId: number;
  name: string;
  mapId: number;
}

/** Espera antes de reintentar tras `AlEd` (el login expulsa al personaje conectado). */
export const ALREADY_CONNECTED_RETRY_MS = 2000;

/** Contraseña de una cuenta de test: `DC_TEST_PASSWORD`, o `dctest` para `dctestN`. */
export function defaultPassword(
  account: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): string {
  const fromEnv = env.DC_TEST_PASSWORD;
  if (fromEnv !== undefined && fromEnv !== "") return fromEnv;
  if (/^dctest[1-9]$/.test(account)) return "dctest";
  throw new Error(`falta la contraseña de ${account} (DC_TEST_PASSWORD)`);
}

function sleep(bs: BotSession, ms: number): Promise<void> {
  return new Promise((resolve) => {
    bs.clock.setTimeout(resolve, ms);
  });
}

/** Estados que piden una acción del flujo (o lo terminan). */
function actionable(state: SessionState): boolean {
  const account = state.account;
  switch (state.phase) {
    case "serverPick":
      return (
        account !== null &&
        account.selectedServerId === null &&
        account.servers.length > 0
      );
    case "charPick":
    case "world":
    case "closed":
      return true;
    default:
      return false;
  }
}

function pickCharacter(
  state: SessionState,
  wanted: string | number | undefined,
): number {
  const list = state.account?.characters ?? [];
  let found: (typeof list)[number] | undefined;
  if (typeof wanted === "number") {
    found = list.find((c) => c.id === wanted);
  } else if (typeof wanted === "string") {
    const lower = wanted.toLowerCase();
    found = list.find((c) => c.name.toLowerCase() === lower);
  } else if (list.length === 1) {
    found = list[0];
  }
  if (found === undefined) {
    throw new Error("characterNotFound: ejecuta pnpm bot setup");
  }
  return found.id;
}

export async function enterWorld(
  bs: BotSession,
  opts: EnterWorldOptions,
): Promise<EnterWorldResult> {
  const start = bs.clock.now();
  const totalMs = opts.timeoutMs ?? 30_000;
  const remaining = (): number =>
    Math.max(1, totalMs - (bs.clock.now() - start));
  const retry = opts.retryOnAlreadyConnected ?? true;
  const password = opts.password ?? defaultPassword(opts.account);
  let retried = false;

  const startLogin = (): void => {
    const result = bs.do({
      type: "login",
      account: opts.account,
      password,
      ...(opts.serverId === undefined ? {} : { serverId: opts.serverId }),
      ...(typeof opts.character === "number"
        ? { characterId: opts.character }
        : {}),
    });
    if (!result.ok) {
      throw new Error(`enterWorld: login rechazado (${result.reason})`);
    }
  };

  startLogin();
  for (;;) {
    const state = await bs.waitForState(actionable, {
      timeoutMs: remaining(),
    });
    switch (state.phase) {
      case "serverPick": {
        const serverError = state.account?.serverError;
        if (serverError) {
          throw new Error(
            `enterWorld: el login rechazó el servidor (AXE${serverError.code})`,
          );
        }
        const online = (state.account?.servers ?? []).filter(
          (s) => s.state === 1,
        );
        const only = online[0];
        if (online.length !== 1 || only === undefined) {
          throw new Error("ambiguousServer");
        }
        const result = bs.do({ type: "selectServer", serverId: only.id });
        if (!result.ok) {
          throw new Error(
            `enterWorld: selectServer rechazado (${result.reason})`,
          );
        }
        break;
      }
      case "charPick": {
        if (state.account?.lastSelectError) {
          throw new Error("enterWorld: el game rechazó al personaje (ASE)");
        }
        const characterId = pickCharacter(state, opts.character);
        const result = bs.do({ type: "selectCharacter", characterId });
        if (!result.ok) {
          throw new Error(
            `enterWorld: selectCharacter rechazado (${result.reason})`,
          );
        }
        break;
      }
      case "world": {
        // `world` llega con el mapa cargado (`GDK`); el personaje, con `ASK`.
        const character = state.character;
        const map = state.map;
        if (character === null || map === null) {
          throw new Error("enterWorld: en el mundo sin personaje o sin mapa");
        }
        return {
          characterId: character.id,
          name: character.name,
          mapId: map.id,
        };
      }
      case "closed": {
        const code = state.account?.lastError?.code;
        // Sprint 62: en una tanda seguida el game cierra a veces la conexión sin código nada más
        // abrirla, porque la cuenta del fichero anterior aún no se ha soltado; mismo reintento.
        const remoteClose =
          code === undefined &&
          state.link.role === "game" &&
          state.link.detail === "remote";
        if ((code === "d" || remoteClose) && retry && !retried) {
          retried = true;
          await sleep(bs, ALREADY_CONNECTED_RETRY_MS);
          startLogin();
          break;
        }
        // El detalle de `closed` es "error"; el código del sistema (ECONNREFUSED...) está en el
        // último estado `error` del log.
        const failure = [...bs.log.entries]
          .reverse()
          .find(
            (e) =>
              e.kind === "status" &&
              e.sessionId === bs.id &&
              e.status === "error",
          );
        const system =
          failure?.kind === "status" && failure.detail !== undefined
            ? `, ${failure.detail}`
            : "";
        throw new Error(
          `enterWorld: sesión cerrada (lastError=${JSON.stringify(
            state.account?.lastError ?? null,
          )}, enlace=${state.link.role ?? "-"}:${state.link.detail ?? "-"}${system})`,
        );
      }
      default:
        break;
    }
  }
}
