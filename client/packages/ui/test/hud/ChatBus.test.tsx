import { afterEach, describe, expect, it, vi } from "vitest";

import {
  chatInsertItem,
  chatPrefill,
  subscribeChatDemand,
  subscribeChatInput,
} from "../../src/hud/Chat/bus";

const unsubs: Array<() => void> = [];
afterEach(() => {
  for (const off of unsubs.splice(0)) off();
});

describe("chat bus with the chat folded (sprint 54, T5)", () => {
  it("queues a prefill sent without an input, asks the HUD to open the chat and delivers it later", () => {
    const demand = vi.fn();
    unsubs.push(subscribeChatDemand(demand));
    chatPrefill("folded", "/w Bruno ");
    expect(demand).toHaveBeenCalledTimes(1);
    const seen = vi.fn();
    unsubs.push(subscribeChatInput("folded", seen));
    expect(seen).toHaveBeenCalledWith({ type: "text", text: "/w Bruno " });
    // Entregada una vez: otra entrada nueva no la repite.
    const again = vi.fn();
    unsubs.push(subscribeChatInput("folded", again));
    expect(again).not.toHaveBeenCalled();
  });

  it("delivers straight away when the input is mounted", () => {
    const demand = vi.fn();
    unsubs.push(subscribeChatDemand(demand));
    const seen = vi.fn();
    unsubs.push(subscribeChatInput("open", seen));
    chatInsertItem("open", {
      templateId: 1,
      guid: 2,
      quantity: 1,
      effects: "",
    } as never);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(demand).not.toHaveBeenCalled();
  });
});
