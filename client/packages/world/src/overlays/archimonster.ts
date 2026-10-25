/**
 * Logo de archimonstruo (sprint 29, T8; ampliación de C7): `assets-out/demonis/archimonstre.webp`
 * (73x96 px, etapa `shapes-demonis`) sobre la cabeza del actor de cada grupo de
 * `WorldModel.markers`, en la capa `overlay`. Sigue al actor en cada fotograma (también mientras
 * camina), se oculta en pelea y desaparece cuando `markers` ya no lo incluye. Sin DOM.
 */

import type { WorldMarker } from "@dc/game-core";
import { Container, Sprite, type Texture } from "pixi.js";

/** Alto dibujado del logo (unidades del mundo); la imagen de 96 px queda a densidad 3. */
export const MARKER_HEIGHT = 32;
/** Hueco entre la base de la etiqueta del actor y el pie del logo. */
export const MARKER_GAP = 2;

/** Logo tal como está pintado (tests y `debug.overlays`). */
export interface DrawnMarker {
  actorId: number;
  kind: WorldMarker["kind"];
  /** Pie del logo en el espacio del mapa; `null` si el actor no tiene vista. */
  x: number | null;
  y: number | null;
  visible: boolean;
}

export interface MarkerHost {
  /** Punto sobre la cabeza del actor en el espacio del mapa (`ActorLayer.headOf`). */
  headOf(actorId: number): { x: number; y: number } | null;
}

export class ArchimonsterMarkers {
  readonly root = new Container({ label: "markerOverlay" });
  private readonly sprites = new Map<
    number,
    { marker: WorldMarker; sprite: Sprite }
  >();
  private texture: Texture | null = null;
  private hidden = false;

  constructor(
    layer: Container,
    private readonly host: MarkerHost,
    texture: Texture | null,
  ) {
    this.root.eventMode = "none";
    // Encima de las barras de borde y debajo de nombres y números.
    layer.addChildAt(this.root, Math.min(1, layer.children.length));
    this.texture = texture;
  }

  /** Textura cargada tarde (la primera escena puede construirse antes). */
  setTexture(texture: Texture | null): void {
    this.texture = texture;
    for (const { sprite } of this.sprites.values()) this.applyTexture(sprite);
    this.tick();
  }

  /** Sustituye todas las marcas (lista completa; vacía = ninguna). */
  set(markers: readonly WorldMarker[]): void {
    const keep = new Set<number>();
    for (const m of markers) {
      if (m.kind !== "archimonster") continue;
      keep.add(m.actorId);
      if (this.sprites.has(m.actorId)) continue;
      const sprite = new Sprite();
      sprite.label = `archimonster:${m.actorId}`;
      sprite.anchor.set(0.5, 1);
      sprite.eventMode = "none";
      this.applyTexture(sprite);
      this.root.addChild(sprite);
      this.sprites.set(m.actorId, { marker: m, sprite });
    }
    for (const [id, entry] of this.sprites) {
      if (keep.has(id)) continue;
      entry.sprite.destroy();
      this.sprites.delete(id);
    }
    this.tick();
  }

  /** En pelea no se ven (el selector ya las vacía; esto cubre el hueco hasta el diff). */
  setHidden(on: boolean): void {
    this.hidden = on;
    this.root.visible = !on;
  }

  /** Coloca cada logo sobre la cabeza de su actor (cada fotograma). */
  tick(): void {
    for (const [id, { sprite }] of this.sprites) {
      const head = this.texture === null ? null : this.host.headOf(id);
      if (head === null) {
        sprite.visible = false;
        continue;
      }
      sprite.position.set(head.x, head.y - MARKER_GAP);
      sprite.visible = true;
    }
  }

  drawn(): DrawnMarker[] {
    return [...this.sprites.entries()]
      .sort(([a], [b]) => a - b)
      .map(([actorId, { marker, sprite }]) => {
        const visible = !this.hidden && sprite.visible;
        return {
          actorId,
          kind: marker.kind,
          x: sprite.visible ? sprite.x : null,
          y: sprite.visible ? sprite.y : null,
          visible,
        };
      });
  }

  clear(): void {
    for (const { sprite } of this.sprites.values()) sprite.destroy();
    this.sprites.clear();
  }

  destroy(): void {
    this.clear();
    this.root.destroy({ children: true });
  }

  private applyTexture(sprite: Sprite): void {
    const t = this.texture;
    if (t === null) return;
    sprite.texture = t;
    const s = t.height > 0 ? MARKER_HEIGHT / t.height : 1;
    sprite.scale.set(s);
  }
}
