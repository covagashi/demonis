import type { ChatLine } from "@dc/game-core";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChatFeed } from "../../src/hud/ChatFeed";

function line(
  id: number,
  v: string,
  channel = "*",
  kind: ChatLine["kind"] = "message",
): ChatLine {
  return {
    id,
    at: id,
    channel,
    kind,
    senderName: kind === "message" ? "Ana" : undefined,
    parts: [{ t: "text", v }],
  } as ChatLine;
}

const CHANNELS = "*#%!pi$:?^";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function feed(container: HTMLElement): HTMLElement {
  const el = container.querySelector<HTMLElement>('[data-hud="chat-feed"]');
  if (el === null) throw new Error("sin ChatFeed");
  return el;
}

describe("ChatFeed", () => {
  it("ChatFeed: does not show the history it mounts with, only new lines", () => {
    const old = [line(1, "viejo")];
    const { container, rerender } = render(
      <ChatFeed lines={old} channels={CHANNELS} />,
    );
    expect(feed(container).getAttribute("data-empty")).toBe("true");
    rerender(
      <ChatFeed lines={[...old, line(2, "nuevo")]} channels={CHANNELS} />,
    );
    expect(feed(container).textContent).toContain("nuevo");
    expect(feed(container).textContent).not.toContain("viejo");
    expect(feed(container).getAttribute("data-empty")).toBeNull();
  });

  it("ChatFeed: fades each line out after 9 seconds", () => {
    const { container, rerender } = render(
      <ChatFeed lines={[]} channels={CHANNELS} />,
    );
    rerender(<ChatFeed lines={[line(1, "uno")]} channels={CHANNELS} />);
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    rerender(
      <ChatFeed lines={[line(1, "uno"), line(2, "dos")]} channels={CHANNELS} />,
    );
    expect(feed(container).textContent).toContain("uno");
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(feed(container).textContent).not.toContain("uno");
    expect(feed(container).textContent).toContain("dos");
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(feed(container).textContent).toBe("");
  });

  it("ChatFeed: keeps at most 6 lines, the newest", () => {
    const { container, rerender } = render(
      <ChatFeed lines={[]} channels={CHANNELS} />,
    );
    const lines = Array.from({ length: 8 }, (_, i) => line(i + 1, `m${i + 1}`));
    rerender(<ChatFeed lines={lines} channels={CHANNELS} />);
    const rows = feed(container).querySelectorAll("[data-group]");
    expect(rows).toHaveLength(6);
    expect(feed(container).textContent).not.toContain("m2");
    expect(feed(container).textContent).toContain("m3");
    expect(feed(container).textContent).toContain("m8");
  });

  it("ChatFeed: skips lines of channels the player turned off", () => {
    const { container, rerender } = render(
      <ChatFeed lines={[]} channels="*" />,
    );
    rerender(
      <ChatFeed
        lines={[line(1, "comercio", ":"), line(2, "general", "*")]}
        channels="*"
      />,
    );
    expect(feed(container).textContent).not.toContain("comercio");
    expect(feed(container).textContent).toContain("general");
  });

  it("ChatFeed: a line uses its channel color and the feed never takes clicks", () => {
    const { container, rerender } = render(
      <ChatFeed lines={[]} channels={CHANNELS} />,
    );
    rerender(
      <ChatFeed
        lines={[line(1, "psst", "F", "whisperFrom")]}
        channels={CHANNELS}
      />,
    );
    const row = feed(container).querySelector<HTMLElement>("[data-group]");
    expect(row?.getAttribute("data-group")).toBe("private");
    expect(row?.style.getPropertyValue("--line-color")).toBe(
      "var(--c-chat-whisper)",
    );
    expect(feed(container).querySelector("button")).toBeNull();
  });

  it("ChatFeed: fight lifts the feed above the fight row", () => {
    const { container } = render(
      <ChatFeed lines={[]} channels={CHANNELS} fighting />,
    );
    expect(feed(container).getAttribute("data-fighting")).toBe("true");
  });
});
