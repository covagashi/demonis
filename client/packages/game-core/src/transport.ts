/**
 * Contrato C1 (docs/CONTRACTS.md): transporte de líneas entre el cliente y Demonis, más la
 * ampliación del sprint 03 (constantes, errores de `open` y validadores). La semántica exacta
 * (reglas S1-S11) está en docs/ipc.md; las tres implementaciones (`NodeTcpTransport`,
 * `ReplayTransport`, `ElectronTransport`) la respetan.
 *
 * Fichero hoja y puro (sin `node:*`, DOM ni dependencias): lo importan el renderer, el preload
 * (a través de `apps/desktop/src/shared/ipc.ts`, subruta `@dc/game-core/transport`), el `main`,
 * `@dc/net-node` y `tools/bot`.
 */

// ---------------------------------------------------------------------------------------------
// C1, texto literal (no se cambia ni se quita nada sin decisión del usuario)
// ---------------------------------------------------------------------------------------------

export type SessionId = string; // estable por héroe: "h1".."h8"
export type Endpoint = { host: string; port: number; role: "login" | "game" };
export type LinkStatus = "connecting" | "open" | "closed" | "error";
export interface Transport {
  open(sessionId: SessionId, endpoint: Endpoint): Promise<void>;
  send(sessionId: SessionId, line: string): void;
  close(sessionId: SessionId): void;
  onLine(cb: (sessionId: SessionId, line: string) => void): () => void;
  onStatus(
    cb: (sessionId: SessionId, status: LinkStatus, detail?: string) => void,
  ): () => void;
}

// ---------------------------------------------------------------------------------------------
// Ampliación del sprint 03
// ---------------------------------------------------------------------------------------------

/**
 * Antiflood (S3): mínimo entre el inicio de dos intentos de conexión consecutivos al mismo
 * `host:port`, en todo el proceso. Demonis banea la IP con 16 conexiones en 1 s (game,
 * `02-game/src/game/filter/PacketFilter.java:13-15,30-36`) o en 8 s (login,
 * `01-login/src/org/starloco/locos/tool/packetfilter/PacketFilter.java:17-20,35-42`).
 */
export const CONNECT_SPACING_MS = 750;
/** Plazo de un intento de conexión (S4). */
export const CONNECT_TIMEOUT_MS = 10_000;
/** Enlaces vivos a la vez (en cola, conectando o abiertos) por transporte (S2). */
export const MAX_SESSIONS = 8;
/** Longitud máxima de una línea C->S en unidades UTF-16 (C2; límite del IPC, no del servidor). */
export const MAX_LINE_LENGTH = 8192;
/** Identificadores de sesión válidos: un héroe por id, de `h1` a `h8`. */
export const SESSION_ID_RE = /^h[1-8]$/;

/** Códigos con los que rechaza `Transport.open` (S1, S2, S4, S8 y política de destinos). */
export type TransportOpenErrorCode =
  | "invalid"
  | "busy"
  | "limit"
  | "forbidden"
  | "refused"
  | "timeout"
  | "closed";

/** Todos los `TransportOpenErrorCode`, en orden estable. */
export const TRANSPORT_OPEN_ERROR_CODES: readonly TransportOpenErrorCode[] =
  Object.freeze([
    "invalid",
    "busy",
    "limit",
    "forbidden",
    "refused",
    "timeout",
    "closed",
  ]);

/**
 * Detalle del estado `closed` (S4, S7, S8). El de `error` es el código del sistema
 * (`ECONNREFUSED`, `ECONNRESET`...) o `timeout`. `LinkStatus.detail` sigue siendo `string`
 * (C1); este tipo nombra los valores posibles de `closed` para los reducers.
 */
export type LinkClosedDetail = "remote" | "local" | "cancelled" | "error";

/**
 * Rechazo de `Transport.open`. `message === code`: así el código sobrevive al `contextBridge`
 * de Electron, que copia los errores conservando solo `message` (docs/ipc.md, «Errores a
 * través del puente»).
 */
export class TransportOpenError extends Error {
  readonly code: TransportOpenErrorCode;

  constructor(code: TransportOpenErrorCode) {
    super(code);
    this.name = "TransportOpenError";
    this.code = code;
  }
}

/** `true` si `x` es uno de los `TransportOpenErrorCode`. */
export function isTransportOpenErrorCode(
  x: unknown,
): x is TransportOpenErrorCode {
  return (
    typeof x === "string" &&
    (TRANSPORT_OPEN_ERROR_CODES as readonly string[]).includes(x)
  );
}

/** `true` si `x` es un `SessionId` válido (`SESSION_ID_RE`). */
export function isValidSessionId(x: unknown): x is SessionId {
  return typeof x === "string" && SESSION_ID_RE.test(x);
}

// Espacios y caracteres de control (C0, DEL y C1) prohibidos en `host`.
// biome-ignore lint/suspicious/noControlCharactersInRegex: se buscan justo los de control
const HOST_FORBIDDEN_RE = /[\s\u0000-\u001f\u007f-\u009f]/;

/**
 * `true` si `e` es un `Endpoint` válido: objeto con `host` de 1 a 255 caracteres sin espacios
 * ni caracteres de control, `port` entero de 1 a 65535 y `role` `"login"` o `"game"`. Las
 * claves de más se toleran; quien recibe un `Endpoint` por IPC trabaja con una copia de los tres
 * campos.
 */
export function isValidEndpoint(e: unknown): e is Endpoint {
  if (typeof e !== "object" || e === null || Array.isArray(e)) return false;
  const { host, port, role } = e as Record<string, unknown>;
  return (
    typeof host === "string" &&
    host.length >= 1 &&
    host.length <= 255 &&
    !HOST_FORBIDDEN_RE.test(host) &&
    typeof port === "number" &&
    Number.isInteger(port) &&
    port >= 1 &&
    port <= 65535 &&
    (role === "login" || role === "game")
  );
}

/**
 * `true` si `line` se puede enviar (S6): cadena de 1 a `MAX_LINE_LENGTH` unidades UTF-16 sin
 * `\0`. Puede llevar `\n` internos (credenciales `<cuenta>\n#1<cifrado>`).
 */
export function isValidLine(line: unknown): line is string {
  return (
    typeof line === "string" &&
    line.length >= 1 &&
    line.length <= MAX_LINE_LENGTH &&
    !line.includes("\0")
  );
}

/**
 * Clave `host:port` de un destino: `host` en minúsculas y `port` en decimal. La usan la cola
 * antiflood (S3) y la política de destinos para comparar.
 */
export function endpointKey(e: Pick<Endpoint, "host" | "port">): string {
  return `${e.host.toLowerCase()}:${e.port}`;
}
