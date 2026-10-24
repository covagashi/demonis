/**
 * Conductor de la serie de intentos del taller de forjamagia moderno (sprint 26 T4).
 *
 * `nextFmStep` es pura: dado el estado y la hora dice qué toca hacer ahora. `attachFmSeriesDriver`
 * la ejecuta con el reloj inyectado (C4, nunca `Date.now()`): tras cada `confirmed` con la serie
 * activa lanza el siguiente intento (`fmAttempt`), reenvía una vez el mismo `C` a los 5 s (el
 * servidor contesta con la respuesta guardada, `ModernFmRuntime.java:57`), da el resultado por
 * incierto a los 15 s y reenvía una vez el `YFM|S` sin respuesta a 1 s. El agotamiento de la runa
 * y el cambio de selección los detiene el reducer (`state/fm.ts`).
 *
 * Héroes: cada sesión tiene su taller y su conductor. Cuando la sesión deja de ser la activa
 * (`HeroesManager.snapshot().activeId`, `docs/heroes.md`), el host llama a `setActive(false)` y la
 * serie se detiene con `session`; los paquetes de otras sesiones nunca llegan a este estado.
 */

import type { Clock, TimerHandle } from "../clock";
import type { Session } from "../session/createSession";
import {
  FM_READ_RESEND_MS,
  FM_RESEND_MS,
  FM_TIMEOUT_MS,
  type FmState,
  fmRuneTotal,
} from "../state/fm";
import type { SessionState } from "../state/types";

export type FmStep =
  | { kind: "attempt" }
  | { kind: "resend" }
  | { kind: "timeout" }
  | { kind: "readResend" };

/** Qué hacer ahora con el taller `fm` a la hora `now`; `null` si nada. */
export function nextFmStep(fm: FmState | null, now: number): FmStep | null {
  if (fm === null) return null;
  const pending = fm.pending;
  if (pending !== null) {
    const age = now - pending.sentAt;
    if (age >= FM_TIMEOUT_MS) return { kind: "timeout" };
    if (age >= FM_RESEND_MS && !pending.resent) return { kind: "resend" };
    return null;
  }
  const read = fm.readPending;
  if (read !== null && !read.resent && now - read.sentAt >= FM_READ_RESEND_MS) {
    return { kind: "readResend" };
  }
  if (
    fm.series.active &&
    fm.phase === "ready" &&
    fm.selected.objectGuid !== null &&
    fm.selected.runeTemplate !== null &&
    fmRuneTotal(fm.runes, fm.selected.runeTemplate) > 0
  ) {
    return { kind: "attempt" };
  }
  return null;
}

/** Momento (ms del reloj) en que `nextFmStep` cambiará por el solo paso del tiempo. */
function nextDeadline(fm: FmState): number | null {
  const pending = fm.pending;
  if (pending !== null) {
    return pending.sentAt + (pending.resent ? FM_TIMEOUT_MS : FM_RESEND_MS);
  }
  const read = fm.readPending;
  if (read !== null && !read.resent) return read.sentAt + FM_READ_RESEND_MS;
  return null;
}

export interface FmSeriesDriver {
  /** Deja de escuchar la sesión y cancela el temporizador. No toca el estado. */
  detach(): void;
  /**
   * El host avisa de que la sesión es (o deja de ser) la activa de Héroes. Con `false` y una serie
   * en marcha, la detiene con `session`.
   */
  setActive(active: boolean): void;
}

export interface FmSeriesDriverOptions {
  /** La sesión empieza siendo la activa (por defecto sí). */
  active?: boolean;
}

export function attachFmSeriesDriver(
  session: Session,
  clock: Clock,
  options: FmSeriesDriverOptions = {},
): FmSeriesDriver {
  let active = options.active ?? true;
  let timer: TimerHandle | null = null;
  let detached = false;

  function clear(): void {
    if (timer !== null) clock.clearTimeout(timer);
    timer = null;
  }

  function schedule(state: SessionState): void {
    clear();
    const fm = state.demonis.fm;
    const deadline = fm === null ? null : nextDeadline(fm);
    if (deadline === null) return;
    timer = clock.setTimeout(() => {
      timer = null;
      step();
    }, deadline - clock.now());
  }

  function step(): void {
    if (detached) return;
    const state = session.getState();
    const fm = state.demonis.fm;
    if (fm?.series.active && !active) {
      session.do({ type: "fmSeriesStop", reason: "session" });
      return;
    }
    const next = nextFmStep(fm, clock.now());
    if (next === null) {
      schedule(state);
      return;
    }
    switch (next.kind) {
      case "attempt": {
        const result = session.do({ type: "fmAttempt" });
        if (!result.ok) {
          // Sin existencias o sin selección la serie no puede seguir: nunca se queda en bucle.
          session.do({
            type: "fmSeriesStop",
            reason:
              result.reason === "exhausted"
                ? "exhausted"
                : result.reason === "uncertain"
                  ? "uncertain"
                  : "selection",
          });
        }
        break;
      }
      case "resend":
        session.do({ type: "fmResend" });
        break;
      case "timeout":
        session.do({ type: "fmTimeout" });
        break;
      case "readResend":
        session.do({ type: "fmReadResend" });
        break;
    }
    // `do` ya avisa a los suscriptores si cambió el estado; esto cubre el caso sin cambio.
    schedule(session.getState());
  }

  const off = session.subscribe(() => step());
  step();

  return {
    detach() {
      detached = true;
      off();
      clear();
    },
    setActive(value) {
      active = value;
      step();
    },
  };
}
