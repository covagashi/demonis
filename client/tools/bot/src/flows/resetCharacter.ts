/**
 * `resetCharacter`: deja a un personaje como lo espera un test (sin pelea, vivo, con energía y
 * vida completas y en casa) con comandos admin (`BA<comando>`, cuenta MJ).
 * Textos del servidor en `02-game/src/command/administration/CommandAdmin.java`:
 * KICKFIGHT 256-271, RES 2641-2659, ENERGIE 2621-2640, LIFE 2432-2461, TP 440-513.
 *
 * Posición de casa: mapa 10298, celda 314 (`options.start.map`/`options.start.cell`,
 * 02-game/config.properties:74-75; los personajes nuevos nacen ahí, Player.java:735-741).
 */

import type { BotHarness } from "../harness";
import { type BotSession, createBotSession } from "../session";
import { AdminTimeoutError, admin } from "./admin";
import { enterWorld } from "./enterWorld";

export const HOME = { mapId: 10298, cellId: 314 } as const;

export interface ResetStep {
  command: string;
  /** Textos `BAT` recibidos, o `null` si el comando no contesta (`ENERGIE` sin nombre). */
  replies: string[] | null;
}

export interface ResetResult {
  name: string;
  steps: ResetStep[];
}

export interface ResetOptions {
  /** Sesión MJ en el mundo; si no, `target` (si es MJ) o una temporal `h8` con `dctest1`. */
  admin?: BotSession;
  home?: { mapId: number; cellId: number };
  /** Necesario si hace falta la sesión temporal y `target` es una cadena. */
  harness?: BotHarness;
}

/** El reset falló; `steps` lleva lo que se hizo hasta ahí. */
export class ResetError extends Error {
  readonly steps: readonly ResetStep[];
  constructor(message: string, steps: readonly ResetStep[]) {
    super(`${message}; pasos: ${JSON.stringify(steps)}`);
    this.name = "ResetError";
    this.steps = steps;
  }
}

const HOME_TIMEOUT_MS = 10_000;

export async function resetCharacter(
  target: BotSession | string,
  opts: ResetOptions = {},
): Promise<ResetResult> {
  const session = typeof target === "string" ? null : target;
  const name =
    session === null ? (target as string) : session.state.character?.name;
  if (name === undefined || name === "") {
    throw new Error("resetCharacter: el personaje no está en el mundo");
  }
  const home = opts.home ?? HOME;
  const wasElsewhere = session !== null && session.state.map?.id !== home.mapId;

  // Sesión MJ: la pedida, el propio objetivo si es MJ o una temporal con dctest1.
  let gm: BotSession | undefined = opts.admin;
  let temporary: BotSession | null = null;
  if (gm === undefined && session?.state.account?.isGm) gm = session;
  if (gm === undefined) {
    const harness = opts.harness ?? session?.harness;
    if (harness === undefined) {
      throw new Error("resetCharacter: hace falta opts.harness o opts.admin");
    }
    temporary = createBotSession(harness, "h8");
    gm = temporary;
    try {
      await enterWorld(temporary, { account: "dctest1", character: "Dcuno" });
    } catch (err) {
      temporary.dispose();
      throw err;
    }
  }

  const steps: ResetStep[] = [];
  try {
    const run = async (
      command: string,
      expect: RegExp,
      optional = false,
    ): Promise<void> => {
      try {
        const replies = await admin(gm as BotSession, command, {
          expect,
          timeoutMs: optional ? 1500 : 3000,
        });
        steps.push({ command, replies });
      } catch (err) {
        // ENERGIE sin respuesta se acepta (excepción silenciosa del servidor).
        if (
          optional &&
          err instanceof AdminTimeoutError &&
          err.texts.length === 0
        ) {
          steps.push({ command, replies: null });
          return;
        }
        steps.push({
          command,
          replies: err instanceof AdminTimeoutError ? [...err.texts] : null,
        });
        throw new ResetError(
          `resetCharacter(${name}): ${command} falló (${err instanceof Error ? err.message : String(err)})`,
          steps,
        );
      }
    };
    // Textos del Java (francés) y del game Kotlin, que los trae traducidos al español
    // (`server/game/src/command/CommandAdmin.kt`; ver docs/server-issues.md).
    // El personaje puede no estar en pelea: "no encontrado o no en combate" también vale.
    await run(
      `KICKFIGHT ${name}`,
      /a ete expulse|pas ete trouve|ha sido expulsado|no ha sido encontrado/,
    );
    // Desconectado, `RES` no resucita y lo dice (CommandAdmin.java:2658-2662); LIFE, ENERGIE y TP sí
    // funcionan sin conexión, así que el reset de un personaje desconectado sigue adelante.
    await run(
      `RES ${name}`,
      /ramene e la vie|devuelto a la vida|n'est pas connecte|no está conectado/,
    );
    await run(
      `ENERGIE 10000 ${name}`,
      /fixe l'energie|fijado la energía/,
      true,
    );
    await run(
      `LIFE 100 ${name}`,
      /fixe le pourcentage de vitalite|fijado el porcentaje de vitalidad/,
    );
    await run(
      `TP ${home.mapId} ${home.cellId} ${name}`,
      /a ete teleporte|ha sido teletransportado/,
    );

    // `TP` contesta "a ete teleporte" aunque no ocurra: se verifica con el estado de la sesión.
    // Al mismo mapa no llega `GDM` (client/Player.java:4177-4207), así que basta la respuesta.
    if (session !== null && wasElsewhere) {
      try {
        await session.waitForState(
          (s) =>
            s.phase === "world" && s.map?.id === home.mapId && s.map.loaded,
          { timeoutMs: HOME_TIMEOUT_MS },
        );
      } catch (err) {
        throw new ResetError(
          `resetCharacter(${name}): no llegó al mapa ${home.mapId} (${err instanceof Error ? err.message.split("\n")[0] : String(err)})`,
          steps,
        );
      }
    }
    return { name, steps };
  } finally {
    if (temporary !== null) {
      temporary.do({ type: "disconnect" });
      temporary.dispose();
    }
  }
}
