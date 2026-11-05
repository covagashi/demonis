/**
 * Cola antiflood de conexiones (regla S3 de docs/bridge.md). Una cola FIFO por `host:port`
 * (`endpointKey`), compartida por todo el proceso con `sharedConnectQueues`: entre el inicio de
 * dos intentos consecutivos al mismo destino pasan al menos `spacingMs`.
 *
 * Firmas fijadas en T1; implementación de T2 (sprint 03).
 */

import { type Clock, systemClock, type TimerHandle } from "../clock";
import { CONNECT_SPACING_MS } from "../transport";

export interface ConnectQueue {
  /**
   * Encola `task` (el inicio de un intento de conexión). Devuelve `cancel()`: `true` si la tarea
   * se quitó antes de ejecutarse, `false` si ya había empezado o ya se había cancelado.
   */
  enqueue(task: () => void): () => boolean;
}

interface QueuedTask {
  task: () => void;
}

export function createConnectQueue(opts: {
  clock: Clock;
  spacingMs: number;
}): ConnectQueue {
  const { clock, spacingMs } = opts;
  let lastStart = Number.NEGATIVE_INFINITY;
  const waiting: QueuedTask[] = [];
  let timer: TimerHandle | null = null;

  function run(task: () => void): void {
    lastStart = clock.now();
    try {
      task();
    } catch (err) {
      // Sin contenido de líneas: solo el nombre del error (S11).
      console.error(
        "connectQueue: task threw",
        err instanceof Error ? err.name : typeof err,
      );
    }
  }

  function scheduleHead(): void {
    if (timer !== null) {
      clock.clearTimeout(timer);
      timer = null;
    }
    if (waiting.length === 0) return;
    const delay = Math.max(0, lastStart + spacingMs - clock.now());
    timer = clock.setTimeout(onTimer, delay);
  }

  function onTimer(): void {
    timer = null;
    // Los temporizadores reales pueden saltar unos ms antes (la hora del bucle de eventos va
    // atrasada): si falta algo para cumplir la separación, se espera lo que falte.
    if (waiting.length > 0 && clock.now() < lastStart + spacingMs) {
      scheduleHead();
      return;
    }
    const head = waiting.shift();
    if (head === undefined) return;
    run(head.task);
    // La tarea pudo encolar más y programar ya el temporizador.
    if (timer === null) scheduleHead();
  }

  return {
    enqueue(task) {
      if (waiting.length === 0 && clock.now() >= lastStart + spacingMs) {
        run(task);
        return () => false;
      }
      const entry: QueuedTask = { task };
      waiting.push(entry);
      if (waiting.length === 1 && timer === null) scheduleHead();
      return () => {
        const index = waiting.indexOf(entry);
        if (index === -1) return false;
        waiting.splice(index, 1);
        if (index === 0) scheduleHead();
        return true;
      };
    },
  };
}

export interface ConnectQueueRegistry {
  /** Cola de `key` (`endpointKey(endpoint)`, `"host:port"`); la crea la primera vez. */
  get(key: string): ConnectQueue;
}

export function createConnectQueueRegistry(opts: {
  clock: Clock;
  spacingMs: number;
}): ConnectQueueRegistry {
  const queues = new Map<string, ConnectQueue>();
  return {
    get(key) {
      let queue = queues.get(key);
      if (queue === undefined) {
        queue = createConnectQueue(opts);
        queues.set(key, queue);
      }
      return queue;
    },
  };
}

/**
 * Registro único del proceso (`systemClock`, `CONNECT_SPACING_MS`). Todo `NodeTcpTransport`
 * lo usa por defecto, así dos transportes del mismo proceso no se saltan el antiflood.
 */
export const sharedConnectQueues: ConnectQueueRegistry =
  createConnectQueueRegistry({
    clock: systemClock,
    spacingMs: CONNECT_SPACING_MS,
  });
