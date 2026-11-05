/**
 * `WebSocketTransport`: implementación de C1 para el navegador (sprint 36, T1), sobre la pasarela
 * WebSocket del sprint 35 (`docs/adr/0002-pasarela-websocket.md`). Misma semántica S1-S12 que
 * `NodeTcpTransport` (docs/bridge.md), con estas diferencias de cable:
 *
 * - Un mensaje de texto es un paquete en cada sentido: la pasarela pone el `\n\0` de C->S y quita
 *   el `0x00` de S->C. Aquí no hay troceo ni decoder; sí se descartan los vacíos y la política
 *   XML (S5), que la pasarela deja pasar.
 * - El WebSocket se abre antes de que la pasarela conecte con el servidor; si no llega, cierra
 *   con 1013. Por eso el enlace pasa a `open` con el **primer mensaje** del servidor (siempre la
 *   política XML: `01-login/.../login/LoginClient.java:38-39`, `02-game/src/game/GameClient.java:131-132`),
 *   no con el `open` del WebSocket. Hasta entonces el enlace sigue `connecting` (S4, S6).
 * - El detalle de `error` es `WS<código de cierre>` (`WS1006`, `WS1013`...) o `timeout`; el
 *   navegador no da códigos del sistema.
 *
 * La cola antiflood (S3) va en el cliente por destino, como en escritorio: el game sigue baneando
 * 16 conexiones por segundo, ahora por la IP real del jugador.
 */

import {
  type Clock,
  CONNECT_TIMEOUT_MS,
  type ConnectQueueRegistry,
  type Endpoint,
  endpointKey,
  isValidEndpoint,
  isValidLine,
  isValidSessionId,
  type LinkStatus,
  MAX_SESSIONS,
  type SessionId,
  sharedConnectQueues,
  systemClock,
  type TimerHandle,
  type Transport,
  TransportOpenError,
} from "@dc/game-core";
import { anonymizeRecord, isPolicyLine } from "@dc/protocol";

/** Lo que se usa de un `WebSocket` del navegador (o de Node 22+, global). */
export interface WebSocketLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "open", cb: () => void): void;
  addEventListener(type: "message", cb: (ev: { data: unknown }) => void): void;
  addEventListener(type: "error", cb: () => void): void;
  addEventListener(
    type: "close",
    cb: (ev: { code: number; reason: string }) => void,
  ): void;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export interface WebSocketTransportOptions {
  /** Tabla de destinos (T4): URL del WebSocket para un `Endpoint`, o `null` (`forbidden`). */
  resolveUrl: (endpoint: Endpoint) => string | null;
  /** Por defecto `new WebSocket(url)` global. */
  createSocket?: WebSocketFactory;
  clock?: Clock; // systemClock
  queues?: ConnectQueueRegistry; // sharedConnectQueues
  connectTimeoutMs?: number; // CONNECT_TIMEOUT_MS
  maxSessions?: number; // MAX_SESSIONS
  /** S11: registra las líneas anonimizadas (C9). Solo para depurar. */
  debugLines?: boolean;
}

export interface WebSocketTransport extends Transport {
  stats(): {
    live: SessionId[];
    dropped: number;
    /** UTF-8 de los mensajes, sin los terminadores que pone y quita la pasarela. */
    bytesIn: number;
    bytesOut: number;
  };
}

/** Cierres de la pasarela (tabla del ADR 0002). */
const CLOSE_NORMAL = 1000;
const CLOSE_REJECTED = 1003;

type LinkState = "queued" | "connecting" | "open";

interface Link {
  readonly sessionId: SessionId;
  readonly endpoint: Endpoint;
  readonly url: string;
  state: LinkState;
  socket: WebSocketLike | null;
  cancelQueued: (() => boolean) | null;
  timeout: TimerHandle | null;
  resolve: () => void;
  reject: (error: TransportOpenError) => void;
}

