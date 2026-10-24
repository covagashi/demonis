import type { Session } from "@dc/game-core";
import { createFakeClock } from "@dc/game-core";
import { describe, expect, it, vi } from "vitest";

const attached: {
  id: string;
  active: boolean | undefined;
  setActive: ReturnType<typeof vi.fn>;
  detach: ReturnType<typeof vi.fn>;
}[] = [];

vi.mock("@dc/game-core", async (importOriginal) => {
  const original = await importOriginal<typeof import("@dc/game-core")>();
  return {
    ...original,
    attachFmSeriesDriver: (
      session: Session,
      _clock: unknown,
      options: { active?: boolean } = {},
    ) => {
      const entry = {
        id: session.id,
        active: options.active,
        setActive: vi.fn(),
        detach: vi.fn(),
      };
      attached.push(entry);
      return { setActive: entry.setActive, detach: entry.detach };
    },
  };
});

const { attachFmDrivers } = await import(
  "../../src/renderer/session/fmDrivers"
);
const { createSessionRegistry } = await import(
  "../../src/renderer/session/registry"
);

function fakeSession(id: string): Session {
  return {
    id,
    subscribe: () => () => {},
    getState: () => null,
  } as unknown as Session;
}

describe("fm drivers", () => {
  it("fm drivers: one per session, active follows the registry, detached on removal", () => {
    const registry = createSessionRegistry();
    registry.add(fakeSession("h1"));
    const stop = attachFmDrivers(registry, createFakeClock());
    expect(attached.map((a) => [a.id, a.active])).toEqual([["h1", true]]);

    registry.add(fakeSession("h2"));
    expect(attached.map((a) => [a.id, a.active])).toEqual([
      ["h1", true],
      ["h2", false],
    ]);

    registry.setActive("h2");
    expect(attached[0]?.setActive).toHaveBeenCalledWith(false);
    expect(attached[1]?.setActive).toHaveBeenCalledWith(true);

    registry.remove("h1");
    expect(attached[0]?.detach).toHaveBeenCalledTimes(1);

    stop();
    expect(attached[1]?.detach).toHaveBeenCalledTimes(1);
  });
});
