/**
 * `NodeTcpTransport`: implementación TCP de C1 para el `main` de Electron y las herramientas
 * (`tools/bot`). Semántica S1-S12 en docs/ipc.md.
 *
 * Bytes (docs/ipc.md, «Bytes en el cable»): S->C UTF-8 con `0x00` final por mensaje
 * (`01-login/.../login/LoginServer.java:29`, `02-game/src/game/GameServer.java:54-56`); C->S
 * `UTF-8(línea) + 0x0A 0x00`. Nunca se envía `<policy-file-request/>`
 * (`02-game/src/game/GameClient.java:172-175`).
 */

import net from "node:net";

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
  type TransportOpenErrorCode,
} from "@dc/game-core";
import {
  anonymizeRecord,
  createServerLineDecoder,
  encodeClientLine,
  isPolicyLine,
  type ServerLineDecoder,
} from "@dc/protocol";

export interface NodeTcpTransportOptions {
  clock?: Clock; // systemClock
  queues?: ConnectQueueRegistry; // sharedConnectQueues
  connectTimeoutMs?: number; // CONNECT_TIMEOUT_MS
  maxSessions?: number; // MAX_SESSIONS
  /**
   * Costura para tests: crea el socket (por defecto `net.connect`). Permite probar el plazo de
   * conexión sin salir de 127.0.0.1 (devolviendo un socket que nunca conecta).
   */
  connect?: (target: { host: string; port: number }) => net.Socket;
}

export interface NodeTcpTransport extends Transport {
  stats(): {
    live: SessionId[];
    dropped: number;
    bytesIn: number;
    bytesOut: number;
  };
}

type LinkState = "queued" | "connecting" | "open";

interface Link {
  readonly sessionId: SessionId;
  readonly endpoint: Endpoint;
  /** Número de generación: los eventos de un enlace que ya no es el actual se ignoran (S8). */
  readonly gen: number;
  state: LinkState;
  socket: net.Socket | null;
  decoder: ServerLineDecoder;
  cancelQueued: (() => boolean) | null;
  timeout: TimerHandle | null;
  resolve: () => void;
  reject: (error: TransportOpenError) => void;
}

const DEBUG = (): boolean => process.env.DC_NET_DEBUG === "1";

/** S11: solo con `DC_NET_DEBUG=1`, y siempre anonimizado (C9). */
function debugLine(
  dir: "in" | "out",
  sessionId: SessionId,
  role: Endpoint["role"],
  line: string,
): void {
  if (!DEBUG()) return;
  const r = anonymizeRecord({ t: 0, dir, s: sessionId, ch: role, line });
  console.error(`net ${r.dir} ${r.s} ${r.ch}: ${r.line}`);
}

function systemErrorCode(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string" && code.length > 0) return code;
  }
  return "ERROR";
}

export function createNodeTcpTransport(
  opts: NodeTcpTransportOptions = {},
): NodeTcpTransport {
  const clock = opts.clock ?? systemClock;
  const queues = opts.queues ?? sharedConnectQueues;
  const connectTimeoutMs = opts.connectTimeoutMs ?? CONNECT_TIMEOUT_MS;
  const maxSessions = opts.maxSessions ?? MAX_SESSIONS;
  const connect =
    opts.connect ?? ((t) => net.connect({ host: t.host, port: t.port }));

  const links = new Map<SessionId, Link>();
  const lineListeners: Array<(s: SessionId, line: string) => void> = [];
  const statusListeners: Array<
    (s: SessionId, status: LinkStatus, detail?: string) => void
  > = [];
  let genCounter = 0;
  let dropped = 0;
  let bytesIn = 0;
  let bytesOut = 0;

  function emitLine(sessionId: SessionId, line: string): void {
    for (const cb of [...lineListeners]) {
      try {
        cb(sessionId, line);
      } catch (err) {
        console.error(
          "net: line listener threw",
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
          "net: status listener threw",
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
      socket.destroy();
    }
  }

  /** S4/S7: `error(código)`, después `closed(error)`, y rechazo del `open` pendiente. */
  function fail(
    link: Link,
    code: string,
    reject: TransportOpenErrorCode,
  ): void {
    if (!isCurrent(link)) return;
    const wasConnecting = link.state === "connecting";
    dispose(link);
    emitStatus(link.sessionId, "error", code);
    emitStatus(link.sessionId, "closed", "error");
    if (wasConnecting) link.reject(new TransportOpenError(reject));
  }

  function startAttempt(link: Link): void {
    if (!isCurrent(link) || link.state !== "queued") return;
    link.cancelQueued = null;
    link.state = "connecting";
    emitStatus(link.sessionId, "connecting");
    if (!isCurrent(link)) return; // un oyente pudo cerrar el enlace

    let socket: net.Socket;
    try {
      socket = connect({
        host: link.endpoint.host,
        port: link.endpoint.port,
      });
    } catch (err) {
      fail(link, systemErrorCode(err), "refused");
      return;
    }
    link.socket = socket;
    link.timeout = clock.setTimeout(() => {
      link.timeout = null;
      fail(link, "timeout", "timeout");
    }, connectTimeoutMs);

    socket.on("connect", () => {
      if (!isCurrent(link) || link.socket !== socket) return;
      if (link.timeout !== null) {
        clock.clearTimeout(link.timeout);
        link.timeout = null;
      }
      socket.setNoDelay(true);
      socket.setKeepAlive(true, 60_000);
      link.state = "open";
      emitStatus(link.sessionId, "open");
      if (isCurrent(link)) link.resolve();
    });

    socket.on("data", (chunk: Buffer) => {
      if (!isCurrent(link) || link.socket !== socket) return;
      bytesIn += chunk.length;
      for (const line of link.decoder.push(chunk)) {
        if (line === "" || isPolicyLine(line)) continue;
        if (!isCurrent(link)) return; // un oyente cerró el enlace a mitad del lote
        debugLine("in", link.sessionId, link.endpoint.role, line);
        emitLine(link.sessionId, line);
      }
    });

    socket.on("error", (err: Error) => {
      if (!isCurrent(link) || link.socket !== socket) return;
      fail(link, systemErrorCode(err), "refused");
    });

    socket.on("close", () => {
      if (!isCurrent(link) || link.socket !== socket) return;
      if (link.state === "open") {
        dispose(link);
        emitStatus(link.sessionId, "closed", "remote");
      } else {
        // Cerrado antes de conectar y sin 'error' previo.
        fail(link, "ECONNRESET", "refused");
      }
    });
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
    return new Promise<void>((resolve, reject) => {
      const link: Link = {
        sessionId,
        endpoint: target,
        gen: ++genCounter,
        state: "queued",
        socket: null,
        decoder: createServerLineDecoder(),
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
    const bytes = encodeClientLine(line);
    debugLine("out", sessionId, link.endpoint.role, line);
    bytesOut += bytes.length;
    link.socket.write(bytes);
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
