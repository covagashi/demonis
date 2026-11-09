/**
 * Runtime de la sesión (C4, sprint 04): une el transporte, el reducer, las respuestas
 * automáticas y las intenciones. Una sesión es un objeto independiente por `sessionId` sobre un
 * transporte que puede ser compartido por hasta 8 (modo Héroes).
 *
 * - Se suscribe a `onLine` y `onStatus` y filtra por su `sessionId`.
 * - Cola interna de eventos con una bandera `processing`: un evento que llega mientras se procesa
 *   otro (el `closed` síncrono que provoca su propio `close`) se encola y se procesa después.
 * - Por cada línea: `parseServer` -> `reduce` -> `autoReplies` -> asigna el estado -> ejecuta los
 *   efectos -> avisa a los suscriptores solo si el estado cambió (comparación por referencia).
 * - La contraseña vive solo en una variable privada del cierre, desde la intención `login` hasta
 *   el `HC`; nunca entra en el estado, en los efectos ni en los errores.
 * - Cada estado y cada línea del transporte se atribuye, al recibirlo, al enlace al que pertenece
 *   (`LinkRef`). No se supone que `close` emita `closed` de forma síncrona: en un
 *   transporte asíncrono (el antiguo `ElectronTransport`, retirado en el sprint 43) llega después. Por eso se descartan las líneas de un enlace que la
 *   sesión ya pidió cerrar y todo lo de un enlace de un intento `login` anterior (`epoch`).
 * - Solo el cierre del login tras `AYK` (traspaso al game) es esperado; cualquier otro cierre, lo
 *   pida quien lo pida, deja la sesión en `closed` con su `lastError` (nunca en una fase sin
 *   enlace que ya no puede avanzar).
 */

import { out, parseServer, type ServerPacket } from "@dc/protocol";

import type { Clock, TimerHandle } from "../clock";
import { CommandQueue } from "../intents/commands";
import { handleIntent, type Intent, type IntentResult } from "../intents/index";
import type { LangData } from "../lang/types";
import { type LocalEvent, reduceLocal } from "../movement/local";
import { createMoveScheduler } from "../movement/scheduler";
import { reduce } from "../reduce";
import { markGladiaTimeout, resetGladiatrool } from "../state/gladiatrool";
import { noteGladiaOpenTriggers } from "../state/gladiatroolOpen";
import { createInitialState } from "../state/initial";
import type { LoginErrorInfo, SessionState } from "../state/types";
import type {
  Endpoint,
  LinkStatus,
  SessionId,
  Transport,
  TransportOpenError,
} from "../transport";
import { autoReplies, type Effect } from "./autoReplies";
import { randomGladiaRequestId } from "./gladiaRequestId";
import { reduceLink } from "./link";
import { allowGladiaView, OutboundGate } from "./outboundGate";
import { parseContextOf } from "./parseContext";
import { SpacedSender } from "./spacedSend";

type Role = Endpoint["role"];

export interface Session {
  readonly id: SessionId;
  getState(): SessionState;
  /** Avisa solo cuando el estado cambia (por referencia). Devuelve la baja. */
  subscribe(listener: (s: SessionState) => void): () => void;
  /** Única puerta de salida de paquetes. */
  do(intent: Intent): IntentResult;
  /** Baja del transporte, cierra el enlace y no procesa nada más. */
  dispose(): void;
  /**
   * Cambia el `LangData` de las intenciones siguientes (sprint 30: cambio de idioma sin reiniciar).
   * El estado y los paquetes ya recibidos no se tocan ni se piden de nuevo.
   */
  setLang?(lang: LangData): void;
}

export interface CreateSessionOptions {
  id: SessionId;
  transport: Transport;
  lang: LangData;
  clock: Clock;
  /** Destino del login; por defecto `127.0.0.1:1135`. */
  loginEndpoint?: { host: string; port: number };
  /**
   * Generador del `requestId` de `gladiaAction` (sprint 29 T6); por defecto `"g"` y 16
   * caracteres `[a-z0-9]` aleatorios. Los tests inyectan uno determinista.
   */
  gladiaRequestId?: () => string;
  /**
   * Observador de cada paquete tras `parseServer` y antes de `reduce` (sprint 32, T6): la prueba
   * de resistencia cuenta con él los `unknown` y `malformed`. No cambia el estado ni el orden.
   */
  observePacket?: (packet: ServerPacket, line: string) => void;
}

