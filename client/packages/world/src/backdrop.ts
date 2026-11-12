/**
 * Fondo de las franjas del mundo (sprint 54, T1): con el mundo a 1280×800 el escenario de 742×432
 * se ajusta por el ancho y deja una franja arriba y otra abajo. En lugar de negro se pinta una
 * copia del propio mapa, reducida a 1/8 y desenfocada una sola vez (desenfoque horneado), ampliada
 * hasta cubrir el lienzo y oscurecida. Se regenera solo al terminar una escena, al cambiar de
 * tamaño o de luz: no cuesta nada por fotograma.
 */

import {
  BlurFilter,
  type Container,
  Rectangle,
  type Renderer,
  Sprite,
  type Texture,
} from "pixi.js";

/** Resolución de la copia: 1/8 del lienzo (160×93 px en 1280×800). */
export const BACKDROP_RESOLUTION = 1 / 8;
/**
 * Desenfoque horneado, en px del lienzo. Sin él, la copia ampliada con interpolación lineal deja
 * ver la rejilla de sus texeles.
 */
export const BACKDROP_BLUR = 28;
/**
 * Ampliación sobre el ajuste «cubrir»: lleva el contenido del borde del mapa a las franjas. Con un
 * mapa más estrecho que el lienzo (mapas modernos pequeños, sprint 29) la copia se estira hasta
 * cubrir también los lados.
 */
export const BACKDROP_ZOOM = 1.12;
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
   * Copia de `stage` (sin el propio fondo) el rectángulo `map` (lo que ocupa el mapa, px del
   * lienzo) en una textura diminuta y la extiende hasta cubrir el lienzo de `width` x `height`.
   * `stage` tiene la transformación identidad: los marcos van en px del lienzo.
   */
  refresh(
    renderer: Renderer,
    stage: Container,
    width: number,
    height: number,
    map: { x: number; y: number; width: number; height: number },
  ): void {
    this.sprite.visible = false;
    const x = Math.max(0, map.x);
    const y = Math.max(0, map.y);
    const w = Math.min(width, map.x + map.width) - x;
    const h = Math.min(height, map.y + map.height) - y;
    if (w < 1 || h < 1) return;
    const small = renderer.generateTexture({
      target: stage,
      frame: new Rectangle(x, y, w, h),
      resolution: BACKDROP_RESOLUTION,
      antialias: false,
    });
    const blur = new BlurFilter({ strength: BACKDROP_BLUR, quality: 4 });
    blur.resolution = BACKDROP_RESOLUTION;
    const tmp = new Sprite(small);
    tmp.filters = [blur];
    const next = renderer.generateTexture({
      target: tmp,
      frame: new Rectangle(0, 0, w, h),
      resolution: BACKDROP_RESOLUTION,
      antialias: false,
    });
    tmp.destroy();
    blur.destroy();
    small.destroy(true);
    this.texture?.destroy(true);
    this.texture = next;
    this.sprite.texture = next;
    this.sprite.position.set(width / 2, height / 2);
    const cover = Math.max(width / w, height / h) * BACKDROP_ZOOM;
    this.sprite.width = w * cover;
    this.sprite.height = h * cover;
    this.sprite.visible = true;
  }

  destroy(): void {
    this.texture?.destroy(true);
    this.texture = null;
    this.sprite.destroy();
  }
}
