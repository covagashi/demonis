import { useEffect, useState } from "react";

/** Periodo de refresco de los relojes de pelea (cuenta atrás, turno y anillos). */
export const FIGHT_CLOCK_TICK_MS = 250;

/**
 * Hora de `now` refrescada cada `FIGHT_CLOCK_TICK_MS` mientras `active`; sin actividad no hay
 * temporizador (los tests y las capturas con el reloj congelado no dependen de él).
 */
export function useNow(now: () => number, active: boolean): number {
  const [value, setValue] = useState(() => now());
  useEffect(() => {
    if (!active) return;
    setValue(now());
    const timer = setInterval(() => setValue(now()), FIGHT_CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, [active, now]);
  return active ? value : now();
}
