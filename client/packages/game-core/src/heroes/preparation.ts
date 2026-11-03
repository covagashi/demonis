/**
 * Respaldo por comandos `.groupe` → `.tp` → `.maitre` (sprint 20, T10;
 * `Demonis/03-retro/heroes/team-preparation.cjs`, `command/CommandPlayer.java`). Firma congelada
 * por T1 (`docs/heroes.md` §11). Un comando enviado no es una confirmación: el resultado se lee
 * en el chat (`cs` y `BN`, `game/GameClient.java:2285-2288`).
 *
 * Los envía la sesión activa (el maestro) como chat nativo `BM*|<comando>|` con 1 s entre ellos.
 * Solo corre con el modo Héroes activo, la activa conectada y con personaje y ninguna sesión en
 * combate; se vuelve a comprobar antes de cada comando, y también que la activa siga siendo la
 * misma conexión (I10).
 */

import type { TimerHandle } from "../clock";
import type { Session } from "../session/createSession";
import type { SessionId } from "../transport";
import {
  type HeroesSnapshot,
  type PreparationResult,
  type PreparationSnapshot,
  TEAM_COMMANDS,
  type TeamCommand,
  type TeamPreparation,
  type TeamPreparationOptions,
} from "./types";

/** Pausa entre comandos (`team-preparation.cjs`). */
const GAP_MS = 1000;

const TEXTS = Object.freeze({
  running: "Ya hay una preparación por comandos en marcha",
  closed: "Preparación cerrada",
  disabled: "El modo Héroes no está activo",
  noActive: "La sesión activa no está conectada con un personaje",
  fight: "Hay una sesión en combate; no se envían más comandos",
  changed: "La sesión activa cambió; no se envían más comandos",
  refused: "El juego rechazó el comando: ",
});

export function createTeamPreparation(
  options: TeamPreparationOptions,
): TeamPreparation {
  const { manager, sessions, clock } = options;
  const listeners = new Set<(snapshot: PreparationSnapshot) => void>();
  let snap: PreparationSnapshot = { running: false, sent: [], error: null };
  let closed = false;
  let timer: TimerHandle | null = null;
  let abort: (() => void) | null = null;

  function set(next: PreparationSnapshot): void {
    snap = next;
    for (const cb of [...listeners]) cb(snap);
  }

  interface Active {
    readonly id: SessionId;
    readonly epoch: number;
    readonly characterId: string;
    readonly session: Session;
  }

  /** `null` si todo está en orden; si no, el motivo. */
  function check(
    state: HeroesSnapshot,
    expected: Active | null,
  ): { active: Active } | { error: string } {
    if (!state.enabled) return { error: TEXTS.disabled };
    const row = state.sessions.find((r) => r.id === state.activeId);
    const session = row === undefined ? undefined : sessions.get(row.id);
    if (
      row === undefined ||
      session === undefined ||
      row.status !== "connected" ||
      row.character === null
    ) {
      return { error: TEXTS.noActive };
    }
    for (const other of state.sessions) {
      const s = sessions.get(other.id);
      if (other.fight || (s !== undefined && s.getState().fight !== null)) {
        return { error: TEXTS.fight };
      }
    }
    if (
      expected !== null &&
      (expected.id !== row.id ||
        expected.epoch !== row.epoch ||
        expected.characterId !== row.character.id ||
        expected.session !== session)
    ) {
      return { error: TEXTS.changed };
    }
    return {
      active: {
        id: row.id,
        epoch: row.epoch,
        characterId: row.character.id,
        session,
      },
    };
  }

  function run(includeDrop: boolean): Promise<PreparationResult> {
    if (closed) {
      return Promise.resolve({ ok: false, error: TEXTS.closed, sent: [] });
    }
    if (snap.running) {
      return Promise.resolve({ ok: false, error: TEXTS.running, sent: [] });
    }
    const commands: TeamCommand[] = [".groupe", ".tp", ".maitre"];
    if (includeDrop) commands.push(".ipdrop");
    const sent: TeamCommand[] = [];
    set({ running: true, sent: [], error: null });

    return new Promise<PreparationResult>((resolve) => {
      let expected: Active | null = null;

      const finish = (error: string | null): void => {
        timer = null;
        abort = null;
        set({ running: false, sent: [...sent], error });
        resolve(
          error === null
            ? { ok: true, sent: [...sent] }
            : { ok: false, error, sent: [...sent] },
        );
      };

      const step = (index: number): void => {
        timer = null;
        if (closed) {
          finish(TEXTS.closed);
          return;
        }
        const checked = check(manager.snapshot(), expected);
        if ("error" in checked) {
          finish(checked.error);
          return;
        }
        expected = checked.active;
        const command = commands[index];
        if (command === undefined || !TEAM_COMMANDS.includes(command)) {
          finish(null);
          return;
        }
        const result = checked.active.session.do({
          type: "teamCommand",
          command,
        });
        if (!result.ok) {
          finish(`${TEXTS.refused}${result.reason}`);
          return;
        }
        sent.push(command);
        set({ running: true, sent: [...sent], error: null });
        if (index + 1 >= commands.length) {
          finish(null);
          return;
        }
        timer = clock.setTimeout(() => step(index + 1), GAP_MS);
      };

      abort = () => {
        if (timer !== null) clock.clearTimeout(timer);
        finish(TEXTS.closed);
      };
      step(0);
    });
  }

  return {
    run,
    snapshot: () => snap,
    on(_event, cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    close() {
      if (closed) return;
      closed = true;
      abort?.();
      listeners.clear();
    },
  };
}
