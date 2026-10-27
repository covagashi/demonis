import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { ChatPanel } from "../../src/hud/Chat/ChatPanel";
import {
  DEMO_CHANNELS,
  demoChatState,
  demoItemType,
  demoSelectedLines,
} from "../../src/hud/Chat/demo";
import { pressShortcut } from "../shortcuts/press";

const saved = new Map<string, PropertyDescriptor | undefined>();

function panel(onSay = vi.fn(() => ({ ok: true as const }))) {
  const state = demoChatState();
  return (
    <ContextMenuProvider>
      <ChatPanel
        sessionId={state.sessionId}
        lines={demoSelectedLines(state)}
        channels={DEMO_CHANNELS}
        itemType={demoItemType}
        onSay={onSay}
        onSetChannel={vi.fn()}
      />
    </ContextMenuProvider>
  );
}

describe("ChatPanel", () => {
  beforeAll(() => {
    for (const [prop, value] of Object.entries({
      offsetHeight: 240,
      offsetWidth: 380,
    })) {
      saved.set(
        prop,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop),
      );
      Object.defineProperty(HTMLElement.prototype, prop, {
        configurable: true,
        get: () => value,
      });
    }
  });
  afterAll(() => {
    for (const [prop, d] of saved) {
      if (d !== undefined)
        Object.defineProperty(HTMLElement.prototype, prop, d);
    }
  });

  it("ChatPanel: collapse keeps filters and input", () => {
    render(panel());
    const input = screen.getByLabelText("Mensaje") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "borrador" } });
    expect(screen.getByRole("log")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Plegar el chat" }));
    expect(screen.queryByRole("log")).toBeNull();
    expect(
      screen.getByRole("group", { name: "Filtros del chat" }),
    ).toBeTruthy();
    expect((screen.getByLabelText("Mensaje") as HTMLInputElement).value).toBe(
      "borrador",
    );
    fireEvent.click(screen.getByRole("button", { name: "Desplegar el chat" }));
    expect(screen.getByRole("log")).toBeTruthy();
  });

  it("ChatPanel: shows a local error line when say is refused, and search filters", () => {
    const onSay = vi.fn(() => ({
      ok: false as const,
      reason: "selfWhisper" as const,
    }));
    render(panel(onSay as never));
    const input = screen.getByLabelText("Mensaje");
    fireEvent.change(input, { target: { value: "/w Aldebrand hola" } });
    act(() => void pressShortcut("chatSend"));
    expect(
      screen.getByText("No puedes enviarte mensajes a ti mismo"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Buscar en el chat" }));
    fireEvent.change(screen.getByLabelText("Buscar en el registro"), {
      target: { value: "zaap" },
    });
    expect(screen.getByText("voy hacia el zaap")).toBeTruthy();
    expect(screen.queryByText("vendo")).toBeNull();
  });

  it("ChatPanel: empty log says there are no messages", () => {
    const state = demoChatState([]);
    render(
      <ContextMenuProvider>
        <ChatPanel
          sessionId={state.sessionId}
          lines={[]}
          channels={DEMO_CHANNELS}
          onSay={vi.fn()}
          onSetChannel={vi.fn()}
        />
      </ContextMenuProvider>,
    );
    expect(screen.getByText("No hay mensajes")).toBeTruthy();
  });

  it("ChatPanel: local send error stays visible with Errors unchecked and uses the clock", () => {
    const onSay = vi.fn(() => ({
      ok: false as const,
      reason: "selfWhisper" as const,
    }));
    const state = demoChatState();
    render(
      <ContextMenuProvider>
        <ChatPanel
          sessionId={state.sessionId}
          lines={demoSelectedLines(state)}
          channels={DEMO_CHANNELS}
          onSay={onSay as never}
          onSetChannel={vi.fn()}
          showTime
          now={() => new Date(2026, 9, 22, 13, 45).getTime()}
        />
      </ContextMenuProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Errores" }));
    const input = screen.getByLabelText("Mensaje");
    fireEvent.change(input, { target: { value: "/w Aldebrand hola" } });
    act(() => void pressShortcut("chatSend"));
    expect(
      screen.getByText("No puedes enviarte mensajes a ti mismo"),
    ).toBeTruthy();
    expect(screen.getByText(/\[13:45\]/)).toBeTruthy();
  });
});