/** Espera sin `YGS` antes de pedir la vista y entre reintentos (sprint 29 T6). */
export const GLADIA_RETRY_MS = 3000;
/** Reintentos de `YGA|view` antes de dejar `lastError = "timeout"`. */
export const GLADIA_MAX_RETRIES = 5;

const DEFAULT_LOGIN_ENDPOINT = Object.freeze({
  host: "127.0.0.1",
  port: 1135,
});

/** Rechazos de `open` que no emiten ningún estado (S2 y política de destinos). */
const SILENT_OPEN_FAILURES: readonly string[] = [
  "invalid",
  "busy",
  "limit",
  "forbidden",
];

/**
 * Un enlace del transporte visto por la sesión. `epoch` es el del intento `login` que lo abrió;
 * `closing` se pone cuando la sesión pide cerrarlo (sus líneas ya no cuentan).
 */
interface LinkRef {
  role: Role;
  epoch: number;
  closing: boolean;
}

type QueuedEvent =
  | { kind: "line"; line: string; ref: LinkRef | null }
  | { kind: "link"; ref: LinkRef; status: LinkStatus; detail?: string };

interface PendingOpen {
  ref: LinkRef;
  consumed: boolean;
}

export function createSession(opts: CreateSessionOptions): Session {
  const { id, transport, clock } = opts;
  const loginEndpoint = opts.loginEndpoint ?? DEFAULT_LOGIN_ENDPOINT;
  let lang: LangData = opts.lang;

  let state: SessionState = createInitialState(id);
  let notified: SessionState = state;
  let disposed = false;
  let processing = false;
  const queue: QueuedEvent[] = [];
  const listeners: Array<(s: SessionState) => void> = [];

  // Puerta de salida (sprint 29 T6): cerrada mientras `gladiatrool.awaiting` no sea `null`.
  const gate = new OutboundGate();
  const newRequestId = opts.gladiaRequestId ?? randomGladiaRequestId;
  let gladiaTimer: TimerHandle | null = null;
  let gladiaKey: string | null = null;
  let gladiaRetries = 0;
  // Revisión T6: envíos automáticos (acuses `GKK`, `Gt`/`GC1` del planificador, cola de comandos y
  // envíos separados) que vencen con la puerta cerrada. Con una confirmación pendiente real el
  // servidor los contestaría con `BN` sin procesarlos (`GameClient.java:190-194`) y el `GA` se
  // quedaría abierto en el servidor; se retienen y salen en orden al abrir la puerta.
  const held: string[] = [];

  /** Envío de los temporizadores de la sesión: retenido mientras la puerta no lo deje pasar. */
  function sendAuto(line: string): void {
    if (gate.allows(line)) transport.send(id, line);
    else held.push(line);
  }

  function flushHeld(): void {
    while (held.length > 0 && !gate.isClosed && !disposed) {
      const line = held.shift();
      if (line !== undefined) transport.send(id, line);
    }
  }

  // Credenciales: memoria privada, nunca en el estado.
  let credentials: { account: string; password: string } | null = null;

  // Atribución de los eventos del transporte al enlace al que pertenecen, al recibirlos (no al
  // procesarlos): `openGame` se ejecuta antes de que se procese el `closed` del login que lo
  // precede, y con un transporte asíncrono ese `closed` llega incluso después de volver de `close`.
  // `pendingOpens` es FIFO por S9: un enlace no emite nada antes de que acabe el anterior de la
  // misma sesión.
  let epoch = 0;
  const pendingOpens: PendingOpen[] = [];
  let current: LinkRef | null = null;

  /** Eventos de un enlace de un intento `login` anterior: ya no cuentan. */
  const isStale = (ref: LinkRef): boolean => ref.epoch !== epoch;
  /** Hay un enlace vivo o en cola en el transporte (según lo recibido hasta ahora). */
  const hasLink = (): boolean => current !== null || pendingOpens.length > 0;

  function setLastError(lastError: LoginErrorInfo): void {
    if (state.account === null) return;
    state = { ...state, account: { ...state.account, lastError } };
  }

  function closeLink(): void {
    if (!hasLink()) return;
    if (current !== null) current.closing = true;
    transport.close(id);
  }

  function enqueue(event: QueuedEvent): void {
    if (disposed) return;
    queue.push(event);
    if (processing) return;
    processing = true;
    try {
      pump();
    } finally {
      processing = false;
    }
  }

  // Acuses `GKK` y espera de 5 s de `transmitting` (sprint 14): con el reloj de la sesión, sin
  // depender de ningún renderer ni de que la sesión sea la activa.
  const scheduler = createMoveScheduler({
    clock,
    send: sendAuto,
    apply: applyLocal,
  });

  // Cola de comandos de chat (sprint 27, T2): comparte `chat.lastSendAt["*"]` con `say`.
  const commands = new CommandQueue({
    clock,
    send: sendAuto,
    lastSentAt: () => state.chat.lastSendAt["*"],
    markSent: (at) => {
      state = {
        ...state,
        chat: {
          ...state.chat,
          lastSendAt: { ...state.chat.lastSendAt, "*": at },
        },
      };
      if (processing) return;
      processing = true;
      try {
        notify();
        pump();
      } finally {
        processing = false;
      }
    },
    canSend: () =>
      state.phase === "world" &&
      state.character !== null &&
      state.chat.channels.includes("*"),
  });

  // Envíos con separación mínima (sprint 28 T2): `YPR|OPEN` y `YPR|STATE` a 350 ms entre sí.
  const spaced = new SpacedSender({
    clock,
    send: sendAuto,
  });

  function clearGladiaTimer(): void {
    if (gladiaTimer !== null) clock.clearTimeout(gladiaTimer);
    gladiaTimer = null;
  }

  function scheduleGladiaRetry(delayMs: number): void {
    clearGladiaTimer();
    gladiaTimer = clock.setTimeout(onGladiaTimer, delayMs);
  }

  /**
   * Alinea la puerta y el reloj de reintentos con `gladiatrool.awaiting` (sprint 29 T6): cerrada
   * y con reintentos mientras haya una espera; abierta y sin reloj si no. Se llama tras cada
   * cambio de `state`.
   */
  function syncGladia(): void {
    const awaiting = state.demonis.gladiatrool.awaiting;
    if (awaiting === null) {
      gate.open();
      clearGladiaTimer();
      gladiaKey = null;
      // Fuera del mundo (baja, cierre) lo retenido ya no tiene enlace al que ir.
      if (state.phase === "world") flushHeld();
      else held.length = 0;
      return;
    }
    gate.close("gladiatroolPending", allowGladiaView);
    const key = `${awaiting.requestId}@${awaiting.sentAt}`;
    if (gladiaKey === key) return;
    gladiaKey = key;
    gladiaRetries = 0;
    scheduleGladiaRetry(awaiting.sentAt + GLADIA_RETRY_MS - clock.now());
  }

  function onGladiaTimer(): void {
    gladiaTimer = null;
    if (disposed || state.demonis.gladiatrool.awaiting === null) return;
    if (gladiaRetries >= GLADIA_MAX_RETRIES) {
      applyState(markGladiaTimeout);
      return;
    }
    gladiaRetries += 1;
    spaced.request({
      key: "gladia-view",
      line: out.demonis.gladiaView(),
      gapMs: 300,
    });
    scheduleGladiaRetry(GLADIA_RETRY_MS);
  }

  function applyState(fn: (s: SessionState) => SessionState): void {
    if (disposed) return;
    state = fn(state);
    syncGladia();
    if (processing) return;
    processing = true;
    try {
      notify();
      pump();
    } finally {
      processing = false;
    }
  }

  function applyLocal(ev: LocalEvent): void {
    if (disposed) return;
    state = reduceLocal(state, ev, clock.now());
    if (processing) return;
    processing = true;
    try {
      notify();
      pump();
    } finally {
      processing = false;
    }
  }

  function notify(): void {
    while (notified !== state) {
      // En cada vuelta: un listener puede llamar a `do` y cambiar el estado (reentrada).
      scheduler.sync(state);
      notified = state;
      for (const listener of [...listeners]) {
        try {
          listener(state);
        } catch (err) {
          console.error(
            "session: listener threw",
            err instanceof Error ? err.name : typeof err,
          );
        }
      }
    }
  }

  function pump(): void {
    for (let event = queue.shift(); event; event = queue.shift()) {
      if (disposed) {
        queue.length = 0;
        return;
      }
      try {
        handle(event);
      } catch (err) {
        console.error(
          "session: event failed",
          err instanceof Error ? err.name : typeof err,
        );
      }
      notify();
    }
  }

  function handle(event: QueuedEvent): void {
    const now = clock.now();
    if (event.kind === "line") {
      // No cuenta nada de un enlace que la sesión ya cerró ni de un intento anterior; fuera de
      // una conexión se descarta.
      if (event.ref !== null && (event.ref.closing || isStale(event.ref))) {
        return;
      }
      if (state.phase === "idle" || state.phase === "closed") return;
      const packet = parseServer(event.line, parseContextOf(state));
      opts.observePacket?.(packet, event.line);
      const prev = state;
      const next = reduce(prev, packet, now);
      const effects = autoReplies(prev, next, packet);
      state = next;
      syncGladia();
      runEffects(effects);
      return;
    }
    if (isStale(event.ref)) return;
    const role = event.ref.role;
    // Cambio de personaje (`HS`): el cierre del game llega con la sesión ya en el login.
    // Fuera de eso el game nunca se cierra con la sesión en la fase `login`.
    if (
      role === "game" &&
      event.status === "closed" &&
      state.phase === "login"
    ) {
      return;
    }
    // Solo el cierre del login tras `AYK` es un traspaso, lo inicie quien lo inicie
    // (01-login/.../login/packet/ServerSelected.java:70-82: el login no cierra). Cualquier
    // otro deja la sesión sin enlace: fase `closed` con su `lastError`.
    const expected =
      event.status === "closed" &&
      role === "login" &&
      state.account?.gameEndpoint != null;
    state = reduceLink(
      state,
      {
        role,
        status: event.status,
        ...(event.detail === undefined ? {} : { detail: event.detail }),
        expected,
      },
      now,
    );
    if (state.phase === "closed" || state.phase === "idle") {
      credentials = null;
      held.length = 0;
      state = resetGladiatrool(state);
      syncGladia();
    }
  }

  function open(role: Role, endpoint: { host: string; port: number }): void {
    const ref: LinkRef = { role, epoch, closing: false };
    const entry: PendingOpen = { ref, consumed: false };
    pendingOpens.push(entry);
    let attempt: Promise<void>;
    try {
      attempt = transport.open(id, { ...endpoint, role });
    } catch (err) {
      attempt = Promise.reject(err);
    }
    attempt.catch((err: unknown) => {
      // Los estados `error` y `closed` de un intento fallido ya los emitió el transporte; solo
      // los rechazos de S2 y de la política de destinos no emiten nada: se simulan para que la
      // sesión no se quede en `connecting`.
      if (disposed || entry.consumed) return;
      const code = (err as Partial<TransportOpenError> | null)?.message;
      if (code === undefined || !SILENT_OPEN_FAILURES.includes(code)) return;
      const at = pendingOpens.indexOf(entry);
      if (at !== -1) pendingOpens.splice(at, 1);
      if (isStale(ref)) return;
      enqueue({ kind: "link", ref, status: "error", detail: code });
      enqueue({ kind: "link", ref, status: "closed", detail: "error" });
    });
  }

  function runEffects(effects: readonly Effect[]): void {
    for (const effect of effects) {
      if (disposed) return;
      switch (effect.type) {
        case "send":
          transport.send(id, effect.line);
          break;
        case "command":
          commands.enqueue(effect.text, { key: effect.key });
          break;
        case "sendSpaced":
          spaced.request({
            key: effect.key,
            line: effect.line,
            gapMs: effect.gapMs,
            ...(effect.weak === true ? { weak: true } : {}),
          });
          break;
        case "sendCredentials": {
          const creds = credentials;
          // La contraseña se borra tras el primer `HC`, haya o no cifrado.
          credentials = null;
          if (creds === null) {
            closeLink();
            setLastError({ code: "noCredentials" });
            break;
          }
          let line: string;
          try {
            line = out.login.credentials(
              creds.account,
              creds.password,
              effect.key,
            );
          } catch {
            // El mensaje del error podría llevar datos de la contraseña: no se propaga.
            closeLink();
            setLastError({ code: "cryptError" });
            break;
          }
          transport.send(id, line);
          break;
        }
        case "openLogin":
          open("login", loginEndpoint);
          break;
        case "openGame":
          open("game", { host: effect.host, port: effect.port });
          break;
        case "closeLink":
          closeLink();
          break;
      }
    }
  }

  /** Envíos que la puerta cerrada no deja salir (los `command` no tienen línea conocida). */
  function blockedByGate(effects: readonly Effect[]): boolean {
    return effects.some(
      (e) =>
        e.type === "command" ||
        ((e.type === "send" || e.type === "sendSpaced") &&
          !gate.allows(e.line)),
    );
  }

  function applyIntent(rawIntent: Intent): IntentResult {
    const intent: Intent =
      rawIntent.type === "gladiaAction" && rawIntent.requestId === undefined
        ? { ...rawIntent, requestId: newRequestId() }
        : rawIntent;
    const outcome = handleIntent(state, intent, clock.now(), lang);
    // Puerta cerrada (sprint 29 T6): lo que no sea `YGA|view` recibiría `BN` del servidor. La
    // intención entera se descarta, con su cambio de estado, y no se reenvía al abrir.
    if (gate.isClosed && blockedByGate(outcome.effects)) {
      return { ok: false, reason: "gladiatroolPending" };
    }
    if (!outcome.result.ok) {
      // Un rechazo normal deja `state` igual y sin efectos; el clic de movimiento que se detiene
      // ya envió `GKE` y `YAC` y los aplica igualmente.
      state = outcome.state;
      syncGladia();
      runEffects(outcome.effects);
      return outcome.result;
    }
    if (intent.type === "login") {
      credentials = { account: intent.account, password: intent.password };
      // Lo que aún llegue del enlace anterior (su `closed` por IPC, líneas en vuelo) se descarta.
      epoch += 1;
    }
    // Regla de apertura de la ventana Gladiatrool (sprint 29 T10): `DR…|53000` o `YGA|…`.
    state = noteGladiaOpenTriggers(
      outcome.state,
      outcome.effects.flatMap((e) =>
        e.type === "send" || e.type === "sendSpaced" ? [e.line] : [],
      ),
      clock.now(),
    );
    if (intent.type === "disconnect") {
      credentials = null;
      held.length = 0;
      state = resetGladiatrool(state);
    }
    syncGladia();
    runEffects(outcome.effects);
    return outcome.result;
  }

  const offLine = transport.onLine((sessionId, line) => {
    if (sessionId !== id || disposed) return;
    const ref = current;
    if (ref !== null && (ref.closing || isStale(ref))) return;
    enqueue({ kind: "line", line, ref });
  });

  const offStatus = transport.onStatus((sessionId, status, detail) => {
    if (sessionId !== id || disposed) return;
    let ref: LinkRef | null;
    if (status === "connecting") {
      const entry = pendingOpens.shift();
      if (entry !== undefined) entry.consumed = true;
      const role = state.link.role;
      ref =
        entry?.ref ?? (role === null ? null : { role, epoch, closing: false });
      current = ref;
    } else if (current !== null) {
      ref = current;
    } else {
      // `closed(cancelled)` de un enlace que seguía en cola: no llegó a `connecting`.
      const entry = pendingOpens.shift();
      if (entry !== undefined) entry.consumed = true;
      ref = entry?.ref ?? null;
    }
    if (status === "closed") current = null;
    if (ref === null || isStale(ref)) return;
    enqueue({
      kind: "link",
      ref,
      status,
      ...(detail === undefined ? {} : { detail }),
    });
  });

  return {
    id,
    getState: () => state,
    setLang(next) {
      lang = next;
    },
    subscribe(listener) {
      listeners.push(listener);
      return () => {
        const at = listeners.indexOf(listener);
        if (at !== -1) listeners.splice(at, 1);
      };
    },
    do(intent) {
      if (disposed) return { ok: false, reason: "phase" };
      if (processing) return applyIntent(intent);
      processing = true;
      try {
        const result = applyIntent(intent);
        notify();
        pump();
        return result;
      } finally {
        processing = false;
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scheduler.dispose();
      clearGladiaTimer();
      held.length = 0;
      commands.dispose();
      spaced.dispose();
      offLine();
      offStatus();
      queue.length = 0;
      credentials = null;
      listeners.length = 0;
      // También un enlace aún en la cola antiflood (traspaso al game sin `connecting`): si no, se
      // abriría sin nadie que lo escuche y el servidor vería la cuenta conectada (`AlEd`).
      if (hasLink()) transport.close(id);
    },
  };
}
