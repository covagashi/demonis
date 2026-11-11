import type { HeroesSnapshot, SessionState } from "@dc/game-core";
import type { ActorAnimEvent } from "@dc/world";
import { describe, expect, it } from "vitest";

import {
  type AudioBridgeDeps,
  type BridgeSession,
  createAudioBridge,
} from "../../src/renderer/audio/bridge";
import {
  type AudioSettings,
  DEFAULT_AUDIO_SETTINGS,
} from "../../src/renderer/audio/types";

function fakeSession(id: string, character = 7) {
  let state = {
    sessionId: id,
    map: { musicId: 3, ambianceId: 1, cells: [] },
    fight: null,
    world: { gameBegin: null },
    character: { id: character },
  } as unknown as SessionState;
  const listeners = new Set<() => void>();
  const session: BridgeSession = {
    getState: () => state,
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
  return {
    session,
    set(next: Partial<SessionState>) {
      state = { ...state, ...next } as SessionState;
      for (const cb of [...listeners]) cb();
    },
  };
}

function turn(serial: number, actorId: number): Partial<SessionState> {
  return {
    fight: { turnSerial: serial, turn: { actorId } },
  } as unknown as Partial<SessionState>;
}

function setup() {
  const calls: string[] = [];
  let settingsCb: ((a: AudioSettings) => void) | null = null;
  let heroesCb: () => void = () => undefined;
  let animCb: (e: ActorAnimEvent) => void = () => undefined;
  let activeId: string | null = null;
  const s1 = fakeSession("h1");
  const regListeners = new Set<() => void>();
  const deps: AudioBridgeDeps = {
    audio: {
      playSfx: async (s, n) => {
        calls.push(`sfx:${s}:${n}`);
        return true;
      },
      playUi: async (n) => {
        calls.push(`ui:${n}`);
        return true;
      },
      setMap: (s, m) => calls.push(`map:${s}:${m.musicId}:${m.ambianceId}`),
      setSessions: (i) => calls.push(`sessions:${i.primaryId}:${i.activeId}`),
      applySettings: (a) => calls.push(`settings:${a.master}`),
    },
    subscribeSettingsAudio: (cb) => {
      settingsCb = cb;
      cb(DEFAULT_AUDIO_SETTINGS);
      return () => undefined;
    },
    getHeroesSnapshot: () => ({ activeId }) as unknown as HeroesSnapshot,
    subscribeHeroes: (cb) => {
      heroesCb = cb;
      return () => undefined;
    },
    worldView: {
      onActorAnimEvent: (cb) => {
        animCb = cb;
        return () => undefined;
      },
    },
    sessions: {
      ids: () => ["h1"],
      get: () => s1.session,
      subscribe: (cb) => {
        regListeners.add(cb);
        return () => regListeners.delete(cb);
      },
    },
  };
  const bridge = createAudioBridge(deps);
  return {
    bridge,
    calls,
    s1,
    settings: (a: Partial<AudioSettings>) =>
      settingsCb?.({ ...DEFAULT_AUDIO_SETTINGS, ...a }),
    heroes: (id: string) => {
      activeId = id;
      heroesCb();
    },
    anim: (e: ActorAnimEvent) => animCb(e),
  };
}

describe("bridge", () => {
  it("turn start sound respects setting", () => {
    const t = setup();
    t.s1.set(turn(1, 7));
    expect(t.calls).toContain("ui:TURN_START");
    t.calls.length = 0;
    t.s1.set(turn(2, 99));
    expect(t.calls.filter((c) => c.startsWith("ui:"))).toHaveLength(0);
    t.settings({ turnStartSound: false });
    t.s1.set(turn(3, 7));
    expect(t.calls.filter((c) => c.startsWith("ui:"))).toHaveLength(0);
    t.settings({ turnStartSound: true });
    t.s1.set(turn(4, 7));
    expect(t.calls.filter((c) => c === "ui:TURN_START")).toHaveLength(1);
  });

  it("forwards maps, sessions, settings and sprite sounds of the visible session", () => {
    const t = setup();
    expect(t.calls).toContain("map:h1:3:1");
    expect(t.calls).toContain("sessions:h1:h1");
    t.heroes("h2");
    expect(t.calls).toContain("sessions:h1:h2");
    t.anim({ actorId: 1, anim: "hit", type: "sound", soundId: "hit_defaut" });
    t.anim({ actorId: 1, anim: "hit", type: "end" });
    expect(t.calls.filter((c) => c.startsWith("sfx:"))).toEqual([
      "sfx:h2:hit_defaut",
    ]);
    t.settings({ master: 10 });
    expect(t.calls).toContain("settings:10");
    t.s1.set({ map: { musicId: 3, ambianceId: 1, cells: [] } } as never);
    expect(t.calls.filter((c) => c.startsWith("map:"))).toHaveLength(1);
    t.bridge.dispose();
  });
});
