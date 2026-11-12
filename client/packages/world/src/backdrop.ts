/**
 * Fondo de las franjas del mundo (sprint 54, T1): con el mundo a 1280×800 el escenario de 742×432
 * se ajusta por el ancho y deja una franja arriba y otra abajo. En lugar de negro se pinta una
 * copia del propio mapa, muy reducida (el escalado lineal la desenfoca), ampliada desde el centro
 * y oscurecida. Se regenera solo al terminar una escena, al cambiar de tamaño o de luz: no cuesta
 * nada por fotograma.
 */

import {
  type Container,
  Rectangle,
  type Renderer,
  Sprite,
  type Texture,
} from "pixi.js";

/** Resolución de la copia: 1/24 del lienzo (unos 53×33 px en 1280×800). */
export const BACKDROP_RESOLUTION = 1 / 24;
/** Ampliación desde el centro: lleva el contenido del borde del mapa a las franjas. */
export const BACKDROP_ZOOM = 1.18;
/** Oscurecido de la copia, para que no compita con el mapa. */
export const BACKDROP_TINT = 0x9c9c9c;

export class Backdrop {
  readonly sprite = new Sprite();
  private texture: Texture | null = null;

  constructor() {
    this.sprite.anchor.set(0.5);
    this.sprite.tint = BACKDROP_TINT;
    this.sprite.visible = false;
    this.sprite.eventMode = "none";
  }

  /**
   * Copia `stage` (sin el propio fondo) en una textura diminuta y la extiende sobre el lienzo de
   * `width` x `height`. `stage` tiene la transformación identidad: el marco va en px del lienzo.
   */
  refresh(
    renderer: Renderer,
    stage: Container,
    width: number,
    height: number,
  ): void {
    this.sprite.visible = false;
    const next = renderer.generateTexture({
      target: stage,
      frame: new Rectangle(0, 0, width, height),
      resolution: BACKDROP_RESOLUTION,
      antialias: false,
    });
    this.texture?.destroy(true);
    this.texture = next;
    this.sprite.texture = next;
    this.sprite.position.set(width / 2, height / 2);
    this.sprite.width = width * BACKDROP_ZOOM;
    this.sprite.height = height * BACKDROP_ZOOM;
    this.sprite.visible = true;
  }

  destroy(): void {
    this.texture?.destroy(true);
    this.texture = null;
    this.sprite.destroy();
  }
}
