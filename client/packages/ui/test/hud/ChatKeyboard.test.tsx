import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { publishDevice } from "../../src/device";
import { ChatInput } from "../../src/hud/Chat/ChatInput";
import { ChatPanel } from "../../src/hud/Chat/ChatPanel";
import {
  chatPanelBox,
  computeKeyboardBox,
  KEYBOARD_MIN_INSET,
  useKeyboardBox,
} from "../../src/hud/Chat/keyboard";

function setWindowHeight(value: number): void {
  Object.defineProperty(window, "innerHeight", { configurable: true, value });
}

afterEach(() => {
  cleanup();
  publishDevice({ mode: "desktop", portrait: false });
  Reflect.deleteProperty(window, "visualViewport");
  delete document.documentElement.dataset.keyboard;
});

/** `visualViewport` simulado: un `EventTarget` con alto y desplazamiento. */
function fakeViewport(height: number, offsetTop = 0) {
  const target = new EventTarget() as EventTarget & {
    height: number;
    offsetTop: number;
  };
  target.height = height;
  target.offsetTop = offsetTop;
  Object.defineProperty(window, "visualViewport", {
    configurable: true,
    value: target,
  });
  return {
    set(next: { height: number; offsetTop?: number }) {
      target.height = next.height;
      target.offsetTop = next.offsetTop ?? 0;
      act(() => {
        target.dispatchEvent(new Event("resize"));
      });
    },
  };
}

describe("computeKeyboardBox", () => {
  it("no keyboard when the visible area is the whole window", () => {
    expect(computeKeyboardBox({ height: 390, offsetTop: 0 }, 390)).toBeNull();
  });

  it("small browser bars are not a keyboard", () => {
    expect(
      computeKeyboardBox(
        { height: 390 - KEYBOARD_MIN_INSET + 1, offsetTop: 0 },
        390,
      ),
    ).toBeNull();
  });

  it("keyboard: the free area is the visible viewport (Android resize)", () => {
    expect(computeKeyboardBox({ height: 202, offsetTop: 0 }, 390)).toEqual({
      top: 0,
      height: 202,
    });
  });

  it("keyboard: iOS scrolls the visual viewport instead of shrinking the layout", () => {
    // 390 de ventana, teclado de 188: el área visible mide 202 y empieza en 0; si Safari la
    // desplaza 30 hacia abajo, el teclado sigue ocupando lo mismo pero el inicio cambia.
    expect(computeKeyboardBox({ height: 202, offsetTop: 30 }, 420)).toEqual({
      top: 30,
      height: 202,
    });
    // Desplazada hasta pegarse al teclado, ya no queda hueco que restar: sin teclado.
    expect(computeKeyboardBox({ height: 202, offsetTop: 188 }, 390)).toBeNull();
  });

  it("panel box keeps a margin so the input row sits right above the keyboard", () => {
    expect(chatPanelBox({ top: 0, height: 202 })).toEqual({
      top: 4,
      height: 194,
    });
    expect(chatPanelBox({ top: 30, height: 202 })).toEqual({
      top: 34,
      height: 194,
    });
    expect(chatPanelBox({ top: 0, height: 5 }).height).toBe(0);
  });
});

function Probe({ enabled }: { enabled: boolean }) {
  const box = useKeyboardBox(enabled);
  return (
    <output data-testid="box">
      {box === null ? "none" : `${box.top}/${box.height}`}
    </output>
  );
}

describe("useKeyboardBox", () => {
  it("follows the resize and scroll events of visualViewport", () => {
    setWindowHeight(390);
    const vv = fakeViewport(390);
    render(<Probe enabled />);
    expect(screen.getByTestId("box").textContent).toBe("none");
    vv.set({ height: 202 });
    expect(screen.getByTestId("box").textContent).toBe("0/202");
    vv.set({ height: 390 });
    expect(screen.getByTestId("box").textContent).toBe("none");
  });

  it("does nothing when disabled or without visualViewport", () => {
    setWindowHeight(390);
    const vv = fakeViewport(390);
    render(<Probe enabled={false} />);
    vv.set({ height: 202 });
    expect(screen.getByTestId("box").textContent).toBe("none");
    cleanup();
    Reflect.deleteProperty(window, "visualViewport");
    render(<Probe enabled />);
    expect(screen.getByTestId("box").textContent).toBe("none");
  });
});

