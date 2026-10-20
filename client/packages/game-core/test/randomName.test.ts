import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { reduce } from "../src/reduce";
import { createAccountState, createInitialState } from "../src/state/initial";

describe("randomName", () => {
  it("reduce: APK stores the random name in charPick", () => {
    const state = {
      ...createInitialState("h1"),
      phase: "charPick" as const,
      account: createAccountState("dctest1", "es", {
        serverId: null,
        characterId: null,
      }),
    };
    // Línea real del Docker (GameClient.java:1862-1868).
    const next = reduce(
      state,
      parseServer("APKLasricda", DEFAULT_PARSE_CONTEXT),
      0,
    );
    expect(next.account?.randomName).toBe("Lasricda");
  });
});
