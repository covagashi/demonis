/**
 * Planificador de acuses (sprint 14, T3): envía los `GKK` de `pending.acks` y vigila los 5 s de
 * `transmitting`, con el `Clock` de la sesión. No conoce `@dc/world`, el renderer ni si la
 * sesión es la activa: así los héroes en segundo plano (que no se dibujan) cierran sus
 * movimientos y no se quedan bloqueados con `GA;0`.
 *
 * Sprint 17 (`docs/fight.md` sección 7): en pelea también envía el `Gt` diferido (tras los acuses
 * propios y el `GA;102 -0` del lanzamiento, o a los 1500 ms), cierra el lanzamiento abierto y
 * envía `GC1` tras `GE` o `GV` cuando no quedan acuses. Los envíos inmediatos se hacen dentro de
 * `sync`, una vez por cambio de estado (`sync` no se vuelve a llamar por sí mismo: el que aplica el
 * evento local es quien notifica el cambio y, en `createSession`, `notify()` vuelve a llamar a `sync`).
 *
 * `createSession` lo engancha en `notify()`: tras cada cambio de estado llama a `sync(state)`,
 * que programa un temporizador por acuse nuevo y cancela los de los acuses que desaparecen.
 */

import { out } from "@dc/protocol";

import type { Clock, TimerHandle } from "../clock";
import { selectIsMyTurn } from "../selectors/fight";
import { FIGHT_CAST_CLOSE_MS } from "../state/fight";
import { type HdvReadClass, hdvRequestLine } from "../state/hdv";
import { AUTOPILOT_IDLE_MS } from "../state/navigation";
import type { SessionState } from "../state/types";
import { ZAAP_SILENCE_TIMEOUT_MS } from "../state/zaap";
import type { LocalEvent } from "./local";
import { MOVE_TRANSMIT_TIMEOUT_MS } from "./reducer";

export interface MoveScheduler {
  /** Reconcilia los temporizadores con `state.pending`. Idempotente. */
  sync(state: SessionState): void;
  /** Cancela todo; no vuelve a programar nada. */
  dispose(): void;
}

export interface MoveSchedulerOptions {
  clock: Clock;
  /** Envía una línea por el transporte de la sesión. */
  send(line: string): void;
  /** Aplica un evento local al estado de la sesión (y avisa a los suscriptores). */
  apply(ev: LocalEvent): void;
}

const ackKey = (a: { gaId: number; dueAt: number; kind: string }): string =>
  `${a.kind}:${a.gaId}:${a.dueAt}`;

