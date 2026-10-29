/**
 * Estado diferido de la escena de pelea (sprint 18, T4; `docs/fight-ui.md` §5). Los diffs de actores
 * llegan antes que su `fight.fx` (mismo lote): un cambio de celda con `slide`/`teleport` detrás y una
 * baja con `casterAnim`/`remove` detrás se retienen hasta que su comando llega al frente de la cola.
 *
 * Se decide en una microtarea (ya con el `fight.fx` del lote encolado) y, además, cada vez que termina
 * un comando del secuenciador (`settle`): así una baja sin `remove` detrás de un `casterAnim` del mismo
 * actor no se queda colgada hasta el fin de la pelea (revisión final del sprint 18).
 */

import type { FxKind } from "./FxSequencer";

/** Comandos tras los que espera un cambio de celda. */
export const MOVE_KINDS: ReadonlySet<FxKind> = new Set(["slide", "teleport"]);
/** Comandos tras los que espera una baja. */
export const REMOVAL_KINDS: ReadonlySet<FxKind> = new Set([
  "casterAnim",
  "remove",
]);

export interface RetainedHost {
  /** ¿Hay en cola (o bloqueando) un comando de `kinds` para el actor? (`FxSequencer.hasPending`). */
  hasPending(actorId: number, kinds: ReadonlySet<FxKind>): boolean;
  /** Aplica el cambio de celda retenido con el modelo vigente. */
  applyMove(actorId: number): void;
  /** Aplica la baja retenida (si el actor sigue fuera del modelo). */
  applyRemoval(actorId: number): void;
}

export class RetainedChanges {
  private readonly moves = new Set<number>();
  private readonly removals = new Set<number>();
  /** Retenidos en este lote de diffs: se decide en una microtarea, tras su `fight.fx`. */
  private readonly undecided = new Set<number>();
  private scheduled = false;

  constructor(
    private readonly host: RetainedHost,
    // Envuelto: llamado como método, `queueMicrotask` del navegador lanza «Illegal invocation».
    private readonly schedule: (cb: () => void) => void = (cb) =>
      queueMicrotask(cb),
  ) {}

  hasMove(id: number): boolean {
    return this.moves.has(id);
  }

  hasRemoval(id: number): boolean {
    return this.removals.has(id);
  }

  holdMove(id: number): void {
    this.hold(this.moves, id);
  }

  holdRemoval(id: number): void {
    this.hold(this.removals, id);
  }

  /** Olvida el cambio de celda retenido sin aplicarlo (lo aplica otro camino). */
  dropMove(id: number): void {
    this.moves.delete(id);
  }

  /** Olvida la baja retenida (el actor ha vuelto). */
  dropRemoval(id: number): void {
    this.removals.delete(id);
  }

  releaseMove(id: number): void {
    if (!this.moves.delete(id)) return;
    this.host.applyMove(id);
  }

  releaseRemoval(id: number): void {
    if (!this.removals.delete(id)) return;
    this.host.applyRemoval(id);
  }

  /** Desbordamiento o fin de pelea: se aplica todo lo retenido. */
  releaseAll(): void {
    for (const id of [...this.moves]) this.releaseMove(id);
    for (const id of [...this.removals]) this.releaseRemoval(id);
    this.undecided.clear();
  }

  /** Suelta lo retenido que ya no tiene ningún comando suyo en la cola. */
  settle(): void {
    for (const id of [...this.moves]) {
      if (!this.host.hasPending(id, MOVE_KINDS)) this.releaseMove(id);
    }
    for (const id of [...this.removals]) {
      if (!this.host.hasPending(id, REMOVAL_KINDS)) this.releaseRemoval(id);
    }
  }

  /** Escena nueva: se olvida todo sin aplicar nada. */
  clear(): void {
    this.moves.clear();
    this.removals.clear();
    this.undecided.clear();
  }

  private decide(): void {
    this.scheduled = false;
    for (const id of this.undecided) {
      if (this.moves.has(id) && !this.host.hasPending(id, MOVE_KINDS)) {
        this.releaseMove(id);
      }
      if (this.removals.has(id) && !this.host.hasPending(id, REMOVAL_KINDS)) {
        this.releaseRemoval(id);
      }
    }
    this.undecided.clear();
  }

  private hold(set: Set<number>, id: number): void {
    set.add(id);
    this.undecided.add(id);
    if (!this.scheduled) {
      this.scheduled = true;
      this.schedule(() => this.decide());
    }
  }
}

/**
 * Actores cuyo modelo dibujado (`drawn`) no es el vigente y que nada retiene: con la cola de
 * efectos vacía no debería haber ninguno. Es la red de seguridad del hallazgo 11 de la prueba
 * manual del 29-oct (sprite en una celda y estado en otra): el Flash recoloca en cada `GTM` a
 * todo luchador cuya secuencia no se reproduce (`dofus/aks/Game.as:477-486`); `WorldView` lo hace
 * en cada fotograma de pelea con la cola vacía.
 */
export function unsyncedActors<M extends { readonly id: number }>(
  models: ReadonlyMap<number, M>,
  drawn: (id: number) => M | undefined,
  retained: Pick<RetainedChanges, "hasMove">,
): M[] {
  const out: M[] = [];
  for (const [id, model] of models) {
    if (retained.hasMove(id)) continue;
    const shown = drawn(id);
    if (shown !== undefined && shown !== model) out.push(model);
  }
  return out;
}
