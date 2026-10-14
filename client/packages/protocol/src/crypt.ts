/**
 * Cifrado `#1` de la contraseña del login. Spec exacta: sprints/sprint-02-protocolo-base.md,
 * sección "Cifrado #1" (AS2 `ank/utils/Crypt.as:7-25`; inverso de
 * `01-login/src/org/starloco/locos/login/packet/Password.java:26-59`).
 */

/** Alfabeto de 64 caracteres del cifrado. */
export const HASH =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

/**
 * `"#1"` + dos caracteres de `HASH` por carácter de `pass`. `key` son los 32 caracteres que
 * siguen a `HC`. `RangeError` si `pass` es más larga que `key` o si algún código es >= 1024.
 */
// AS2 ank/utils/Crypt.as:7-25; inverso de login/packet/Password.java:26-59
export function cryptPassword(pass: string, key: string): string {
  if (pass.length > key.length) {
    throw new RangeError(
      `cryptPassword: la contrasena (${pass.length}) es mas larga que la clave (${key.length})`,
    );
  }
  let encrypted = "#1";
  for (let i = 0; i < pass.length; i++) {
    const c = pass.charCodeAt(i);
    if (c >= 1024) {
      throw new RangeError(
        `cryptPassword: codigo de caracter ${c} >= 1024 en la posicion ${i}`,
      );
    }
    const k = key.charCodeAt(i) % 64;
    encrypted += HASH.charAt((Math.floor(c / 16) + k) % 64);
    encrypted += HASH.charAt(((c % 16) + k) % 64);
  }
  return encrypted;
}

/**
 * Inverso literal de `Password.decryptPassword`; solo para tests y el bot. Quita `#1` si
 * existe. `RangeError` si la longitud es impar, si falta clave o si un carácter no está en
 * `HASH` (el Java lo trataría con `indexOf = -1`; aquí se rechaza).
 */
// login/packet/Password.java:26-59
export function decryptPassword(enc: string, key: string): string {
  const body = enc.startsWith("#1") ? enc.slice(2) : enc;
  if (body.length % 2 !== 0) {
    throw new RangeError("decryptPassword: longitud impar");
  }
  if (body.length / 2 > key.length) {
    throw new RangeError("decryptPassword: la clave es mas corta que el texto");
  }
  let decrypted = "";
  for (let i = 0; i < body.length; i += 2) {
    const keyCode = key.charCodeAt(i / 2);
    const first = HASH.indexOf(body.charAt(i));
    const second = HASH.indexOf(body.charAt(i + 1));
    if (first === -1 || second === -1) {
      throw new RangeError(`decryptPassword: caracter fuera de HASH en ${i}`);
    }
    let aPass = first + HASH.length - keyCode;
    if (aPass < 0) aPass += 64;
    aPass *= 16;
    let aKey = second + HASH.length - keyCode;
    if (aKey < 0) aKey += 64;
    decrypted += String.fromCharCode(aPass + aKey);
  }
  return decrypted;
}
