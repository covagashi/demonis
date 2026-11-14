/**
 * Tablas de colocaciones y poses (sprint 57, T3). Una meta grande trae 150 000 colocaciones: el
 * worker las empaqueta en arrays tipados (se transfieren sin copia) y el hilo principal decodifica
 * cada una la primera vez que se pide, así que solo paga las de las animaciones que se dibujan.
 */

import type {
  PartsSpriteMeta,
  Place,
  PlaceTable,
  PoseIndices,
  PoseTable,
  SpriteMeta,
} from "./spriteTypes";

const STRING_KEYS = ["d", "part", "sub", "name"] as const;
const NUMBER_KEYS = ["m", "cx", "clip", "blend", "mf", "ml", "i"] as const;
const KNOWN_KEYS: ReadonlySet<string> = new Set([
  ...STRING_KEYS,
  ...NUMBER_KEYS,
]);

/** Colocaciones empaquetadas: textos por diccionario (`-1` = sin clave), números con `NaN`. */
export interface PackedPlaces {
  length: number;
  strings: string[];
  text: Int32Array<ArrayBuffer>;
  numbers: Float64Array<ArrayBuffer>;
  /** Claves poco frecuentes (`zone`, `zoneSource`) por índice de colocación. */
  extra: Record<number, Record<string, unknown>>;
}
/** Poses en un solo array: la pose `p` es `flat[offsets[p] .. offsets[p + 1]]`. */
export interface PackedPoses {
  flat: Int32Array<ArrayBuffer>;
  offsets: Int32Array<ArrayBuffer>;
}

class ArrayPlaceTable implements PlaceTable {
  constructor(readonly items: readonly Place[]) {}
  get length(): number {
    return this.items.length;
  }
  get(index: number): Place | undefined {
    return this.items[index];
  }
}

class ArrayPoseTable implements PoseTable {
  constructor(readonly items: readonly (readonly number[])[]) {}
  get length(): number {
    return this.items.length;
  }
  get(index: number): PoseIndices | undefined {
    return this.items[index];
  }
}

class PackedPlaceTable implements PlaceTable {
  private readonly cache: (Place | undefined)[] = [];
  constructor(private readonly packed: PackedPlaces) {}
  get length(): number {
    return this.packed.length;
  }
  get(index: number): Place | undefined {
    const hit = this.cache[index];
    if (hit !== undefined) return hit;
    if (!Number.isInteger(index) || index < 0 || index >= this.packed.length) {
      return undefined;
    }
    const { strings, text, numbers, extra } = this.packed;
    const out: Record<string, unknown> = {};
    STRING_KEYS.forEach((key, k) => {
      const at = text[index * STRING_KEYS.length + k] ?? -1;
      if (at >= 0) out[key] = strings[at];
    });
    NUMBER_KEYS.forEach((key, k) => {
      const value = numbers[index * NUMBER_KEYS.length + k] ?? Number.NaN;
      if (!Number.isNaN(value)) out[key] = value;
    });
    const more = extra[index];
    if (more !== undefined) Object.assign(out, more);
    const place = out as unknown as Place;
    this.cache[index] = place;
    return place;
  }
}

class PackedPoseTable implements PoseTable {
  private readonly cache: (Int32Array | undefined)[] = [];
  constructor(private readonly packed: PackedPoses) {}
  get length(): number {
    return this.packed.offsets.length - 1;
  }
  get(index: number): PoseIndices | undefined {
    const hit = this.cache[index];
    if (hit !== undefined) return hit;
    if (!Number.isInteger(index) || index < 0 || index >= this.length) {
      return undefined;
    }
    const { flat, offsets } = this.packed;
    const pose = flat.subarray(offsets[index], offsets[index + 1]);
    this.cache[index] = pose;
    return pose;
  }
}

export function placeTableOf(items: readonly Place[]): PlaceTable {
  return new ArrayPlaceTable(items);
}

export function poseTableOf(items: readonly (readonly number[])[]): PoseTable {
  return new ArrayPoseTable(items);
}

function packPlaces(items: readonly Place[]): PackedPlaces {
  const strings: string[] = [];
  const ids = new Map<string, number>();
  const text = new Int32Array(items.length * STRING_KEYS.length).fill(-1);
  const numbers = new Float64Array(items.length * NUMBER_KEYS.length).fill(
    Number.NaN,
  );
  const extra: Record<number, Record<string, unknown>> = {};
  items.forEach((place, i) => {
    const record = place as unknown as Record<string, unknown>;
    STRING_KEYS.forEach((key, k) => {
      const value = record[key];
      if (typeof value !== "string") return;
      let id = ids.get(value);
      if (id === undefined) {
        id = strings.length;
        strings.push(value);
        ids.set(value, id);
      }
      text[i * STRING_KEYS.length + k] = id;
    });
    NUMBER_KEYS.forEach((key, k) => {
      const value = record[key];
      if (typeof value === "number")
        numbers[i * NUMBER_KEYS.length + k] = value;
    });
    for (const [key, value] of Object.entries(record)) {
      // Lo que no cabe en las columnas (otro tipo o clave rara) va aparte, tal cual.
      const fits =
        KNOWN_KEYS.has(key) &&
        (STRING_KEYS.includes(key as never)
          ? typeof value === "string"
          : typeof value === "number");
      if (fits) continue;
      const more = extra[i] ?? {};
      more[key] = value;
      extra[i] = more;
    }
  });
  return { length: items.length, strings, text, numbers, extra };
}

function packPoses(items: readonly (readonly number[])[]): PackedPoses {
  const offsets = new Int32Array(items.length + 1);
  let total = 0;
  items.forEach((pose, p) => {
    total += pose.length;
    offsets[p + 1] = total;
  });
  const flat = new Int32Array(total);
  items.forEach((pose, p) => {
    flat.set(pose, offsets[p]);
  });
  return { flat, offsets };
}

/** Meta lista para `postMessage`: tablas empaquetadas y la lista de buffers que se transfieren. */
export type WireSpriteMeta =
  | Exclude<SpriteMeta, PartsSpriteMeta>
  | (Omit<PartsSpriteMeta, "places" | "poses"> & {
      places: PackedPlaces;
      poses: PackedPoses;
    });

export function packSpriteMeta(meta: SpriteMeta): {
  wire: WireSpriteMeta;
  transfer: ArrayBuffer[];
} {
  if (meta.mode === "baked") return { wire: meta, transfer: [] };
  const places =
    meta.places instanceof ArrayPlaceTable
      ? meta.places.items
      : Array.from({ length: meta.places.length }, (_, i) =>
          meta.places.get(i),
        ).filter((p): p is Place => p !== undefined);
  const poses =
    meta.poses instanceof ArrayPoseTable
      ? meta.poses.items
      : Array.from({ length: meta.poses.length }, (_, i) => [
          ...(meta.poses.get(i) ?? []),
        ]);
  const packedPlaces = packPlaces(places);
  const packedPoses = packPoses(poses);
  return {
    wire: { ...meta, places: packedPlaces, poses: packedPoses },
    transfer: [
      meta.mats.buffer as ArrayBuffer,
      packedPlaces.text.buffer,
      packedPlaces.numbers.buffer,
      packedPoses.flat.buffer,
      packedPoses.offsets.buffer,
    ],
  };
}

export function unpackSpriteMeta(wire: WireSpriteMeta): SpriteMeta {
  if (wire.mode === "baked") return wire;
  return {
    ...wire,
    places: new PackedPlaceTable(wire.places),
    poses: new PackedPoseTable(wire.poses),
  };
}
