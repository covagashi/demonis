/**
 * Reloj inyectado (C4, ampliación del sprint 03). Ningún reducer ni transporte llama a
 * `Date.now()` ni a los temporizadores globales: reciben un `Clock`. En tests se usa
 * `createFakeClock`, que hace deterministas las colas antiflood, la réplica y la sesión.
 *
 * Contrato fijado en T1; implementaciones de T2 (sprint 03).
 */

/** Asa opaca de un temporizador. Solo sirve para `clearTimeout` del mismo reloj. */
export type TimerHandle = { readonly id: number };

export interface Clock {
  /** Milisegundos (época Unix en `systemClock`; tiempo virtual en `createFakeClock`). */
  now(): number;
  /** Programa `fn` dentro de `max(0, ms)` ms. Una excepción de `fn` no rompe el reloj. */
  setTimeout(fn: () => void, ms: number): TimerHandle;
  /** Cancela el temporizador; sin efecto si ya se ejecutó o se canceló. */
  clearTimeout(h: TimerHandle): void;
}

export interface FakeClock extends Clock {
  /**
   * Avanza `ms` ms ejecutando, en orden de vencimiento y después de programación, todos los
   * temporizadores que vencen en ese intervalo (también los programados durante el avance),
   * con `now()` igual al vencimiento de cada uno mientras se ejecuta.
   */
  advance(ms: number): void;
  /**
   * Avanza temporizador a temporizador dejando correr las microtareas entre ellos, hasta que no
   * quede ninguno. Lanza `Error("runUntilIdle: 100000 iterations")` si no termina.
   */
  runUntilIdle(): Promise<void>;
  /** Temporizadores pendientes. */
  pending(): number;
}

const MAX_IDLE_ITERATIONS = 100_000;

/** Reloj real sobre `Date.now`, `setTimeout` y `clearTimeout` globales (sin `node:*`). */
export const systemClock: Clock = Object.freeze({
  now: (): number => Date.now(),
  setTimeout: (fn: () => void, ms: number): TimerHandle => {
    const handle = globalThis.setTimeout(fn, Math.max(0, ms));
    // En Node el id es un objeto `Timeout`; se guarda tal cual dentro del asa.
    return Object.freeze({ id: handle as unknown as number });
  },
  clearTimeout: (h: TimerHandle): void => {
    globalThis.clearTimeout(h.id as unknown as ReturnType<typeof setTimeout>);
  },
});

interface FakeTimer {
  id: number;
  due: number;
  seq: number;
  fn: () => void;
}

/** Reloj virtual para tests; `now()` empieza en `startMs` (0 por defecto). */
export function createFakeClock(startMs = 0): FakeClock {
  let current = startMs;
  let nextId = 1;
  let nextSeq = 0;
  const timers = new Map<number, FakeTimer>();

  function earliest(limit: number): FakeTimer | undefined {
    let best: FakeTimer | undefined;
    for (const t of timers.values()) {
      if (t.due > limit) continue;
      if (
        best === undefined ||
        t.due < best.due ||
        (t.due === best.due && t.seq < best.seq)
      ) {
        best = t;
      }
    }
    return best;
  }

  function advance(ms: number): void {
    const target = current + Math.max(0, ms);
    for (let t = earliest(target); t !== undefined; t = earliest(target)) {
      timers.delete(t.id);
      if (t.due > current) current = t.due;
      try {
        t.fn();
      } catch (err) {
        console.error(
          "fakeClock: timer threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
    current = target;
  }

  return {
    now: () => current,
    setTimeout(fn, ms) {
      const timer: FakeTimer = {
        id: nextId++,
        due: current + Math.max(0, ms),
        seq: nextSeq++,
        fn,
      };
      timers.set(timer.id, timer);
      return { id: timer.id };
    },
    clearTimeout(h) {
      timers.delete(h.id);
    },
    advance,
    async runUntilIdle(): Promise<void> {
      for (let i = 0; i < MAX_IDLE_ITERATIONS; i++) {
        const next = earliest(Number.POSITIVE_INFINITY);
        if (next !== undefined) advance(Math.max(0, next.due - current));
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        if (timers.size === 0) return;
      }
      throw new Error(`runUntilIdle: ${MAX_IDLE_ITERATIONS} iterations`);
    },
    pending: () => timers.size,
  };
}
