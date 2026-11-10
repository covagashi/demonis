import { describe, expect, expectTypeOf, it } from "vitest";

import type { DcBridge, StoreKey } from "../src/contract/api";
import {
  isStoreKey,
  MAX_STORE_VALUE_BYTES,
  MAX_TITLE_LENGTH,
  STORE_KEYS,
} from "../src/contract/limits";

describe("contrato del puente (C2)", () => {
  it("límites y forma de DcBridge", () => {
    expect(MAX_STORE_VALUE_BYTES).toBe(1_048_576);
    expect(MAX_TITLE_LENGTH).toBe(200);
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
      | "telemetry"
      | "kofiUrl"
      | "build"
      | "updates"
      | "register"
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
      "ui.movableBar": true,
    };
    expect([...STORE_KEYS].sort()).toEqual(Object.keys(all).sort());
    for (const k of STORE_KEYS) expect(isStoreKey(k)).toBe(true);
    expect(isStoreKey("secrets")).toBe(false);
    expect(isStoreKey(1)).toBe(false);
  });
});
