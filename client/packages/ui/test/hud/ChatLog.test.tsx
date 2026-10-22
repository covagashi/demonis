import type { ChatLine } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { ChatLog } from "../../src/hud/Chat/ChatLog";

// jsdom no maqueta: el virtualizador lee el tamaño del contenedor de offsetWidth/offsetHeight.
const sizes = { offsetHeight: 200, offsetWidth: 300 } as const;
const saved = new Map<string, PropertyDescriptor | undefined>();

function line(
  id: number,
  kind: ChatLine["kind"],
  channel: string,
  v: string,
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

const wrap = (el: React.ReactElement) => (
  <ContextMenuProvider>{el}</ContextMenuProvider>
);

describe("ChatLog", () => {
  beforeAll(() => {
    for (const [prop, value] of Object.entries(sizes)) {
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

  it("ChatLog: hides lines of unchecked group", () => {
    const lines = [
      line(1, "message", "*", "hola general"),
      line(2, "message", ":", "vendo pan"),
      line(3, "error", "", "fallo"),
    ];
    const { rerender } = render(
      wrap(<ChatLog sessionId="s" lines={lines} hiddenGroups={new Set()} />),
    );
    expect(screen.getAllByRole("log")[0]?.querySelectorAll("p").length).toBe(3);
    rerender(
      wrap(
        <ChatLog
          sessionId="s"
          lines={lines}
          hiddenGroups={new Set(["trade", "error"])}
        />,
      ),
    );
    expect(screen.queryByText("vendo pan")).toBeNull();
    expect(screen.queryByText("fallo")).toBeNull();
    expect(screen.getByText("hola general")).toBeTruthy();
    rerender(
      wrap(
        <ChatLog
          sessionId="s"
          lines={lines}
          hiddenGroups={
            new Set([
              "info",
              "error",
              "general",
              "private",
              "guild",
              "pvp",
              "recruitment",
              "trade",
              "meetic",
              "events",
            ])
          }
        />,
      ),
    );
    expect(screen.getByText("Todos los canales están ocultos")).toBeTruthy();
  });

  it("ChatLog: sticks to bottom unless scrolled up", () => {
    const base = Array.from({ length: 30 }, (_, i) =>
      line(i + 1, "info", "", `m${i}`),
    );
    const { rerender } = render(
      wrap(<ChatLog sessionId="s" lines={base} hiddenGroups={new Set()} />),
    );
    const log = screen.getByRole("log");
    Object.defineProperty(log, "scrollHeight", {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(log, "clientHeight", {
      configurable: true,
      value: 200,
    });
    const more = [...base, line(31, "info", "", "nuevo")];
    rerender(
      wrap(<ChatLog sessionId="s" lines={more} hiddenGroups={new Set()} />),
    );
    expect(log.scrollTop).toBe(1000);
    expect(screen.queryByText(/Mensajes nuevos/)).toBeNull();

    // El usuario sube: ya no se pega al fondo y aparece el aviso con el contador.
    log.scrollTop = 100;
    fireEvent.scroll(log);
    const even = [
      ...more,
      line(32, "info", "", "otro"),
      line(33, "info", "", "y otro"),
    ];
    rerender(
      wrap(<ChatLog sessionId="s" lines={even} hiddenGroups={new Set()} />),
    );
    expect(log.scrollTop).toBe(100);
    const button = screen.getByText("Mensajes nuevos (2)");
    fireEvent.click(button);
    expect(log.scrollTop).toBe(1000);
    expect(screen.queryByText(/Mensajes nuevos/)).toBeNull();
  });

  it("ChatLog: filter or search changes do not count as new messages", () => {
    const lines = [
      line(1, "message", "*", "uno"),
      line(2, "message", ":", "dos"),
      line(3, "message", "*", "tres"),
    ];
    const { container, rerender } = render(
      wrap(
        <ChatLog
          sessionId="s"
          lines={lines}
          hiddenGroups={new Set(["trade"])}
        />,
      ),
    );
    const log = container.querySelector('[role="log"]') as HTMLElement;
    Object.defineProperty(log, "scrollHeight", {
      configurable: true,
      value: 1000,
    });
    log.scrollTop = 100;
    fireEvent.scroll(log);
    rerender(
      wrap(<ChatLog sessionId="s" lines={lines} hiddenGroups={new Set()} />),
    );
    expect(screen.queryByText(/Mensajes nuevos/)).toBeNull();
    rerender(
      wrap(
        <ChatLog
          sessionId="s"
          lines={lines}
          hiddenGroups={new Set()}
          query="uno"
        />,
      ),
    );
    expect(screen.queryByText(/Mensajes nuevos/)).toBeNull();
  });
});