describe("ChatPanel with the system keyboard (sprint 55, T5)", () => {
  function panel(extra = {}) {
    return (
      <ContextMenuProvider>
        <ChatPanel
          sessionId="s1"
          lines={[]}
          channels="*"
          onSay={vi.fn(() => ({ ok: true as const }))}
          onSetChannel={vi.fn()}
          {...extra}
        />
      </ContextMenuProvider>
    );
  }

  it("phone: the panel is placed over the visible area while the keyboard is open", () => {
    publishDevice({ mode: "phone", portrait: false });
    setWindowHeight(390);
    const vv = fakeViewport(390);
    render(panel());
    const aside = screen.getByLabelText("Chat");
    expect(aside.getAttribute("data-keyboard")).toBeNull();
    vv.set({ height: 202, offsetTop: 0 });
    expect(aside.getAttribute("data-keyboard")).toBe("open");
    expect(aside.style.getPropertyValue("--kb-top")).toBe("4px");
    expect(aside.style.getPropertyValue("--kb-height")).toBe("194px");
    expect(document.documentElement.dataset.keyboard).toBe("open");
    vv.set({ height: 390 });
    expect(aside.getAttribute("data-keyboard")).toBeNull();
    expect(document.documentElement.dataset.keyboard).toBeUndefined();
  });

  it("desktop: the keyboard is ignored", () => {
    setWindowHeight(390);
    const vv = fakeViewport(390);
    render(panel());
    vv.set({ height: 202 });
    expect(
      screen.getByLabelText("Chat").getAttribute("data-keyboard"),
    ).toBeNull();
  });

  it("phone: the close button of the panel calls onClose; none on desktop", () => {
    const onClose = vi.fn();
    render(panel({ onClose }));
    expect(screen.queryByLabelText("Cerrar el chat")).toBeNull();
    cleanup();
    publishDevice({ mode: "phone", portrait: false });
    render(panel({ onClose }));
    fireEvent.click(screen.getByLabelText("Cerrar el chat"));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("ChatInput touch bar (sprint 55, T5)", () => {
  const setup = (extra = {}) => {
    publishDevice({ mode: "phone", portrait: false });
    const onSay = vi.fn(() => ({ ok: true as const }));
    render(
      <ChatInput
        sessionId="s1"
        onSay={onSay}
        onLocalError={vi.fn()}
        {...extra}
      />,
    );
    const input = screen.getByLabelText("Mensaje") as HTMLInputElement;
    return { onSay, input };
  };

  it("desktop has no touch buttons", () => {
    render(<ChatInput sessionId="s1" onSay={vi.fn()} onLocalError={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Enviar" })).toBeNull();
  });

  it("Enviar sends the text without the keyboard", () => {
    const { onSay, input } = setup();
    fireEvent.change(input, { target: { value: "hola" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSay).toHaveBeenCalledWith({ channel: "*", text: "hola" });
    expect(input.value).toBe("");
  });

  it("history arrows recall what was sent", () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: "uno" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    fireEvent.change(input, { target: { value: "dos" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    fireEvent.click(screen.getByRole("button", { name: "Mensaje anterior" }));
    expect(input.value).toBe("dos");
    fireEvent.click(screen.getByRole("button", { name: "Mensaje anterior" }));
    expect(input.value).toBe("uno");
    fireEvent.click(screen.getByRole("button", { name: "Mensaje siguiente" }));
    expect(input.value).toBe("dos");
  });

  it("Privado leaves /w to write a name and then repeats the last recipient", () => {
    const { input } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Mensaje privado" }));
    expect(input.value).toBe("/w ");
    fireEvent.change(input, { target: { value: "/w Bob hola" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    fireEvent.click(screen.getByRole("button", { name: "Mensaje privado" }));
    expect(input.value).toBe("/w Bob ");
  });

  it("Objeto lists the items and links the chosen one", () => {
    const item = { templateId: 468, name: "Pan de Amakna", effects: "" };
    const { onSay, input } = setup({ linkableItems: () => [item] });
    fireEvent.click(screen.getByRole("button", { name: "Enlazar un objeto" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Pan de Amakna" }));
    expect(input.value).toBe("[Pan de Amakna]");
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSay).toHaveBeenCalledWith(
      expect.objectContaining({ items: [item] }),
    );
  });

  it("touch buttons do not take the focus from the field", () => {
    setup();
    const send = screen.getByRole("button", { name: "Enviar" });
    expect(fireEvent.pointerDown(send)).toBe(false);
  });
});
