/**
 * Contexto de parseo (C3). Lleva solo lo que algunos parsers necesitan para elegir formato
 * y que no viaja en la propia línea. Es un objeto plano: `parseServer` no guarda estado.
 *
 * Sprint 02: solo `fighting`. Los sprints posteriores lo amplían (añaden campos, nunca los
 * cambian ni los quitan; ver docs/CONTRACTS.md C3).
 */
export interface ParseContext {
  /**
   * La sesión está dentro de una pelea. `GM` cambia de formato en pelea
   * (docs/research/04-reglas-cliente.md §6.3); en el sprint 02 ningún parser lo usa.
   */
  readonly fighting: boolean;
  /**
   * Tipo del intercambio abierto (`ECK<tipo>`, sprint 22 T3). `EL` cambia de formato con el
   * tipo (0 tienda de PNJ, 5 banco o cofre); la sesión lo pone mientras el intercambio está en
   * `phase: "open"` y falta si no hay ninguno.
   */
  readonly exchangeType?: number;
}

/** Contexto fuera de pelea. Útil en tests y en el bot. */
export const DEFAULT_PARSE_CONTEXT: ParseContext = Object.freeze({
  fighting: false,
});