export function createMoveScheduler(opts: MoveSchedulerOptions): MoveScheduler {
  const { clock } = opts;
  const acks = new Map<string, TimerHandle>();
  let transmit: { at: number; handle: TimerHandle } | null = null;
  let cast: { openedAt: number; handle: TimerHandle } | null = null;
  let zaapWait: { at: number; handle: TimerHandle } | null = null;
  let autopilotWait: { since: number; handle: TimerHandle } | null = null;
  const hdvRetries = new Map<string, TimerHandle>();
  let disposed = false;

  function clearCast(): void {
    if (cast !== null) clock.clearTimeout(cast.handle);
    cast = null;
  }

  function clearTransmit(): void {
    if (transmit !== null) clock.clearTimeout(transmit.handle);
    transmit = null;
  }

  function clearZaapWait(): void {
    if (zaapWait !== null) clock.clearTimeout(zaapWait.handle);
    zaapWait = null;
  }

  /** Regla de silencio del zaap (sprint 24): 5 s sin `GDM` ni `WUE` tras `WU`/`Wu`. */
  function syncZaap(state: SessionState): void {
    const at = state.world.zaap?.pendingAt ?? null;
    if (at === null) {
      clearZaapWait();
    } else if (zaapWait?.at !== at) {
      clearZaapWait();
      zaapWait = {
        at,
        handle: clock.setTimeout(
          () => {
            zaapWait = null;
            if (!disposed) opts.apply({ type: "zaap.timeout", at });
          },
          at + ZAAP_SILENCE_TIMEOUT_MS - clock.now(),
        ),
      };
    }
  }

  function clearAutopilotWait(): void {
    if (autopilotWait !== null) clock.clearTimeout(autopilotWait.handle);
    autopilotWait = null;
  }

  /** Sprint 29: el Autopilot activo se da por parado tras 15 s sin `GA` propio (`since`). */
  function syncAutopilot(state: SessionState): void {
    const { active, since } = state.demonis.autopilot;
    if (!active) {
      clearAutopilotWait();
    } else if (autopilotWait?.since !== since) {
      clearAutopilotWait();
      autopilotWait = {
        since,
        handle: clock.setTimeout(
          () => {
            autopilotWait = null;
            if (!disposed) opts.apply({ type: "autopilot.idle", since });
          },
          since + AUTOPILOT_IDLE_MS - clock.now(),
        ),
      };
    }
  }

  function clearHdv(): void {
    for (const handle of hdvRetries.values()) clock.clearTimeout(handle);
    hdvRetries.clear();
  }

  /**
   * Sprint 25: reintento (una vez) tras un `busy` de `YHV`/`YHM`/`YIS` y peticiones diferidas por
   * la ventana de 200 ms de `YIS`. Un temporizador por `dueAt` pendiente; al vencer, el reducer
   * reserva el `reqId` y deja `resend`, y aquí se envía la línea y se avisa con `hdv.sent`.
   */
  function syncHdv(state: SessionState): void {
    const hdv = state.demonis.hdv;
    const wanted = new Set<string>();
    for (const cls of ["history", "sales", "market", "itemSet"] as const) {
      const slot = hdv[cls];
      if (slot.resend && slot.reqId !== null) {
        const line = hdvRequestLine(cls, slot);
        if (line !== null) opts.send(line);
        opts.apply({ type: "hdv.sent", cls, reqId: slot.reqId });
      }
      const dueAt = slot.dueAt;
      if (dueAt === null) continue;
      const key = `${cls}:${dueAt}`;
      wanted.add(key);
      if (hdvRetries.has(key)) continue;
      hdvRetries.set(
        key,
        clock.setTimeout(() => {
          hdvRetries.delete(key);
          if (!disposed) {
            opts.apply({
              type: "hdv.retryDue",
              cls: cls as HdvReadClass,
              dueAt,
            });
          }
        }, dueAt - clock.now()),
      );
    }
    for (const [key, handle] of hdvRetries) {
      if (wanted.has(key)) continue;
      clock.clearTimeout(handle);
      hdvRetries.delete(key);
    }
  }

  function clearAll(): void {
    clearHdv();
    clearZaapWait();
    clearAutopilotWait();
    for (const handle of acks.values()) clock.clearTimeout(handle);
    acks.clear();
    clearTransmit();
    clearCast();
  }

  /** Cierre del lanzamiento, `Gt` en cola y `GC1` (sprint 17). */
  function syncFight(state: SessionState): void {
    const pf = state.pending.fight;
    // Cierre a 1500 ms del lanzamiento propio sin `GA;102 -0`.
    if (pf.castOpenSince === null) {
      clearCast();
    } else if (cast?.openedAt !== pf.castOpenSince) {
      clearCast();
      const openedAt = pf.castOpenSince;
      cast = {
        openedAt,
        handle: clock.setTimeout(
          () => {
            cast = null;
            if (!disposed) opts.apply({ type: "fight.castTimeout", openedAt });
          },
          openedAt + FIGHT_CAST_CLOSE_MS - clock.now(),
        ),
      };
    }
    const idle = state.pending.acks.length === 0;
    // F3: `Gt` solo sin acuses ni lanzamiento abierto y en mi turno.
    if (
      pf.passQueued &&
      idle &&
      state.pending.move.status === "idle" &&
      pf.castOpenSince === null &&
      selectIsMyTurn(state)
    ) {
      opts.send(out.fight.pass());
      opts.apply({ type: "fight.passSent" });
      return;
    }
    // Decisión 7: no hay `GV` después de `GE`, el `GC1` lo envía el cliente.
    if (pf.gameCreateDue && idle) {
      opts.send(out.game.gameCreate());
      opts.apply({ type: "fight.gameCreateSent" });
    }
  }

  return {
    sync(state) {
      if (disposed) return;
      // Fuera del mundo no hay enlace de juego que acusar.
      if (state.phase !== "world") {
        clearAll();
        return;
      }
      const { acks: pending, move } = state.pending;
      const wanted = new Set<string>();
      for (const ack of pending) {
        const key = ackKey(ack);
        wanted.add(key);
        if (acks.has(key)) continue;
        const handle = clock.setTimeout(() => {
          acks.delete(key);
          if (disposed) return;
          opts.send(out.move.ack(ack.gaId));
          opts.apply({ type: "ack.sent", gaId: ack.gaId });
        }, ack.dueAt - clock.now());
        acks.set(key, handle);
      }
      for (const [key, handle] of acks) {
        if (wanted.has(key)) continue;
        clock.clearTimeout(handle);
        acks.delete(key);
      }
      if (move.status === "transmitting" && move.transmittedAt !== null) {
        if (transmit?.at !== move.transmittedAt) {
          clearTransmit();
          const at = move.transmittedAt;
          transmit = {
            at,
            handle: clock.setTimeout(
              () => {
                transmit = null;
                if (!disposed) opts.apply({ type: "move.timeout" });
              },
              at + MOVE_TRANSMIT_TIMEOUT_MS - clock.now(),
            ),
          };
        }
      } else {
        clearTransmit();
      }
      syncFight(state);
      syncZaap(state);
      syncHdv(state);
      syncAutopilot(state);
    },
    dispose() {
      disposed = true;
      clearAll();
    },
  };
}
