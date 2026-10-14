import { describe, expect, it, vi } from "vitest";

import { createFakeClock } from "../../src/clock";
import {
  createConnectQueue,
  createConnectQueueRegistry,
} from "../../src/transport/connectQueue";

const SPACING = 750;

function setup() {
  const clock = createFakeClock(0);
  const queue = createConnectQueue({ clock, spacingMs: SPACING });
  const starts: Array<[string, number]> = [];
  const task = (name: string) => () => {
    starts.push([name, clock.now()]);
  };
  return { clock, queue, starts, task };
}

describe("connect queue", () => {
  it("connect queue: three tasks at t=0 start at 0, 750, 1500", () => {
    const { clock, queue, starts, task } = setup();
    queue.enqueue(task("a"));
    queue.enqueue(task("b"));
    queue.enqueue(task("c"));
    // La primera se ejecuta dentro de enqueue, sin esperar.
    expect(starts).toEqual([["a", 0]]);
    clock.advance(749);
    expect(starts).toEqual([["a", 0]]);
    clock.advance(1);
    expect(starts).toEqual([
      ["a", 0],
      ["b", 750],
    ]);
    clock.advance(750);
    expect(starts).toEqual([
      ["a", 0],
      ["b", 750],
      ["c", 1500],
    ]);
    expect(clock.pending()).toBe(0);
  });

  it("connect queue: task enqueued at 1600 after three starts runs at 2250", () => {
    const { clock, queue, starts, task } = setup();
    queue.enqueue(task("a"));
    queue.enqueue(task("b"));
    queue.enqueue(task("c"));
    clock.advance(1600);
    expect(starts.map(([, t]) => t)).toEqual([0, 750, 1500]);
    queue.enqueue(task("d"));
    expect(starts).toHaveLength(3);
    clock.advance(649);
    expect(starts).toHaveLength(3);
    clock.advance(1);
    expect(starts[3]).toEqual(["d", 2250]);
  });

  it("connect queue: task enqueued at 5000 on an idle queue runs immediately", () => {
    const { clock, queue, starts, task } = setup();
    queue.enqueue(task("a"));
    clock.advance(5000);
    queue.enqueue(task("b"));
    expect(starts).toEqual([
      ["a", 0],
      ["b", 5000],
    ]);
    expect(clock.pending()).toBe(0);
  });

  it("connect queue: cancelling the second of three moves the third to 750", () => {
    const { clock, queue, starts, task } = setup();
    queue.enqueue(task("a"));
    const cancelB = queue.enqueue(task("b"));
    queue.enqueue(task("c"));
    expect(cancelB()).toBe(true);
    expect(cancelB()).toBe(false);
    clock.advance(10_000);
    expect(starts).toEqual([
      ["a", 0],
      ["c", 750],
    ]);
  });

  it("connect queue: cancel after start returns false", () => {
    const { clock, queue, starts, task } = setup();
    const cancelA = queue.enqueue(task("a"));
    expect(cancelA()).toBe(false);
    const cancelB = queue.enqueue(task("b"));
    clock.advance(750);
    expect(starts).toHaveLength(2);
    expect(cancelB()).toBe(false);
  });

  it("connect queue: different keys do not wait for each other", () => {
    const clock = createFakeClock(0);
    const registry = createConnectQueueRegistry({ clock, spacingMs: SPACING });
    const starts: Array<[string, number]> = [];
    registry.get("127.0.0.1:1135").enqueue(() => starts.push(["login", 0]));
    registry.get("127.0.0.1:15555").enqueue(() => starts.push(["game", 0]));
    expect(starts).toHaveLength(2);
    expect(registry.get("127.0.0.1:1135")).toBe(registry.get("127.0.0.1:1135"));
    expect(registry.get("127.0.0.1:1135")).not.toBe(
      registry.get("127.0.0.1:15555"),
    );
    // Cada cola mantiene su propio espaciado.
    let second = -1;
    registry.get("127.0.0.1:1135").enqueue(() => {
      second = clock.now();
    });
    expect(second).toBe(-1);
    clock.advance(750);
    expect(second).toBe(750);
  });

  it("connect queue: a throwing task does not stop the queue", () => {
    const { clock, queue, starts, task } = setup();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      queue.enqueue(() => {
        throw new Error("boom");
      });
      queue.enqueue(() => {
        throw new Error("boom2");
      });
      queue.enqueue(task("c"));
      clock.advance(1500);
      expect(starts).toEqual([["c", 1500]]);
      expect(err).toHaveBeenCalledTimes(2);
    } finally {
      err.mockRestore();
    }
  });
});
