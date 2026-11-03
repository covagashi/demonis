/**
 * Petición en vuelo de la ventana Logros (sprint 27, T6). El servidor no confirma las peticiones:
 * contesta con un paquete nuevo, y el reducer crea un objeto nuevo en el trozo de estado que toca.
 * Una petición está «cargando» mientras ese trozo conserve la identidad que tenía al enviarla, y
 * pasa a «error» si pasan `ACHIEVEMENTS_TIMEOUT_MS` sin respuesta (el servidor ignora en silencio
 * los `.succes` pegados, ver `AchievementRuntime.java:208`).
 */

import { useCallback, useEffect, useState } from "react";

export const ACHIEVEMENTS_TIMEOUT_MS = 5000;

interface Pending {
  /** Identidad del trozo de estado al enviar. */
  base: unknown;
}

export interface RequestStatus {
  loading: boolean;
  /** Pasaron 5 s sin respuesta. */
  error: boolean;
  /** Marca una petición nueva sobre el trozo de estado `base` (su valor actual). */
  start: (base: unknown) => void;
}

export function useRequest(
  current: unknown,
  timeoutMs = ACHIEVEMENTS_TIMEOUT_MS,
): RequestStatus {
  const [pending, setPending] = useState<Pending | null>(null);
  const [expired, setExpired] = useState<Pending | null>(null);
  const loading = pending !== null && pending.base === current;
  useEffect(() => {
    if (!loading || pending === null) return;
    const id = setTimeout(() => setExpired(pending), timeoutMs);
    return () => clearTimeout(id);
  }, [loading, pending, timeoutMs]);
  const start = useCallback((base: unknown) => setPending({ base }), []);
  return { loading, error: loading && expired === pending, start };
}
