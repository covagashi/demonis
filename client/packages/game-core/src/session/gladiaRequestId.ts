/**
 * Generador por defecto del `requestId` de `YGA` (sprint 29 T6): `"g"` y 16 caracteres
 * `[a-z0-9]`, dentro de `[A-Za-z0-9_-]{8,80}` (`GladiaProtocol.java:24`). Los tests inyectan uno
 * determinista con `CreateSessionOptions.gladiaRequestId`.
 */

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

interface CryptoLike {
  getRandomValues?: (array: Uint8Array) => Uint8Array;
}

export function randomGladiaRequestId(): string {
  const bytes = new Uint8Array(16);
  const c = (globalThis as { crypto?: CryptoLike }).crypto;
  if (c?.getRandomValues !== undefined) {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let id = "g";
  for (const b of bytes) id += ALPHABET.charAt(b % ALPHABET.length);
  return id;
}
