/**
 * Planificador de acuses (sprint 14, T3): envía los `GKK` de `pending.acks` y vigila los 5 s de
 * `transmitting`, con el `Clock` de la sesión. No conoce `@dc/world`, el renderer ni si la
 * sesión es la activa: así los héroes en segundo plano (que no se dibujan) cierran sus
 * movimientos y no se quedan bloqueados con `GA;0`.
 *
 * `createSession` lo engancha en `notify()`: tras cada cambio de estado llama a `sync(state)`,
 * que programa un temporizador por acuse nuevo y cancela los de los acuses que desaparecen.
 */

import { out } from "@dc/protocol";

import type { Clock, TimerHandle } from "../clock";
import type { SessionState } from "../state/types";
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
  let disposed = false;

  function clearTransmit(): void {
    if (transmit !== null) clock.clearTimeout(transmit.handle);
    transmit = null;
  }

  function clearAll(): void {
    for (const handle of acks.values()) clock.clearTimeout(handle);
    acks.clear();
    clearTransmit();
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
    },
    dispose() {
      disposed = true;
      clearAll();
    },
  };
}
