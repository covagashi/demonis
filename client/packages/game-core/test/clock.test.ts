import { describe, expect, it } from "vitest";

import { createFakeClock, systemClock } from "../src/clock";

describe("fake clock", () => {
  it("fake clock: advance runs timers in due order including nested ones", () => {
    const clock = createFakeClock(100);
    const log: Array<[string, number]> = [];
    clock.setTimeout(() => log.push(["b", clock.now()]), 50);
    clock.setTimeout(() => {
      log.push(["a", clock.now()]);
      // Anidado: vence dentro del mismo avance.
      clock.setTimeout(() => log.push(["nested", clock.now()]), 10);
      // Anidado fuera del avance.
      clock.setTimeout(() => log.push(["late", clock.now()]), 100);
    }, 20);
    clock.setTimeout(() => log.push(["b2", clock.now()]), 50);
    const cancelled = clock.setTimeout(() => log.push(["never", 0]), 5);
    clock.clearTimeout(cancelled);
    expect(clock.pending()).toBe(3);
    clock.advance(60);
    expect(log).toEqual([
      ["a", 120],
      ["nested", 130],
      ["b", 150],
      ["b2", 150],
    ]);
    expect(clock.now()).toBe(160);
    expect(clock.pending()).toBe(1);
    clock.advance(60);
    expect(log.at(-1)).toEqual(["late", 220]);
    expect(clock.now()).toBe(220);
  });

  it("fake clock: runUntilIdle settles promise chains between timers", async () => {
    const clock = createFakeClock(0);
    const log: string[] = [];
    clock.setTimeout(() => {
      log.push(`first@${clock.now()}`);
      void Promise.resolve()
        .then(() => undefined)
        .then(() => {
          log.push(`chain@${clock.now()}`);
          clock.setTimeout(() => log.push(`third@${clock.now()}`), 40);
        });
    }, 100);
    clock.setTimeout(() => log.push(`second@${clock.now()}`), 120);
    await clock.runUntilIdle();
    expect(log).toEqual(["first@100", "chain@100", "second@120", "third@140"]);
    expect(clock.pending()).toBe(0);
  });

  it("fake clock: runUntilIdle gives up after 100000 iterations", async () => {
    const clock = createFakeClock(0);
    const loop = (): void => {
      clock.setTimeout(loop, 1);
    };
    loop();
    await expect(clock.runUntilIdle()).rejects.toThrow(
      "runUntilIdle: 100000 iterations",
    );
  });

  it("fake clock: negative delays run at the current time", () => {
    const clock = createFakeClock(5);
    let at = -1;
    clock.setTimeout(() => {
      at = clock.now();
    }, -10);
    clock.advance(0);
    expect(at).toBe(5);
  });
});

describe("system clock", () => {
  it("system clock: now follows Date.now and timers fire", async () => {
    const before = Date.now();
    const t = systemClock.now();
    expect(t).toBeGreaterThanOrEqual(before);
    let fired = false;
    systemClock.setTimeout(() => {
      fired = true;
    }, 1);
    const cancelled = systemClock.setTimeout(() => {
      throw new Error("cancelled timer ran");
    }, 1);
    systemClock.clearTimeout(cancelled);
    await new Promise((r) => setTimeout(r, 30));
    expect(fired).toBe(true);
  });
});
