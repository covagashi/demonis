import type { AudioEntry, AudioIndex } from "./types";

export interface ResolvedSound extends AudioEntry {
  id: number;
}

/**
 * Resuelve un sonido por id o por nombre (`hit_defaut` pasa a `HIT_DEFAUT`, A §8.2).
 * `null` si no existe o no tiene fichero (`missing`): el llamador lo cuenta en
 * `audioStats.unknown`.
 */
export function resolveSound(
  nameOrId: string | number,
  index: AudioIndex,
): ResolvedSound | null {
  const raw = typeof nameOrId === "string" ? nameOrId.trim() : nameOrId;
  let id: number | undefined;
  if (typeof raw === "number") id = raw;
  else if (/^\d+$/.test(raw)) id = Number(raw);
  else if (Object.hasOwn(index.effectNames, raw.toUpperCase()))
    id = index.effectNames[raw.toUpperCase()];
  if (id === undefined || !Number.isInteger(id)) return null;
  if (index.missing.includes(id)) return null;
  const entry = Object.hasOwn(index.effects, String(id))
    ? index.effects[String(id)]
    : undefined;
  if (entry === undefined) return null;
  return { id, file: entry.file, volume: entry.volume, loop: entry.loop };
}
