import type {
  LinkStatus,
  SessionId,
  TransportOpenErrorCode,
} from "@dc/game-core/transport";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { DcBridge, StoreKey } from "../src/preload/api";
import {
  ASSETS_BASE_URL,
  IPC,
  isProfileKey,
  isStoreKey,
  isValidLine,
  MAX_SECRET_LENGTH,
  MAX_STORE_VALUE_BYTES,
  MAX_TITLE_LENGTH,
  type NetEvent,
  type OpenResult,
  PROFILE_KEY_RE,
  STORE_KEYS,
} from "../src/shared/ipc";

describe("ipc contract", () => {
  it("ipc contract: channels, payloads and validators", () => {
    expect(Object.isFrozen(IPC)).toBe(true);
    const channels = Object.values(IPC);
    expect(new Set(channels).size).toBe(channels.length);
    for (const ch of channels) {
      expect(ch).toMatch(
        /^dc:(net|store|secrets|window|assets|updates|import):[a-zA-Z]+$/,
      );
    }
    expect(IPC.netEvents).toBe("dc:net:events");
    expect(ASSETS_BASE_URL).toBe("dca://assets/");
    expect(MAX_SECRET_LENGTH).toBe(4096);
    expect(MAX_STORE_VALUE_BYTES).toBe(1_048_576);
    expect(MAX_TITLE_LENGTH).toBe(200);
    expect(PROFILE_KEY_RE.source).toBe("^[a-z0-9][a-z0-9-]{0,63}$");
    // Los validadores de C1 llegan al preload por shared/ipc.
    expect(isValidLine("Af")).toBe(true);

    expectTypeOf<OpenResult>().toEqualTypeOf<
      { ok: true } | { ok: false; code: TransportOpenErrorCode }
    >();
    expectTypeOf<NetEvent>().toEqualTypeOf<
      | { type: "lines"; sessionId: SessionId; lines: string[] }
      | {
          type: "status";
          sessionId: SessionId;
          status: LinkStatus;
          detail?: string;
        }
    >();
    expectTypeOf<
      DcBridge["window"]["isFocused"]
    >().returns.toEqualTypeOf<boolean>();
    expectTypeOf<keyof DcBridge>().toEqualTypeOf<
      | "version"
      | "net"
      | "store"
      | "secrets"
      | "window"
      | "assetsBaseUrl"
      | "updates"
      | "assets"
      | "importer"
      | "telemetry"
      | "kofiUrl"
    >();
  });

  it("STORE_KEYS lists every StoreKey", () => {
    expectTypeOf<(typeof STORE_KEYS)[number]>().toEqualTypeOf<StoreKey>();
    const all: Record<StoreKey, true> = {
      settings: true,
      "heroes.roster": true,
      "heroes.controls": true,
      "heroes.preferences": true,
      "ui.layout": true,
      "demonis.achievements": true,
    };
    expect([...STORE_KEYS].sort()).toEqual(Object.keys(all).sort());
    for (const k of STORE_KEYS) expect(isStoreKey(k)).toBe(true);
    expect(isStoreKey("secrets")).toBe(false);
    expect(isStoreKey(1)).toBe(false);
  });

  it("isProfileKey follows PROFILE_KEY_RE", () => {
    expect(isProfileKey("dctest1")).toBe(true);
    expect(isProfileKey("a")).toBe(true);
    expect(isProfileKey(`a${"-".repeat(63)}`)).toBe(true);
    for (const bad of ["", "-a", "A1", "a_b", `a${"b".repeat(64)}`, 1]) {
      expect(isProfileKey(bad), String(bad)).toBe(false);
    }
  });
});
