/**
 * Modo Criaturas de Demonis (sprint 18, T4; VERIFICADO-CLIENTE `scripts/frame_1/DoAction_34.as:600-790`,
 * `DoAction_35.as:20-190`; `docs/fight-ui.md` §8). Solo cambia lo que dibuja la vista (V5): con
 * `WorldFightModel.creatures` y en pelea, cada luchador cuyo `CreatureResolver` da un sprite se
 * redibuja con él, sin montura, a escala 100 y con toda animación `anim*` como `anim8`; al quitarlo
 * vuelven el sprite, la montura y la escala.
 *
 * Las criaturas 1537 y 1538 de Demonis van en `creatures/` (`kind: "creature"`), nunca en
 * `sprites/` (allí hay otro contenido con el mismo número).
 */

import type { SpriteKind } from "@dc/assets-runtime";

import type {
  ActorLook,
  CreatureResolver,
  CreatureSprite,
  WorldFightModel,
} from "../types";

/** Animación de ataque de toda criatura. */
export const CREATURE_ATTACK_ANIM = "anim8";

/** `anim*` → `anim8`; las demás, igual. */
export function creatureAnim(anim: string): string {
  return anim.startsWith("anim") ? CREATURE_ATTACK_ANIM : anim;
}

/** Apariencia con la criatura: su gfx, sin montura y a escala 100 (ignora la del `GM`). */
export function creatureLook(
  look: ActorLook,
  sprite: CreatureSprite,
): ActorLook {
  return { ...look, gfxId: sprite.gfx, mount: null, scaleX: 100, scaleY: 100 };
}

/** Carpeta de la biblioteca de sprites de una criatura. */
export function creatureKind(sprite: CreatureSprite): SpriteKind {
  return sprite.kind === "creature" ? "creature" : "sprite";
}

export function sameCreature(
  a: CreatureSprite | null,
  b: CreatureSprite | null,
): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  return a.kind === b.kind && a.gfx === b.gfx;
}

/** Lo que `Creatures` necesita de la capa de actores. */
export interface CreatureTarget {
  /** Vuelve a mirar `creatureOf(id)` y, si cambió, redibuja el actor. */
  refreshCreature(id: number): void;
}

/**
 * Qué criatura lleva cada luchador según el modelo de pelea. La capa de actores lo consulta con
 * `creatureOf` al crear una vista; `setModel` avisa a la capa de los que cambian.
 */
export class Creatures {
  private current = new Map<number, CreatureSprite>();

  constructor(private readonly resolver: CreatureResolver | undefined) {}

  creatureOf(id: number): CreatureSprite | null {
    return this.current.get(id) ?? null;
  }

  setModel(model: WorldFightModel | null, target: CreatureTarget | null): void {
    const next = new Map<number, CreatureSprite>();
    if (model?.creatures === true && this.resolver !== undefined) {
      for (const [id, source] of model.sources) {
        const sprite = this.resolver(source);
        if (sprite !== null) next.set(id, sprite);
      }
    }
    const changed: number[] = [];
    for (const [id, sprite] of next) {
      if (!sameCreature(this.current.get(id) ?? null, sprite)) changed.push(id);
    }
    for (const id of this.current.keys()) {
      if (!next.has(id)) changed.push(id);
    }
    this.current = next;
    if (target !== null) for (const id of changed) target.refreshCreature(id);
  }
}
