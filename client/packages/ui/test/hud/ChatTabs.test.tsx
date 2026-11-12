import { type ChatLine, sanitizeServerHtml } from "@dc/game-core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { ChatInput } from "../../src/hud/Chat/ChatInput";
import { ChatLog } from "../../src/hud/Chat/ChatLog";
import { ChatPanel } from "../../src/hud/Chat/ChatPanel";
import { pressShortcut } from "../shortcuts/press";

const saved = new Map<string, PropertyDescriptor | undefined>();

const whisperTo = (id: number, name: string, v: string): ChatLine => ({
  id,
  at: id,
  channel: "T",
  kind: "whisperTo",
  senderName: name,
  parts: [{ t: "text", v }],
});
const whisperFrom = (id: number, name: string, v: string): ChatLine => ({
  ...whisperTo(id, name, v),
  channel: "F",
  kind: "whisperFrom",
});

beforeAll(() => {
  for (const [prop, value] of Object.entries({
    offsetHeight: 200,
    offsetWidth: 300,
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
    if (d !== undefined) Object.defineProperty(HTMLElement.prototype, prop, d);
  }
});

describe("ChatTabs", () => {
  it("ChatTabs opens private tab on whisper", () => {
    const onSay = vi.fn(() => ({ ok: true as const }));
    const tree = (
      privates: string[],
      lines: ChatLine[],
      unread = new Map<string, number>(),
    ) => (
      <ContextMenuProvider>
        <ChatPanel
          sessionId="s"
          channels="*#%!pi$:?^"
          onSay={onSay}
          onSetChannel={vi.fn()}
          lines={lines}
          privates={privates}
          unread={unread}
        />
      </ContextMenuProvider>
    );
    const { rerender } = render(tree([], []));
    expect(screen.queryByRole("tab", { name: /Nelweyn/ })).toBeNull();
    const input = screen.getByLabelText("Mensaje");
    fireEvent.change(input, { target: { value: "/w Nelweyn hola" } });
    act(() => void pressShortcut("chatSend"));
    expect(onSay).toHaveBeenCalledWith({ channel: "Nelweyn", text: "hola" });
    // El núcleo abre la conversación al despachar `say`: la pestaña aparece y queda activa.
    rerender(tree(["Nelweyn"], [whisperTo(1, "Nelweyn", "hola")]));
    const tab = screen.getByRole("tab", { name: /Nelweyn/ });
    expect(tab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("hola")).toBeTruthy();
    expect(screen.getByLabelText("Canal de la entrada").textContent).toBe("/w");

    // Una respuesta con otra pestaña activa suma no leídos y no roba el foco.
    fireEvent.click(screen.getByRole("tab", { name: "General" }));
    rerender(
      tree(
        ["Nelweyn"],
        [whisperTo(1, "Nelweyn", "hola"), whisperFrom(2, "Nelweyn", "buenas")],
        new Map([["private:Nelweyn", 2]]),
      ),
    );
    expect(
      screen.getByRole("status", { name: "2 mensajes sin leer" }),
    ).toBeTruthy();
  });

  it("ChatTabs marks the active tab read and closes private tabs", () => {
    const onReadTab = vi.fn();
    const onClosePrivate = vi.fn();
    render(
      <ContextMenuProvider>
        <ChatPanel
          sessionId="s"
          channels="*"
          lines={[whisperFrom(1, "Ana", "hey")]}
          privates={["Ana"]}
          unread={new Map([["private:Ana", 1]])}
          defaultTab="private:Ana"
          onReadTab={onReadTab}
          onClosePrivate={onClosePrivate}
          onSay={vi.fn()}
          onSetChannel={vi.fn()}
        />
      </ContextMenuProvider>,
    );
    expect(onReadTab).toHaveBeenCalledWith("private:Ana");
    fireEvent.click(
      screen.getByRole("button", { name: "Cerrar la conversación con Ana" }),
    );
    expect(onClosePrivate).toHaveBeenCalledWith("Ana");
    expect(
      screen
        .getByRole("tab", { name: "General" })
        .getAttribute("aria-selected"),
    ).toBe("true");
  });

  it("ChatTabs keeps the active tab when closing another private and resets the selector on General", () => {
    const onClosePrivate = vi.fn();
    render(
      <ContextMenuProvider>
        <ChatPanel
          sessionId="s"
          channels="*$"
          lines={[whisperFrom(1, "Ana", "hey")]}
          privates={["Ana"]}
          unread={new Map()}
          defaultTab="party"
          onClosePrivate={onClosePrivate}
          onSay={vi.fn()}
          onSetChannel={vi.fn()}
        />
      </ContextMenuProvider>,
    );
    const selector = screen.getByLabelText("Canal de la entrada");
    expect(selector.textContent).toBe("/p");
    fireEvent.click(
      screen.getByRole("button", { name: "Cerrar la conversación con Ana" }),
    );
    expect(onClosePrivate).toHaveBeenCalledWith("Ana");
    expect(
      screen.getByRole("tab", { name: "Grupo" }).getAttribute("aria-selected"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "General" }));
    expect(screen.getByLabelText("Canal de la entrada").textContent).toBe("/s");
  });

  it("ChatTabs gear toggles channels", () => {
    const onSetChannel = vi.fn();
    render(
      <ContextMenuProvider>
        <ChatPanel
          sessionId="s"
          channels="*"
          lines={[]}
          onSay={vi.fn()}
          onSetChannel={onSetChannel}
        />
      </ContextMenuProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Canales del chat" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Comercio/ }));
    expect(onSetChannel).toHaveBeenCalledWith(":", true);
  });
});

describe("ChatInput antiflood", () => {
  it("ChatInput shows antiflood countdown", () => {
    vi.useFakeTimers();
    try {
      const onSay = vi.fn(() => ({ ok: true as const }));
      let now = 100_000;
      render(
        <ChatInput
          sessionId="s"
          onSay={onSay}
          onLocalError={vi.fn()}
          target=":"
          lastSent={{ ":": 100_000 - 38_000 }}
          now={() => now}
        />,
      );
      const input = screen.getByLabelText("Mensaje") as HTMLInputElement;
      // Comercio espera 50 s: quedan 12.
      expect(input.disabled).toBe(true);
      expect(input.placeholder).toBe("Espera 12 s");
      now += 3_000;
      act(() => {
        vi.advanceTimersByTime(3_000);
      });
      expect(input.placeholder).toBe("Espera 9 s");
      now += 9_000;
      act(() => {
        vi.advanceTimersByTime(9_000);
      });
      expect(input.disabled).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("ChatInput shows the wait in the inline error when say is refused", () => {
    const onLocalError = vi.fn();
    render(
      <ChatInput
        sessionId="s"
        onSay={() => ({ ok: false, reason: "tooFast" })}
        onLocalError={onLocalError}
        lastSent={{ "*": 1000 - 300 }}
        now={() => 1000}
      />,
    );
    const input = screen.getByLabelText("Mensaje");
    fireEvent.change(input, { target: { value: "hola" } });
    act(() => void pressShortcut("chatSend"));
    expect(onLocalError).toHaveBeenCalledWith("Espera 1 s");
  });
});

describe("ChatLine", () => {
  it("ChatLine renders sanitized server message", () => {
    const parts = sanitizeServerHtml(
      "<font color='#B9121B'><b>Aviso:</b> hola</font><script>x()</script>",
    );
    const line: ChatLine = { id: 1, at: 1, channel: "", kind: "server", parts };
    const { container } = render(
      <ContextMenuProvider>
        <ChatLog sessionId="s" lines={[line]} hiddenGroups={new Set()} />
      </ContextMenuProvider>,
    );
    const bold = screen.getByText("Aviso:");
    // El color del servidor se aclara hacia el blanco para leerse sobre el cristal oscuro (sprint 54).
    expect(bold.style.color).toContain("#B9121B");
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain("x()");
  });
});
