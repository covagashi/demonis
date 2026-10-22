/**
 * `BotSession`: una `Session` de `@dc/game-core` sobre el transporte del arnés, con esperas
 * por fase y por estado. Las esperas usan `session.subscribe` y el reloj del arnés; nunca
 * sondeo con `sleep`.
 */

import {
  type Clock,
  createSession,
  EMPTY_LANG,
  type Intent,
  type IntentResult,
  type LangData,
  type Phase,
  type Session,
  type SessionId,
  type SessionState,
} from "@dc/game-core";
import type { ServerPacket } from "@dc/protocol";

import type { BotHarness } from "./harness";
import type { BotLog } from "./recordingTransport";
import {
  lastLines,
  type WaitOptions,
  waitForPacket as waitForLogPacket,
} from "./waitFor";

const DEFAULT_TIMEOUT_MS = 15_000;

export interface BotSession {
  readonly id: SessionId;
  readonly session: Session;
  readonly harness: BotHarness;
  readonly log: BotLog;
  readonly clock: Clock;
  /** Estado actual de la sesión. */
  readonly state: SessionState;
  do(intent: Intent): IntentResult;
  /** Resuelve con el estado en cuanto la fase es `phase`. */
  waitForPhase(
    phase: Phase,
    opts?: { timeoutMs?: number },
  ): Promise<SessionState>;
  /**
   * Resuelve con el estado en cuanto `pred` es verdadera. Rechaza al vencer el plazo, o antes si
   * la sesión pasa a `closed` sin cumplirla, con la fase, `lastError` y las 20 últimas líneas
   * anonimizadas.
   */
  waitForState(
    pred: (state: SessionState) => boolean,
    opts?: { timeoutMs?: number },
  ): Promise<SessionState>;
  /** `waitForPacket` del arnés restringido a esta sesión. */
  waitForPacket(
    pred: ServerPacket["kind"] | ((packet: ServerPacket) => boolean),
    opts?: WaitOptions,
  ): Promise<ServerPacket>;
  /** Marca actual del log (para `waitForPacket({ since })`). */
  mark(): number;
  dispose(): void;
}

export interface BotSessionOptions {
  /** Destino del login; por defecto `127.0.0.1:1135`. */
  loginEndpoint?: { host: string; port: number };
  /** Datos de idioma de la sesión (hechizos para `castSpell`); vacío por defecto. */
  lang?: LangData;
}

export function createBotSession(
  h: BotHarness,
  id: SessionId,
  opts: BotSessionOptions = {},
): BotSession {
  const session = createSession({
    id,
    transport: h.transport,
    lang: opts.lang ?? EMPTY_LANG,
    clock: h.clock,
    ...(opts.loginEndpoint === undefined
      ? {}
      : { loginEndpoint: opts.loginEndpoint }),
  });

  function describeState(state: SessionState): string {
    const lastError = JSON.stringify(state.account?.lastError ?? null);
    const dump = lastLines(h.log, id);
    return `fase=${state.phase}, enlace=${state.link.role ?? "-"}:${state.link.status}${
      state.link.detail === null ? "" : `(${state.link.detail})`
    }, lastError=${lastError}; últimas ${dump.length} líneas:\n${dump.join("\n")}`;
  }

  function waitForState(
    pred: (state: SessionState) => boolean,
    wait: { timeoutMs?: number } = {},
    what = "waitForState",
  ): Promise<SessionState> {
    const timeoutMs = wait.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const now = session.getState();
    if (pred(now)) return Promise.resolve(now);
    return new Promise<SessionState>((resolve, reject) => {
      let settled = false;
      let timer: ReturnType<Clock["setTimeout"]> | null = null;
      const finish = (action: () => void): void => {
        if (settled) return;
        settled = true;
        off();
        if (timer !== null) h.clock.clearTimeout(timer);
        action();
      };
      const check = (state: SessionState): void => {
        if (pred(state)) {
          finish(() => resolve(state));
        } else if (state.phase === "closed") {
          finish(() =>
            reject(
              new Error(
                `${what}: la sesión ${id} se cerró antes de cumplirse; ${describeState(state)}`,
              ),
            ),
          );
        }
      };
      const off = session.subscribe(check);
      // Si ya está cerrada (y no cumple), no llegará ninguna notificación más.
      if (now.phase === "closed") {
        check(now);
        return;
      }
      timer = h.clock.setTimeout(() => {
        finish(() =>
          reject(
            new Error(
              `${what}: timeout (${timeoutMs} ms) en la sesión ${id}; ${describeState(session.getState())}`,
            ),
          ),
        );
      }, timeoutMs);
    });
  }

  return {
    id,
    session,
    harness: h,
    log: h.log,
    clock: h.clock,
    get state() {
      return session.getState();
    },
    do: (intent) => session.do(intent),
    waitForPhase: (phase, wait) =>
      waitForState(
        (state) => state.phase === phase,
        wait,
        `waitForPhase(${phase})`,
      ),
    waitForState: (pred, wait) => waitForState(pred, wait),
    waitForPacket: (pred, wait) => waitForLogPacket(h.log, id, pred, wait),
    mark: () => h.log.mark(),
    dispose: () => session.dispose(),
  };
}
