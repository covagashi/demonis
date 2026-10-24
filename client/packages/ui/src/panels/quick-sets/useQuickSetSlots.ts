import {
  QUICK_SET_PENDING_MS,
  type QuickSetSlot,
  type SessionState,
  selectQuickSets,
} from "@dc/game-core";
import { useEffect, useMemo, useState } from "react";

/**
 * Los 10 huecos de `selectQuickSets` con el pendiente caducando a los 3 s: un temporizador
 * vuelve a evaluar el selector cuando vence el más antiguo.
 */
export function useQuickSetSlots(
  state: SessionState,
  now: () => number = Date.now,
): QuickSetSlot[] {
  const [tick, setTick] = useState(0);
  const pending = state.inventory.quickSetPending;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tick` fuerza la reevaluación al vencer
  const slots = useMemo(
    () => selectQuickSets(state, now()),
    [state, now, tick],
  );
  useEffect(() => {
    if (pending.size === 0) return;
    const current = now();
    let wait = Number.POSITIVE_INFINITY;
    for (const p of pending.values()) {
      const left = p.at + QUICK_SET_PENDING_MS - current;
      if (left > 0) wait = Math.min(wait, left);
    }
    if (!Number.isFinite(wait)) return;
    const timer = setTimeout(() => setTick((n) => n + 1), wait + 20);
    return () => clearTimeout(timer);
  }, [pending, now]);
  return slots;
}
