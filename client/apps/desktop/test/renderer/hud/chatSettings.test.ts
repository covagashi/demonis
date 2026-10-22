import { afterEach, describe, expect, it } from "vitest";

import {
  hydrateChatSettings,
  resetChatSettings,
  setChatSettings,
} from "../../../src/renderer/hud/chatSettings";

afterEach(() => resetChatSettings());

function memoryStore(initial: unknown) {
  let blob = initial;
  return {
    get: async () => blob as never,
    set: async (_key: "settings", value: unknown) => {
      blob = value;
    },
    read: () => blob,
  };
}

describe("chatSettings", () => {
  it("chatSettings: persists the warning flag next to the other settings", async () => {
    const store = memoryStore({ rememberedAccount: "dctest1" });
    await hydrateChatSettings(store);
    setChatSettings({ generalWarned: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(store.read()).toEqual({
      rememberedAccount: "dctest1",
      chat: { generalWarned: true, showTime: false },
    });
    // Un arranque posterior lo recupera.
    resetChatSettings();
    await hydrateChatSettings(store);
    const again = memoryStore(store.read());
    await hydrateChatSettings(again);
    setChatSettings({ showTime: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(again.read()).toMatchObject({
      chat: { generalWarned: true, showTime: true },
    });
  });
});
