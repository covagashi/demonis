import { describe, expect, it, vi } from "vitest";

import {
  createWorkerClock,
  type TimerWorker,
} from "../../src/renderer/session/workerClock";

/** Worker falso: guarda las peticiones y deja disparar los temporizadores a mano. */
function fakeWorker() {
  const timers = new Map<number, number>();
  const worker: TimerWorker & { fire(id: number): void } = {
    onmessage: null,
    postMessage(m) {
      if (m.op === "set") timers.set(m.id, m.ms);
      else timers.delete(m.id);
    },
    fire(id) {
      timers.delete(id);
      worker.onmessage?.({ data: id });
    },
  };
  return { worker, timers };
}

describe("workerClock", () => {
  it("runs a timer when the worker answers and only once", () => {
    const { worker, timers } = fakeWorker();
    const clock = createWorkerClock(worker);
    const fn = vi.fn();
    const h = clock.setTimeout(fn, 250);
    expect(timers.get(h.id)).toBe(250);
    worker.fire(h.id);
    worker.onmessage?.({ data: h.id });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("clears pending timers and ignores late answers", () => {
    const { worker, timers } = fakeWorker();
    const clock = createWorkerClock(worker);
    const fn = vi.fn();
    const h = clock.setTimeout(fn, 10);
    clock.clearTimeout(h);
    expect(timers.has(h.id)).toBe(false);
    worker.onmessage?.({ data: h.id });
    expect(fn).not.toHaveBeenCalled();
  });

  it("clamps negative delays and survives a throwing timer", () => {
    const { worker, timers } = fakeWorker();
    const clock = createWorkerClock(worker);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const a = clock.setTimeout(() => {
      throw new Error("boom");
    }, -5);
    const ok = vi.fn();
    const b = clock.setTimeout(ok, 0);
    expect(timers.get(a.id)).toBe(0);
    worker.fire(a.id);
    worker.fire(b.id);
    expect(ok).toHaveBeenCalled();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
    expect(Math.abs(clock.now() - Date.now())).toBeLessThan(50);
  });
});
