/**
 * Puerta de salida de la sesión (sprint 29 T6, ampliación de C4). Mientras está cerrada,
 * `Session.do` no envía nada salvo las líneas que cumple `allow`. Lo retenido se descarta (no se
 * reenvía al abrir) y la intención devuelve `{ ok: false, reason }`.
 *
 * Existe porque, con una transacción de Gladiatrool sin confirmar, el servidor responde `BN` a
 * cualquier paquete que no sea `YGA|view` y no lo procesa (`GameClient.java:190-194`).
 *
 * Es un objeto pequeño y sin tiempo propio: `createSession` la cierra y la abre según el estado
 * (`demonis.gladiatrool.awaiting`).
 */

export type OutboundGateReason = "gladiatroolPending";

export type GateAllow = (line: string) => boolean;

/** `YGA|view` es lo único que resuelve una confirmación pendiente (`GladiaRuntime.java:403-416`). */
export const allowGladiaView: GateAllow = (line) => line === "YGA|view";

export class OutboundGate {
  private current: { reason: OutboundGateReason; allow: GateAllow } | null =
    null;

  /** Cierra la puerta; si ya estaba cerrada, solo cambia el motivo y la regla. */
  close(reason: OutboundGateReason, allow: GateAllow): void {
    this.current = { reason, allow };
  }

  open(): void {
    this.current = null;
  }

  get isClosed(): boolean {
    return this.current !== null;
  }

  get reason(): OutboundGateReason | null {
    return this.current?.reason ?? null;
  }

  /** `true` si la línea puede salir ahora (puerta abierta o línea permitida). */
  allows(line: string): boolean {
    return this.current === null || this.current.allow(line);
  }
}
