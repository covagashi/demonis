/**
 * Reloj de las sesiones sobre un Web Worker (sprint 38, T4). Con la pestaña (o la ventana) en
 * segundo plano, los navegadores agrupan los `setTimeout` de la página cada segundo y, pasados
 * unos minutos, cada minuto (Chrome, «intensive throttling»); Electron hace lo mismo con
 * `backgroundThrottling`. Los `GKK`, el `Gt` diferido y los reintentos van por el `Clock` de la
 * sesión (`movement/scheduler.ts`): un héroe en una pestaña oculta los mandaría con hasta un
 * minuto de retraso. Los temporizadores de un worker no se recortan así, y sus mensajes llegan a
 * la página aunque esté oculta.
 *
 * `now()` sigue siendo `Date.now()`. Si no se puede crear el worker (CSP, entorno sin `Worker`),
 * se usa `systemClock`.
 */

import { type Clock, systemClock, type TimerHandle } from "@dc/game-core";

/** El código del worker: un `setTimeout` por petición, cancelable. */
const WORKER_SOURCE = `
const timers = new Map();
onmessage = (e) => {
  const m = e.data;
  if (m.op === "set") {
    timers.set(m.id, setTimeout(() => { timers.delete(m.id); postMessage(m.id); }, m.ms));
  } else if (m.op === "clear") {
    clearTimeout(timers.get(m.id));
    timers.delete(m.id);
  }
};
`;

/** Lo que se usa de un `Worker`. */
export interface TimerWorker {
  postMessage(
    message:
      | { op: "set"; id: number; ms: number }
      | { op: "clear"; id: number },
  ): void;
  onmessage: ((e: { data: unknown }) => void) | null;
}

export function createWorkerClock(worker: TimerWorker): Clock {
  let next = 1;
  const pending = new Map<number, () => void>();
  worker.onmessage = (e) => {
    const id = e.data;
    if (typeof id !== "number") return;
    const fn = pending.get(id);
    if (fn === undefined) return;
    pending.delete(id);
    try {
      fn();
    } catch (err) {
      // Como `systemClock`: una excepción de `fn` no rompe el reloj.
      console.error(
        "workerClock: timer threw",
        err instanceof Error ? err.name : typeof err,
      );
    }
  };
  return Object.freeze({
    now: (): number => Date.now(),
    setTimeout(fn: () => void, ms: number): TimerHandle {
      const id = next++;
      pending.set(id, fn);
      worker.postMessage({ op: "set", id, ms: Math.max(0, ms) });
      return Object.freeze({ id });
    },
    clearTimeout(h: TimerHandle): void {
      if (!pending.delete(h.id)) return;
      worker.postMessage({ op: "clear", id: h.id });
    },
  });
}

/** El reloj de las sesiones del renderer: sobre un worker `blob:` si se puede. */
export function sessionTimerClock(): Clock {
  try {
    if (typeof Worker === "undefined" || typeof Blob === "undefined")
      return systemClock;
    const url = URL.createObjectURL(
      new Blob([WORKER_SOURCE], { type: "text/javascript" }),
    );
    const worker = new Worker(url);
    return createWorkerClock(worker as unknown as TimerWorker);
  } catch {
    return systemClock;
  }
}
