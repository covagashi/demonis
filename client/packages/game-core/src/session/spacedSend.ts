/**
 * Envíos con separación mínima por clave (sprint 28 T2). El servidor ignora en silencio una
 * petición `YPR|*` a menos de 300 ms de la anterior (`feature/prestige/PrestigeRuntime.java:47`,
 * y la ignorada también reinicia su cuenta), así que el cliente deja 350 ms entre dos y programa
 * la segunda con el `Clock` de la sesión.
 *
 * Por clave hay como mucho un envío pendiente: uno nuevo lo sustituye, salvo que sea `weak`
 * (entonces se descarta si ya hay uno pendiente, para que un `YPR|STATE` no pise un `YPR|OPEN`).
 */

import type { Clock, TimerHandle } from "../clock";

export interface SpacedRequest {
  key: string;
  line: string;
  /** Separación mínima desde el último envío de la misma clave. */
  gapMs: number;
  /** No sustituye a un envío pendiente. */
  weak?: boolean;
}

export interface SpacedSenderDeps {
  clock: Clock;
  send(line: string): void;
}

interface Slot {
  lastSentAt: number | null;
  pending: { line: string; gapMs: number } | null;
  timer: TimerHandle | null;
}

export class SpacedSender {
  private readonly slots = new Map<string, Slot>();
  private disposed = false;

  constructor(private readonly deps: SpacedSenderDeps) {}

  request(req: SpacedRequest): void {
    if (this.disposed) return;
    let slot = this.slots.get(req.key);
    if (slot === undefined) {
      slot = { lastSentAt: null, pending: null, timer: null };
      this.slots.set(req.key, slot);
    }
    if (slot.pending !== null) {
      // El pendiente ya saldrá a su hora; solo se sustituye si el nuevo no es débil.
      if (req.weak !== true) {
        slot.pending = { line: req.line, gapMs: req.gapMs };
      }
      return;
    }
    const now = this.deps.clock.now();
    const wait =
      slot.lastSentAt === null
        ? 0
        : Math.max(0, slot.lastSentAt + req.gapMs - now);
    if (wait === 0) {
      slot.lastSentAt = now;
      this.deps.send(req.line);
      return;
    }
    slot.pending = { line: req.line, gapMs: req.gapMs };
    const target = slot;
    slot.timer = this.deps.clock.setTimeout(() => {
      target.timer = null;
      const pending = target.pending;
      target.pending = null;
      if (pending === null || this.disposed) return;
      target.lastSentAt = this.deps.clock.now();
      this.deps.send(pending.line);
    }, wait);
  }

  dispose(): void {
    this.disposed = true;
    for (const slot of this.slots.values()) {
      if (slot.timer !== null) this.deps.clock.clearTimeout(slot.timer);
      slot.timer = null;
      slot.pending = null;
    }
  }
}