function defaultCreateSocket(url: string): WebSocketLike {
  const Ctor = (
    globalThis as { WebSocket?: new (url: string) => WebSocketLike }
  ).WebSocket;
  if (Ctor === undefined) throw new Error("WebSocket no disponible");
  return new Ctor(url);
}

function utf8Length(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

export function createWebSocketTransport(
  opts: WebSocketTransportOptions,
): WebSocketTransport {
  const clock = opts.clock ?? systemClock;
  const queues = opts.queues ?? sharedConnectQueues;
  const connectTimeoutMs = opts.connectTimeoutMs ?? CONNECT_TIMEOUT_MS;
  const maxSessions = opts.maxSessions ?? MAX_SESSIONS;
  const createSocket = opts.createSocket ?? defaultCreateSocket;

  const links = new Map<SessionId, Link>();
  const lineListeners: Array<(s: SessionId, line: string) => void> = [];
  const statusListeners: Array<
    (s: SessionId, status: LinkStatus, detail?: string) => void
  > = [];
  let dropped = 0;
  let bytesIn = 0;
  let bytesOut = 0;

  function debugLine(dir: "in" | "out", link: Link, line: string): void {
    if (opts.debugLines !== true) return;
    const r = anonymizeRecord({
      t: 0,
      dir,
      s: link.sessionId,
      ch: link.endpoint.role,
      line,
    });
    console.error(`net ${r.dir} ${r.s} ${r.ch}: ${r.line}`);
  }

  function emitLine(sessionId: SessionId, line: string): void {
    for (const cb of [...lineListeners]) {
      try {
        cb(sessionId, line);
      } catch (err) {
        console.error(
          "net-web: line listener threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
  }

  function emitStatus(
    sessionId: SessionId,
    status: LinkStatus,
    detail?: string,
  ): void {
    for (const cb of [...statusListeners]) {
      try {
        cb(sessionId, status, detail);
      } catch (err) {
        console.error(
          "net-web: status listener threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
  }

  const isCurrent = (link: Link): boolean => links.get(link.sessionId) === link;

  /** Quita el enlace (si es el actual) y suelta temporizador y socket. */
  function dispose(link: Link): void {
    if (links.get(link.sessionId) === link) links.delete(link.sessionId);
    if (link.timeout !== null) {
      clock.clearTimeout(link.timeout);
      link.timeout = null;
    }
    const socket = link.socket;
    if (socket !== null) {
      link.socket = null;
      try {
        socket.close(CLOSE_NORMAL);
      } catch {
        // Ya cerrado.
      }
    }
  }

  /** S4/S7: `error(código)`, después `closed(error)`, y rechazo del `open` pendiente. */
  function fail(link: Link, code: string, timedOut: boolean): void {
    if (!isCurrent(link)) return;
    const wasConnecting = link.state === "connecting";
    dispose(link);
    emitStatus(link.sessionId, "error", code);
    emitStatus(link.sessionId, "closed", "error");
    if (wasConnecting) {
      link.reject(new TransportOpenError(timedOut ? "timeout" : "refused"));
    }
  }

  function onMessage(link: Link, data: unknown): void {
    if (typeof data !== "string") {
      // La pasarela solo manda texto: un binario es un fallo del despliegue.
      console.error("net-web: mensaje binario ignorado");
      return;
    }
    if (link.state === "connecting") {
      // Primer mensaje: la pasarela ya está conectada con el servidor.
      if (link.timeout !== null) {
        clock.clearTimeout(link.timeout);
        link.timeout = null;
      }
      link.state = "open";
      emitStatus(link.sessionId, "open");
      if (!isCurrent(link)) return; // un oyente cerró el enlace
      link.resolve();
    }
    bytesIn += utf8Length(data);
    if (data === "" || isPolicyLine(data)) return;
    debugLine("in", link, data);
    emitLine(link.sessionId, data);
  }

  function onClose(link: Link, code: number): void {
    if (link.state === "open" && code === CLOSE_NORMAL) {
      dispose(link);
      emitStatus(link.sessionId, "closed", "remote");
      return;
    }
    if (code === CLOSE_REJECTED) {
      console.error("net-web: la pasarela rechazó un mensaje (1003)");
    }
    fail(link, `WS${code}`, false);
  }

  function startAttempt(link: Link): void {
    if (!isCurrent(link) || link.state !== "queued") return;
    link.cancelQueued = null;
    link.state = "connecting";
    emitStatus(link.sessionId, "connecting");
    if (!isCurrent(link)) return; // un oyente pudo cerrar el enlace

    let socket: WebSocketLike;
    try {
      socket = createSocket(link.url);
    } catch {
      fail(link, "WSurl", false);
      return;
    }
    link.socket = socket;
    link.timeout = clock.setTimeout(() => {
      link.timeout = null;
      fail(link, "timeout", true);
    }, connectTimeoutMs);

    // Los eventos de un socket que ya no es el del enlace actual se ignoran (S8).
    const mine = (): boolean => isCurrent(link) && link.socket === socket;
    socket.addEventListener("message", (ev) => {
      if (mine()) onMessage(link, ev.data);
    });
    socket.addEventListener("close", (ev) => {
      if (mine()) onClose(link, ev.code);
    });
    // `error` siempre va seguido de `close`, que trae el código.
    socket.addEventListener("error", () => {});
  }

  function open(sessionId: SessionId, endpoint: Endpoint): Promise<void> {
    // S2, en este orden; un rechazo no emite ningún estado.
    if (!isValidSessionId(sessionId) || !isValidEndpoint(endpoint)) {
      return Promise.reject(new TransportOpenError("invalid"));
    }
    if (links.has(sessionId)) {
      return Promise.reject(new TransportOpenError("busy"));
    }
    if (links.size >= maxSessions) {
      return Promise.reject(new TransportOpenError("limit"));
    }
    const target: Endpoint = {
      host: endpoint.host,
      port: endpoint.port,
      role: endpoint.role,
    };
    const url = opts.resolveUrl(target);
    if (url === null) {
      return Promise.reject(new TransportOpenError("forbidden"));
    }
    return new Promise<void>((resolve, reject) => {
      const link: Link = {
        sessionId,
        endpoint: target,
        url,
        state: "queued",
        socket: null,
        cancelQueued: null,
        timeout: null,
        resolve,
        reject,
      };
      links.set(sessionId, link);
      // S3: la tarea puede ejecutarse dentro de `enqueue` (cola ociosa).
      link.cancelQueued = queues
        .get(endpointKey(target))
        .enqueue(() => startAttempt(link));
    });
  }

  function send(sessionId: SessionId, line: string): void {
    if (!isValidLine(line)) {
      throw new RangeError("send: invalid line (empty, too long or with NUL)");
    }
    const link = links.get(sessionId);
    if (link === undefined || link.state !== "open" || link.socket === null) {
      dropped++;
      return;
    }
    debugLine("out", link, line);
    bytesOut += utf8Length(line);
    link.socket.send(line);
  }

  function close(sessionId: SessionId): void {
    const link = links.get(sessionId);
    if (link === undefined) return;
    const previous = link.state;
    if (previous === "queued") {
      link.cancelQueued?.();
      link.cancelQueued = null;
    }
    dispose(link);
    emitStatus(
      sessionId,
      "closed",
      previous === "queued" ? "cancelled" : "local",
    );
    if (previous !== "open") link.reject(new TransportOpenError("closed"));
  }

  function subscribe<T>(list: T[], cb: T): () => void {
    list.push(cb);
    return () => {
      const index = list.indexOf(cb);
      if (index !== -1) list.splice(index, 1);
    };
  }

  return {
    open,
    send,
    close,
    onLine: (cb) => subscribe(lineListeners, cb),
    onStatus: (cb) => subscribe(statusListeners, cb),
    stats: () => ({
      live: [...links.keys()],
      dropped,
      bytesIn,
      bytesOut,
    }),
  };
}
