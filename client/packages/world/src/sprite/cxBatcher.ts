/**
 * Transformación de color completa de Flash en las piezas sin romper el lote (sprint 13, T6).
 *
 * El 10 % de las colocaciones de los sprites en piezas (2,25 millones de 21,7; 1.066 de 1.260
 * ficheros, medido el 12-oct-2026) lleva suma RGB en su `cx` (brillo de Flash: `c * mul + add`). El
 * `tint` de Pixi solo multiplica y un `ColorMatrixFilter` por pieza es una pasada de render a textura
 * por pieza (cientos por fotograma con 40 actores). Este lote es el de Pixi más un atributo por
 * vértice, la suma RGB, que el fragmento aplica sobre el color premultiplicado con el recorte de
 * Flash: `rgb' = clamp(rgb * mul * a + add * a, 0, a)`.
 *
 * `CxSprite` es un `Sprite` normal que se dibuja con este lote (`colorOffset` en 0..1 por canal,
 * puede ser negativo). Todas las piezas y accesorios de los actores usan `CxSprite`, para que un
 * actor sea un solo lote aunque mezcle piezas con y sin suma. Depende de `_gpuData` de Pixi 8.21
 * (versión fijada): el lote se elige con `batcherName` del `BatchableSprite`, que el `SpritePipe`
 * crea siempre con `"default"`.
 */

import {
  Batcher,
  type BatcherOptions,
  Buffer,
  BufferUsage,
  colorBitGl,
  compileHighShaderGlProgram,
  type DefaultBatchableMeshElement,
  type DefaultBatchableQuadElement,
  ExtensionType,
  extensions,
  Geometry,
  generateTextureBatchBitGl,
  getBatchSamplersUniformGroup,
  roundPixelsBitGl,
  Shader,
  Sprite,
  type SpriteOptions,
  type Texture,
} from "pixi.js";

export const CX_BATCHER = "dc-cx";
/** x, y, u, v, color, textureIdAndRound, offR, offG, offB. */
const VERTEX_SIZE = 9;

class CxGeometry extends Geometry {
  constructor() {
    const attributeBuffer = new Buffer({
      data: new Float32Array(1),
      label: "dc-cx-attributes",
      usage: BufferUsage.VERTEX | BufferUsage.COPY_DST,
      shrinkToFit: false,
    });
    const indexBuffer = new Buffer({
      data: new Uint32Array(1),
      label: "dc-cx-indices",
      usage: BufferUsage.INDEX | BufferUsage.COPY_DST,
      shrinkToFit: false,
    });
    const stride = VERTEX_SIZE * 4;
    super({
      attributes: {
        aPosition: {
          buffer: attributeBuffer,
          format: "float32x2",
          stride,
          offset: 0,
        },
        aUV: {
          buffer: attributeBuffer,
          format: "float32x2",
          stride,
          offset: 8,
        },
        aColor: {
          buffer: attributeBuffer,
          format: "unorm8x4",
          stride,
          offset: 16,
        },
        aTextureIdAndRound: {
          buffer: attributeBuffer,
          format: "uint16x2",
          stride,
          offset: 20,
        },
        aColorOffset: {
          buffer: attributeBuffer,
          format: "float32x3",
          stride,
          offset: 24,
        },
      },
      indexBuffer,
    });
  }
}

const colorOffsetBitGl = {
  name: "dc-color-offset-bit",
  vertex: {
    header: /* glsl */ `
      in vec3 aColorOffset;
      out vec3 vColorOffset;
    `,
    main: /* glsl */ `
      vColorOffset = aColorOffset;
    `,
  },
  fragment: {
    header: /* glsl */ `
      in vec3 vColorOffset;
    `,
    end: /* glsl */ `
      finalColor.rgb = clamp(finalColor.rgb + vColorOffset * finalColor.a, 0.0, finalColor.a);
    `,
  },
};

const shaders = new Map<number, Shader>();

function cxShader(maxTextures: number): Shader {
  let shader = shaders.get(maxTextures);
  if (shader === undefined) {
    const glProgram = compileHighShaderGlProgram({
      name: "dc-cx-batch",
      bits: [
        colorBitGl,
        generateTextureBatchBitGl(maxTextures),
        roundPixelsBitGl,
        colorOffsetBitGl,
      ],
    });
    shader = new Shader({
      glProgram,
      resources: { batchSamplers: getBatchSamplersUniformGroup(maxTextures) },
    });
    shaders.set(maxTextures, shader);
  }
  return shader;
}

