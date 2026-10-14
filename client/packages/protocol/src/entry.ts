import type { ParseContext } from "./context";

/**
 * Entrada del registro tipada por familia. Cada `packets/<familia>.ts` exporta su lista como
 * `readonly FamilyEntry<XxxPacket>[]`; `registry.ts` las concatena en `PACKET_TABLE`, donde
 * se ven como `PacketEntry` (mismo contrato, con `parse` devolviendo `ServerPacket`).
 *
 * Este módulo es una hoja (no importa `registry.ts` ni los paquetes) para que no haya ciclos:
 * `packets/*` -> `entry.ts`; `registry.ts` -> `packets/*` y `entry.ts`.
 *
 * Cómo se escribe un parser (reglas para T4-T6 y para los sprints siguientes):
 *
 * - Firma `(line, ctx) => XxxPacket`. `line` es la línea completa, prefijo incluido, sin `\0`.
 *   Para quitar el prefijo, `rest(line, "<prefijo>")` de `fields.ts`.
 * - Si el formato no cuadra, se lanza `PacketFormatError` (directamente con `fail(...)` o a
 *   través de las ayudas de `fields.ts`). Nunca se devuelve `unknown` ni `malformed` desde un
 *   parser: eso lo hace `parseServer`.
 * - Se devuelve un objeto literal nuevo con `kind` y exactamente los campos de la tabla del
 *   sprint, con esos nombres. Nada de clases, `Map`, `Set`, `Date`, `undefined` ni funciones.
 * - Campo opcional (`campo?: T`): si no aplica, la propiedad **no existe** (no se escribe
 *   `campo: undefined`; lo impide `exactOptionalPropertyTypes`). Campo `T | null`: siempre
 *   existe y vale `null` cuando no aplica. Lo que use cada paquete lo dice su tipo.
 * - Números: `int` para decimal, `hex` para hexadecimal (ids, plantillas, cantidades y
 *   posiciones de objeto), `color` para colores (`-1` o hex). Banderas `0`/`1`: `flag`.
 * - Texto libre (por ejemplo `AQ`, `Ad`, `BAT`): se guarda tal cual, sin decodificar `%` ni `+`.
 * - Encima de la declaración del parser, un comentario con la fuente Java (`// Archivo.java:N`),
 *   la misma que el campo `source`.
 */
export interface FamilyEntry<P extends { kind: string }> {
  /** Prefijo literal, sensible a mayúsculas. Único en todo `PACKET_TABLE`. */
  readonly prefix: string;
  /** Kind principal que devuelve `parse`. */
  readonly kind: P["kind"];
  /** Otros kinds que puede devolver la misma entrada (caso `GDM`: `map.data` y `map.dataFull`). */
  readonly also?: readonly P["kind"][];
  /**
   * Fuente Java, `"ruta/Archivo.java:línea[-línea]"`, relativa a `02-game/src` o a
   * `01-login/src/org/starloco/locos`. Varias fuentes, separadas por `"; "`.
   */
  readonly source: string;
  /** Parser de la línea completa. Puede lanzar; `parseServer` lo envuelve. */
  parse(line: string, ctx: ParseContext): P;
}
