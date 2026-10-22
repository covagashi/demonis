import { describe, expect, it } from "vitest";

import {
  type AudioBus,
  type HeroesSnapshot,
  routeAudio,
} from "../../src/heroes";
import type { SessionId } from "../../src/transport";

const snap = (enabled: boolean, activeId: SessionId): HeroesSnapshot => ({
  enabled,
  autoSwitch: false,
  locked: false,
  activeId,
  lastConsultedId: null,
  servingId: null,
  limit: 8,
  queue: [],
  notices: [],
  sessions: [],
});

const route = (sessionId: SessionId, bus: AudioBus) => ({ sessionId, bus });

describe("routeAudio", () => {
  it("music only from primary", () => {
    const s = snap(true, "h2");
    expect(routeAudio(route("h1", "music"), s)).toBe(true);
    expect(routeAudio(route("h2", "music"), s)).toBe(false);
    expect(routeAudio(route("h3", "music"), s)).toBe(false);
  });

  it("sfx only from active", () => {
    const s = snap(true, "h2");
    for (const bus of ["sfx", "ambient"] as const) {
      expect(routeAudio(route("h2", bus), s)).toBe(true);
      expect(routeAudio(route("h1", bus), s)).toBe(false);
      expect(routeAudio(route("h3", bus), s)).toBe(false);
    }
  });

  it("all pass when heroes disabled", () => {
    const s = snap(false, "h1");
    for (const bus of ["music", "sfx", "ambient"] as const) {
      expect(routeAudio(route("h1", bus), s)).toBe(true);
      expect(routeAudio(route("h5", bus), s)).toBe(true);
    }
  });
});