const NO_OFFSET: readonly [number, number, number] = [0, 0, 0];

function offsetOf(element: { renderable?: unknown }): readonly number[] {
  const r = element.renderable;
  return r instanceof CxSprite ? r.colorOffset : NO_OFFSET;
}

export class CxBatcher extends Batcher {
  static extension = { type: [ExtensionType.Batcher], name: CX_BATCHER };
  name = CX_BATCHER;
  protected vertexSize = VERTEX_SIZE;
  geometry = new CxGeometry();
  shader: Shader;

  constructor(options: BatcherOptions) {
    super(options);
    this.shader = cxShader(options.maxTextures ?? 16);
  }

  packAttributes(
    element: DefaultBatchableMeshElement,
    f32: Float32Array,
    u32: Uint32Array,
    index: number,
    textureId: number,
  ): void {
    const idRound = (textureId << 16) | (element.roundPixels & 0xffff);
    const { a, b, c, d, tx, ty } = element.transform;
    const { positions, uvs } = element;
    const argb = element.color;
    const [or = 0, og = 0, ob = 0] = offsetOf(
      element as { renderable?: unknown },
    );
    const end = element.attributeOffset + element.attributeSize;
    for (let i = element.attributeOffset; i < end; i++) {
      const x = positions[i * 2] ?? 0;
      const y = positions[i * 2 + 1] ?? 0;
      f32[index++] = a * x + c * y + tx;
      f32[index++] = d * y + b * x + ty;
      f32[index++] = uvs[i * 2] ?? 0;
      f32[index++] = uvs[i * 2 + 1] ?? 0;
      u32[index++] = argb;
      u32[index++] = idRound;
      f32[index++] = or;
      f32[index++] = og;
      f32[index++] = ob;
    }
  }

  packQuadAttributes(
    element: DefaultBatchableQuadElement,
    f32: Float32Array,
    u32: Uint32Array,
    index: number,
    textureId: number,
  ): void {
    const texture: Texture = element.texture;
    const { a, b, c, d, tx, ty } = element.transform;
    const bounds = element.bounds;
    const w0 = bounds.maxX;
    const w1 = bounds.minX;
    const h0 = bounds.maxY;
    const h1 = bounds.minY;
    const uvs = texture.uvs;
    const argb = element.color;
    const idRound = (textureId << 16) | (element.roundPixels & 0xffff);
    const [or = 0, og = 0, ob = 0] = offsetOf(
      element as { renderable?: unknown },
    );
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [w1, h1, uvs.x0, uvs.y0],
      [w0, h1, uvs.x1, uvs.y1],
      [w0, h0, uvs.x2, uvs.y2],
      [w1, h0, uvs.x3, uvs.y3],
    ];
    for (const [x, y, u, v] of corners) {
      f32[index++] = a * x + c * y + tx;
      f32[index++] = d * y + b * x + ty;
      f32[index++] = u;
      f32[index++] = v;
      u32[index++] = argb;
      u32[index++] = idRound;
      f32[index++] = or;
      f32[index++] = og;
      f32[index++] = ob;
    }
  }
}

extensions.add(CxBatcher);

/** `Sprite` que se dibuja con `CxBatcher`; `colorOffset` = suma RGB de Flash en 0..1 (`add / 255`). */
export class CxSprite extends Sprite {
  /** Suma RGB por canal; 0 = sin suma. Cambiarla exige `markOffsetChanged()`. */
  readonly colorOffset: [number, number, number] = [0, 0, 0];

  constructor(options?: SpriteOptions | Texture) {
    super(options);
    // El `SpritePipe` crea el `BatchableSprite` con `"default"`: se cambia al guardarlo.
    const self = this as unknown as { _gpuData: Record<number, unknown> };
    self._gpuData = new Proxy(self._gpuData, {
      set(target, key, value: unknown) {
        if (
          typeof value === "object" &&
          value !== null &&
          "batcherName" in value
        ) {
          (value as { batcherName: string }).batcherName = CX_BATCHER;
        }
        return Reflect.set(target, key, value);
      },
    });
  }

  /** Fija la suma RGB (0..1 por canal) y pide que se vuelvan a empaquetar los vértices. */
  setColorOffset(r: number, g: number, b: number): void {
    const o = this.colorOffset;
    if (o[0] === r && o[1] === g && o[2] === b) return;
    o[0] = r;
    o[1] = g;
    o[2] = b;
    // Vuelve a empaquetar sus vértices (como un cambio de tinte).
    this.onViewUpdate();
  }
}
