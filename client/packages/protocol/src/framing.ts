/**
 * Framing del transporte Demonis (contrato C1, docs/CONTRACTS.md). Sin dependencias: solo
 * `Uint8Array`, `TextEncoder` y `TextDecoder` (globales en Node y en Chromium).
 *
 * - S->C: cada mensaje UTF-8 termina en `0x00`; llegan varios por trozo TCP o uno partido en
 *   varios (`login/LoginServer.java:29`, `game/GameServer.java:54-55`,
 *   `area/map/GameMap.java:1450-1456`). Se corta SIEMPRE sobre bytes y solo después se
 *   decodifica, porque un carácter multibyte puede quedar partido entre dos trozos.
 * - C->S: `UTF-8(línea) + 0x0A 0x00` (mismos ficheros, decoder `\n\0`).
 * - Primer mensaje S->C: política XML, que empieza por `<?xml`
 *   (`login/LoginClient.java:38`, `game/GameClient.java:131`).
 */

const NUL = 0x00;
const LF = 0x0a;

const encoder = new TextEncoder();

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.length === 0) return b;
  const joined = new Uint8Array(a.length + b.length);
  joined.set(a, 0);
  joined.set(b, a.length);
  return joined;
}

/** Decodificador de mensajes S->C. Acumula bytes y devuelve las líneas completas. */
export interface ServerLineDecoder {
  /**
   * Añade un trozo y devuelve los mensajes que quedaron completos, sin el `0x00` y en orden.
   * Los mensajes vacíos (producidos por `\0` internos o seguidos) se omiten. La política XML
   * no se descarta aquí: eso es del transporte.
   */
  push(chunk: Uint8Array): string[];
  /** Descarta los bytes pendientes (conexión nueva). */
  reset(): void;
}

/** Decodificador de líneas C->S, para tests y para el grabador del oráculo. */
export interface ClientLineDecoder {
  /** Devuelve las líneas completas del trozo, ya partidas por `\n` y sin vacías. */
  push(chunk: Uint8Array): string[];
}

function createDecoderCore(
  onFrame: (frame: Uint8Array, out: string[]) => void,
) {
  let pending: Uint8Array = new Uint8Array(0);
  return {
    push(chunk: Uint8Array): string[] {
      pending = concat(pending, chunk);
      const out: string[] = [];
      let start = 0;
      let idx = pending.indexOf(NUL, start);
      while (idx !== -1) {
        onFrame(pending.subarray(start, idx), out);
        start = idx + 1;
        idx = pending.indexOf(NUL, start);
      }
      pending = start === 0 ? pending : pending.slice(start);
      return out;
    },
    reset(): void {
      pending = new Uint8Array(0);
    },
  };
}

/** Decodificador S->C (corta por `0x00` sobre bytes, decodifica cada mensaje completo). */
export function createServerLineDecoder(): ServerLineDecoder {
  const decoder = new TextDecoder("utf-8");
  return createDecoderCore((frame, out) => {
    if (frame.length > 0) out.push(decoder.decode(frame));
  });
}

/**
 * Decodificador C->S. Corta por `0x00` (el decoder del servidor cierra el envío con `\0`; la
 * petición de política del Flash `<policy-file-request/>\0` no lleva `\n`) y parte cada
 * envío por `\n` interno, como `login/LoginHandler.java:38-41` y `game/GameHandler.java:64-67`.
 * Para entradas bien formadas (`...\n\0`) equivale a cortar por `0x0A 0x00`.
 */
export function createClientLineDecoder(): ClientLineDecoder {
  const decoder = new TextDecoder("utf-8");
  const core = createDecoderCore((frame, out) => {
    for (const part of decoder.decode(frame).split("\n")) {
      if (part !== "") out.push(part);
    }
  });
  return { push: core.push };
}

/**
 * `UTF-8(line) + [0x0A, 0x00]`. Un `\n` interno se conserva (credenciales de login:
 * `<cuenta>\n#1<hash>`). `RangeError` si la línea contiene `\0`, que cerraría el envío antes
 * de tiempo.
 */
export function encodeClientLine(line: string): Uint8Array {
  if (line.includes("\0")) {
    throw new RangeError("encodeClientLine: la linea contiene \0");
  }
  const body = encoder.encode(line);
  const framed = new Uint8Array(body.length + 2);
  framed.set(body, 0);
  framed[body.length] = LF;
  framed[body.length + 1] = NUL;
  return framed;
}

/** `true` si la línea es la política XML que el servidor manda primero. */
export function isPolicyLine(line: string): boolean {
  return line.startsWith("<?xml") || line.startsWith("<cross-domain-policy");
}
