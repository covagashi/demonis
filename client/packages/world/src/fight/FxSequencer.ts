/**
 * Secuenciador de efectos de la pelea (sprint 18, T4; `docs/fight-ui.md` §5). Uno por `WorldView`,
 * alimentado por los diffs `fight.fx`. Cola FIFO de `FxCommand` con las reglas de bloqueo del
 * contrato:
 *
 * | Comando | Bloquea | Hasta |
 * |---|---|---|
 * | `spell`, `visual` | sí | `end` del efecto, o `spellMaxMs`; sin asset, genérico y `missingAssetMs` |
 * | `casterAnim` | sí | `blockMs` |
 * | `slide` | sí | su línea de tiempo |
 * | `teleport`, `remove` | no | se aplican al llegar al frente |
 * | `points` | no | cola propia por actor (`Points`) |
 * | `bubble`, `extraClip` | no | se pintan en paralelo |
 *
 * Solo de pantalla: nunca envía nada al servidor (V1). Los acuses (`GKK`, `Gt`, `GC1`) los programa el
 * núcleo y no esperan a la animación. Si la cola pasa de `FX_TIMINGS.overflow` o no hay escena, se
 * vacía aplicando solo el estado final (`flushRetained`) sin reproducir nada.
 */

import type { FxCommand, WorldFx } from "../types";
import { FX_TIMINGS } from "./constants";
import type { FxPlayback } from "./SpellFxPlayer";

export type FxKind = FxCommand["kind"];

/** Entrada del registro del secuenciador (`__dcTest`, T7). */
export interface FxLogEntry {
  /** ms del reloj de efectos. */
  t: number;
  kind: FxKind | "overflow";
  event: "start" | "end";
  actorId?: number;
  gfx?: string;
  /** Camino del efecto (`program`, `baked`, `generic`, `none`). */
  path?: string;
}

/** Lo que el secuenciador hace en la escena; lo implementa `WorldView` (y los tests). */
export interface FxSequencerHost {
  /** Hay escena montada donde pintar. */
  ready(): boolean;
  /** Lanza el efecto; `onEnd` desbloquea. `null` = no se pudo (se desbloquea ya). */
  playSpell(
    cmd: Extract<FxCommand, { kind: "spell" | "visual" }>,
    onEnd: () => void,
  ): FxPlayback | null;
  /** Animación del lanzador o del actor (`casterAnim` de un `spell`, o el comando). */
  casterAnim(actorId: number, anim: string, blockMs: number): void;
  points(cmd: Extract<FxCommand, { kind: "points" }>): void;
  bubble(cmd: Extract<FxCommand, { kind: "bubble" }>): void;
  extraClip(cmd: Extract<FxCommand, { kind: "extraClip" }>): void;
  /** Bandera en una celda (sprint 50, H43); no bloquea. */
  cellMark(cmd: Extract<FxCommand, { kind: "cellMark" }>): void;
  /** Suelta el cambio retenido y desliza al actor; devuelve la duración (ms). */
  slide(actorId: number, cell: number): number;
  teleport(actorId: number, cell: number): void;
  remove(actorId: number): void;
  /** Desbordamiento o sin escena: suelta todo lo retenido (posiciones y bajas). */
  flushRetained(): void;
  /**
   * Ha terminado un comando que bloqueaba: el anfitrión suelta lo retenido que ya no tiene nada
   * pendiente en la cola (revisión final del sprint 18; `docs/fight-ui.md` §5).
   */
  commandEnded?(): void;
}

interface Current {
  cmd: FxCommand;
  /** Fin del bloqueo por tiempo (ms); `null` = hasta `released`. */
  until: number | null;
  released: boolean;
  playback: FxPlayback | null;
}

/** Primera animación de `casterAnim` (`anim<n>` o la lista `a~b`: la primera, determinista). */
export function firstAnim(
  anim: string | readonly string[] | null,
): string | null {
  if (anim === null) return null;
  if (typeof anim === "string") return anim === "" ? null : anim;
  return anim[0] ?? null;
}

/** Duración de la animación del lanzador de un `spell` (bloquea el efecto, no la cola). */
export const SPELL_CASTER_ANIM_MS = 1000;

export class FxSequencer implements WorldFx {
  private readonly queue: FxCommand[] = [];
  private current: Current | null = null;
  private readonly drained = new Set<() => void>();
  private readonly entries: FxLogEntry[] = [];
  private wasIdle = true;

  constructor(
    private readonly host: FxSequencerHost,
    private readonly now: () => number,
    private readonly logLimit = 200,
  ) {}

  idle(): boolean {
    return this.queue.length === 0 && this.current === null;
  }

  onDrained(cb: () => void): () => void {
    this.drained.add(cb);
    return () => {
      this.drained.delete(cb);
    };
  }

  /** Registro de lo reproducido (los últimos `logLimit`). */
  log(): readonly FxLogEntry[] {
    return this.entries;
  }

  /** Comandos en cola más el que bloquea. */
  get length(): number {
    return this.queue.length + (this.current === null ? 0 : 1);
  }

