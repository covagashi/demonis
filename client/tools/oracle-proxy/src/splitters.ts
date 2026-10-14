/**
 * Troceo del framing Demonis para el proxy. Las reglas viven en `@dc/protocol` (framing.ts,
 * contrato C1). El proxy necesita ademas los BYTES ORIGINALES de cada mensaje para reenviarlos
 * sin tocar nada, asi que el corte S->C por bytes es propio y la parte C->S (solo para grabar)
 * usa `createClientLineDecoder`.
 *
 * Reglas verificadas:
 * - S->C: un byte 0x00 por mensaje; cortar SIEMPRE por bytes, nunca decodificar
 *   antes (un UTF-8 multibyte puede quedar partido entre trozos TCP).
 *   Fuente: login/LoginServer.java:29, game/GameServer.java:54-55.
 * - C->S: cada envio termina en 0x0A 0x00 y el servidor parte ademas por \n
 *   interno (login/LoginHandler.java:38-41, game/GameHandler.java:64-67).
 */
import { createClientLineDecoder } from "@dc/protocol";

export interface ServerSplitter {
  /** Devuelve los mensajes completos (sin el 0x00), incluidos los vacios. */
  push(chunk: Buffer): Buffer[];
}

export interface ClientSplitter {
  /** Devuelve las lineas completas decodificadas UTF-8, sin trozos vacios. */
  push(chunk: Buffer): string[];
}

export function createServerSplitter(): ServerSplitter {
  let pending = Buffer.alloc(0);
  return {
    push(chunk: Buffer): Buffer[] {
      pending =
        pending.length === 0
          ? Buffer.from(chunk)
          : Buffer.concat([pending, chunk]);
      const out: Buffer[] = [];
      let idx = pending.indexOf(0);
      while (idx !== -1) {
        out.push(pending.subarray(0, idx));
        pending = pending.subarray(idx + 1);
        idx = pending.indexOf(0);
      }
      return out;
    },
  };
}

export function createClientSplitter(): ClientSplitter {
  const decoder = createClientLineDecoder();
  return { push: (chunk) => decoder.push(chunk) };
}
