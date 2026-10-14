/**
 * Ayudas de parseo de campos. Todas son puras y, si el texto no cumple el formato, lanzan
 * `PacketFormatError`; `parseServer` captura la excepción y devuelve `malformed`
 * (ver la cabecera de registry.ts). Un parser no captura estas excepciones.
 *
 * Todas aceptan `string | undefined` para poder pasar `partes[i]` directamente con
 * `noUncheckedIndexedAccess`: un campo que falta (`undefined`) también es un error de formato.
 *
 * El argumento `what` nombra el campo en el mensaje de error (por ejemplo `"ALK.id"`), para
 * que el `error` del paquete `malformed` diga qué falló.
 */

/** Error de formato de un paquete del servidor. Lo lanzan los parsers y estas ayudas. */
export class PacketFormatError extends Error {
  override name = "PacketFormatError";
}

/** Lanza `PacketFormatError` con el mensaje dado. */
export function fail(message: string): never {
  throw new PacketFormatError(message);
}

/** Tupla de longitud fija `N` (para `splitExact` y `splitAtLeast`). */
export type Tuple<T, N extends number, R extends T[] = []> = number extends N
  ? T[]
  : R["length"] extends N
    ? R
    : Tuple<T, N, [...R, T]>;

function present(text: string | undefined, what: string): string {
  if (text === undefined) fail(`${what}: falta el campo`);
  return text;
}

function show(text: string): string {
  return JSON.stringify(text.length > 40 ? `${text.slice(0, 40)}...` : text);
}

/**
 * Resto de la línea tras el prefijo. Lanza si la línea no empieza por `prefix`
 * (sensible a mayúsculas).
 */
export function rest(line: string, prefix: string): string {
  if (!line.startsWith(prefix)) fail(`la linea no empieza por ${show(prefix)}`);
  return line.slice(prefix.length);
}

/** Texto no vacío. */
export function nonEmpty(text: string | undefined, what: string): string {
  const t = present(text, what);
  if (t.length === 0) fail(`${what}: vacio`);
  return t;
}

/**
 * Entero decimal con signo opcional (`/^-?\d+$/`), como lo escribe Java con
 * `Integer.toString`/`Long.toString`. Lanza si no es un entero seguro de JS
 * (`Number.isSafeInteger`).
 */
export function int(text: string | undefined, what: string): number {
  const t = present(text, what);
  if (!/^-?\d+$/.test(t))
    fail(`${what}: se esperaba un entero, llego ${show(t)}`);
  const n = Number(t);
  if (!Number.isSafeInteger(n))
    fail(`${what}: entero fuera de rango ${show(t)}`);
  return n;
}

/**
 * Entero hexadecimal sin signo (`/^[0-9a-fA-F]+$/`), como lo escribe Java con
 * `Integer.toHexString`/`Long.toHexString`. Lanza si no es un entero seguro de JS.
 */
export function hex(text: string | undefined, what: string): number {
  const t = present(text, what);
  if (!/^[0-9a-fA-F]+$/.test(t))
    fail(`${what}: se esperaba hexadecimal, llego ${show(t)}`);
  const n = Number.parseInt(t, 16);
  if (!Number.isSafeInteger(n))
    fail(`${what}: hexadecimal fuera de rango ${show(t)}`);
  return n;
}

/** Color de personaje: `-1` (sin color) o hexadecimal sin `#` (`ALK`, `ASK`). */
export function color(text: string | undefined, what: string): number {
  const t = present(text, what);
  return t === "-1" ? -1 : hex(t, what);
}

/** Bandera `0`/`1` estricta. Cualquier otro texto es error de formato. */
export function flag(text: string | undefined, what: string): boolean {
  const t = present(text, what);
  if (t === "1") return true;
  if (t === "0") return false;
  return fail(`${what}: se esperaba 0 o 1, llego ${show(t)}`);
}

/**
 * Parte `text` por `sep` y exige exactamente `n` trozos. Devuelve una tupla tipada, así que
 * se puede desestructurar sin comprobar `undefined`.
 */
export function splitExact<N extends number>(
  text: string,
  sep: string,
  n: N,
  what: string,
): Tuple<string, N> {
  const parts = text.split(sep);
  if (parts.length !== n)
    fail(`${what}: se esperaban ${n} campos, llegaron ${parts.length}`);
  return parts as Tuple<string, N>;
}

/**
 * Parte `text` por `sep` y exige al menos `n` trozos. Los `n` primeros quedan tipados; los
 * sobrantes van en la cola del array.
 */
export function splitAtLeast<N extends number>(
  text: string,
  sep: string,
  n: N,
  what: string,
): [...Tuple<string, N>, ...string[]] {
  const parts = text.split(sep);
  if (parts.length < n)
    fail(
      `${what}: se esperaban al menos ${n} campos, llegaron ${parts.length}`,
    );
  return parts as [...Tuple<string, N>, ...string[]];
}

/** Elemento `index` de `parts`; lanza si no existe. */
export function at(
  parts: readonly string[],
  index: number,
  what: string,
): string {
  return present(parts[index], `${what}[${index}]`);
}

/** Aplica `re` a `text` y lanza si no casa. Usar con regex ancladas (`^...$`). */
export function matchOrFail(
  re: RegExp,
  text: string,
  what: string,
): RegExpExecArray {
  const m = re.exec(text);
  if (m === null) fail(`${what}: no casa con ${re.source}: ${show(text)}`);
  return m;
}
