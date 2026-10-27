import type { AudioAmbiance } from "./types";

export interface AmbientNoise {
  effectId: number;
  /** Marca de tiempo (ms, la del reloj inyectado) en que debe sonar. */
  at: number;
}

/**
 * Siguiente ruido aleatorio de un ambiente. `rng` devuelve valores en [0, 1) y se inyecta;
 * se consume primero para el retardo y después para el ruido. `null` si no hay ruidos.
 */
export function nextAmbientNoise(
  ambiance: AudioAmbiance,
  rng: () => number,
  now: number,
): AmbientNoise | null {
  if (ambiance.noises.length === 0) return null;
  const delaySec =
    ambiance.minDelaySec +
    rng() * (ambiance.maxDelaySec - ambiance.minDelaySec);
  const effectId = ambiance.noises[
    Math.floor(rng() * ambiance.noises.length)
  ] as number;
  return { effectId, at: now + delaySec * 1000 };
}