  /** ¿Hay en cola (o bloqueando) un comando de `kinds` para el actor? */
  hasPending(actorId: number, kinds: ReadonlySet<FxKind>): boolean {
    const match = (c: FxCommand): boolean =>
      kinds.has(c.kind) && actorOf(c) === actorId;
    if (this.current !== null && match(this.current.cmd)) return true;
    return this.queue.some(match);
  }

  enqueue(commands: readonly FxCommand[]): void {
    if (commands.length === 0) return;
    this.queue.push(...commands);
    this.wasIdle = false;
    if (!this.host.ready() || this.length > FX_TIMINGS.overflow) {
      this.overflow();
      return;
    }
    this.pump();
  }

  /** Avanza: suelta el bloqueo vencido y arranca lo que pueda. */
  tick(): void {
    this.pump();
  }

  /** Desbordamiento: se vacía sin reproducir nada, se aplica el estado final y se anota. */
  overflow(): void {
    const n = this.length;
    this.record({
      t: this.now(),
      kind: "overflow",
      event: "start",
      actorId: n,
    });
    this.flush();
  }

  /** Vacía la cola sin reproducir nada y aplica el estado final (fin de pelea). */
  flush(): void {
    this.current?.playback?.cancel();
    this.current = null;
    this.queue.length = 0;
    this.host.flushRetained();
    this.settle();
  }

  /** Sin escena (cambio de héroe, de mapa o fin de pelea): fuera todo, sin reproducir. */
  reset(): void {
    this.current?.playback?.cancel();
    this.current = null;
    this.queue.length = 0;
    this.settle();
  }

  private pump(): void {
    const now = this.now();
    for (;;) {
      const cur = this.current;
      if (cur !== null) {
        const timeUp = cur.until !== null && now >= cur.until;
        if (!cur.released && !timeUp) break;
        this.record({
          t: now,
          kind: cur.cmd.kind,
          event: "end",
          ...actorField(cur.cmd),
          ...(cur.playback?.path == null ? {} : { path: cur.playback.path }),
        });
        this.current = null;
        this.host.commandEnded?.();
      }
      const cmd = this.queue.shift();
      if (cmd === undefined) break;
      this.start(cmd, now);
    }
    this.settle();
  }

  private start(cmd: FxCommand, now: number): void {
    const entry: FxLogEntry = {
      t: now,
      kind: cmd.kind,
      event: "start",
      ...actorField(cmd),
    };
    switch (cmd.kind) {
      case "spell":
      case "visual": {
        const cur: Current = {
          cmd,
          until: now + FX_TIMINGS.spellMaxMs,
          released: false,
          playback: null,
        };
        this.current = cur;
        if (cmd.kind === "spell") {
          const anim = firstAnim(cmd.casterAnim);
          if (anim !== null) {
            this.host.casterAnim(cmd.casterId, anim, SPELL_CASTER_ANIM_MS);
          }
        }
        // El `end` puede llegar dentro de `playSpell` (displayType < 10) o en un tick posterior;
        // la cola sigue en el mismo `pump` o en el siguiente `tick`.
        const playback = this.host.playSpell(cmd, () => {
          cur.released = true;
        });
        cur.playback = playback;
        if (playback === null) cur.released = true;
        entry.gfx = cmd.gfx;
        // Mientras carga el asset aún no hay camino; el `end` lo anota.
        if (playback === null) entry.path = "none";
        else if (playback.path !== null) entry.path = playback.path;
        break;
      }
      case "casterAnim":
        this.host.casterAnim(cmd.actorId, cmd.anim, cmd.blockMs);
        if (cmd.blockMs > 0) {
          this.current = {
            cmd,
            until: now + cmd.blockMs,
            released: false,
            playback: null,
          };
        }
        break;
      case "slide": {
        const ms = this.host.slide(cmd.actorId, cmd.cell);
        if (ms > 0) {
          this.current = {
            cmd,
            until: now + ms,
            released: false,
            playback: null,
          };
        }
        break;
      }
      case "teleport":
        this.host.teleport(cmd.actorId, cmd.cell);
        break;
      case "remove":
        this.host.remove(cmd.actorId);
        break;
      case "points":
        this.host.points(cmd);
        break;
      case "bubble":
        this.host.bubble(cmd);
        break;
      case "extraClip":
        this.host.extraClip(cmd);
        break;
      case "cellMark":
        this.host.cellMark(cmd);
        break;
    }
    this.record(entry);
  }

  private settle(): void {
    if (!this.idle()) return;
    if (this.wasIdle) return;
    this.wasIdle = true;
    for (const cb of [...this.drained]) cb();
  }

  private record(e: FxLogEntry): void {
    this.entries.push(e);
    if (this.entries.length > this.logLimit) {
      this.entries.splice(0, this.entries.length - this.logLimit);
    }
  }
}

function actorOf(cmd: FxCommand): number {
  return cmd.kind === "spell" || cmd.kind === "visual"
    ? cmd.casterId
    : cmd.actorId;
}

function actorField(cmd: FxCommand): { actorId: number } {
  return { actorId: actorOf(cmd) };
}
