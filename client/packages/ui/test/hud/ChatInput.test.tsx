import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { chatInsertItem } from "../../src/hud/Chat/bus";
import { ChatInput } from "../../src/hud/Chat/ChatInput";
import { ItemLink } from "../../src/hud/Chat/ItemLink";
import { pressShortcut } from "../shortcuts/press";

function setup(onSay = vi.fn(() => ({ ok: true as const }))) {
  const onLocalError = vi.fn();
  render(
    <>
      <ChatInput sessionId="s1" onSay={onSay} onLocalError={onLocalError} />
      <ItemLink
        sessionId="s1"
        item={{ templateId: 468, name: "Pan de Amakna", effects: "", level: 1 }}
      />
    </>,
  );
  const input = screen.getByLabelText("Mensaje") as HTMLInputElement;
  const type = (value: string) =>
    fireEvent.change(input, { target: { value } });
  const enter = () => act(() => void pressShortcut("chatSend"));
  return { input, type, enter, onSay, onLocalError };
}

describe("ChatInput", () => {
  it("ChatInput: enter sends via parseChatInput", () => {
    const { type, enter, onSay, input } = setup();
    type("hola");
    enter();
    expect(onSay).toHaveBeenLastCalledWith({ channel: "*", text: "hola" });
    expect(input.value).toBe("");
    type("/w Bob qué tal");
    enter();
    expect(onSay).toHaveBeenLastCalledWith({ channel: "Bob", text: "qué tal" });
    type("/p");
    enter();
    expect(screen.getByLabelText("Canal de la entrada").textContent).toBe("/p");
    type("a todos");
    enter();
    expect(onSay).toHaveBeenLastCalledWith({ channel: "$", text: "a todos" });
  });

  it("ChatInput: arrow up recalls last sent", () => {
    const { type, enter, input } = setup();
    type("uno");
    enter();
    type("dos");
    enter();
    act(() => void pressShortcut("chatHistoryUp"));
    expect(input.value).toBe("dos");
    act(() => void pressShortcut("chatHistoryUp"));
    expect(input.value).toBe("uno");
    act(() => void pressShortcut("chatHistoryDown"));
    expect(input.value).toBe("dos");
    act(() => void pressShortcut("chatHistoryDown"));
    expect(input.value).toBe("");
  });

  it("ChatInput: shift click item inserts bracket name", () => {
    const { enter, onSay, input } = setup();
    fireEvent.click(screen.getByText("[Pan de Amakna]"), { shiftKey: true });
    expect(input.value).toBe("[Pan de Amakna]");
    act(() => {
      chatInsertItem("s1", { templateId: 2411, name: "Pócima", effects: "" });
    });
    expect(input.value).toBe("[Pan de Amakna] [Pócima]");
    enter();
    expect(onSay).toHaveBeenCalledWith({
      channel: "*",
      text: "[Pan de Amakna] [Pócima]",
      items: [
        { templateId: 468, name: "Pan de Amakna", effects: "" },
        { templateId: 2411, name: "Pócima", effects: "" },
      ],
    });
  });

  it("ChatInput: shows the reason when say is refused and the counter past 180", () => {
    const onSay = vi.fn(() => ({
      ok: false as const,
      reason: "tooFast" as const,
    }));
    const { type, enter, onLocalError, input } = setup(onSay as never);
    type("x".repeat(181));
    expect(screen.getByText("181/200")).toBeTruthy();
    enter();
    expect(onLocalError).toHaveBeenCalledWith(
      "Espera un momento antes de volver a escribir",
    );
    expect(input.value.length).toBe(181);
    type("/zzz");
    enter();
    expect(onLocalError).toHaveBeenLastCalledWith("Comando desconocido: /zzz");
  });

  it("ChatInput: arrows keep the typed text when history does not move", () => {
    const { type, enter, input } = setup();
    type("borrador");
    act(() => void pressShortcut("chatHistoryUp"));
    expect(input.value).toBe("borrador");
    act(() => void pressShortcut("chatHistoryDown"));
    expect(input.value).toBe("borrador");
    type("uno");
    enter();
    type("medio escrito");
    act(() => void pressShortcut("chatHistoryUp"));
    expect(input.value).toBe("uno");
    act(() => void pressShortcut("chatHistoryDown"));
    expect(input.value).toBe("medio escrito");
  });

  it("ChatInput: /q switches to the admin channel", () => {
    const { type, enter } = setup();
    type("/q");
    enter();
    expect(screen.getByLabelText("Canal de la entrada").textContent).toBe("/q");
  });

  it("ChatInput: admin channel only in the menu for admins", () => {
    const { unmount } = render(
      <ChatInput sessionId="s9" onSay={vi.fn()} onLocalError={vi.fn()} />,
    );
    fireEvent.click(screen.getByLabelText("Canal de la entrada"));
    expect(screen.queryByText("Administración")).toBeNull();
    unmount();
    render(
      <ChatInput
        sessionId="s9"
        isAdmin
        onSay={vi.fn()}
        onLocalError={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText("Canal de la entrada"));
    expect(screen.getByText("Administración")).toBeTruthy();
  });

  it("ChatInput: enter during IME composition does not send", () => {
    const { type, input, onSay } = setup();
    type("hola");
    act(() => void pressShortcut("chatSend", { isComposing: true }));
    expect(onSay).not.toHaveBeenCalled();
  });

  it("chatInsertItem: is isolated per session", () => {
    const { input } = setup();
    act(() => chatInsertItem("s2", { templateId: 1, name: "A", effects: "" }));
    expect(input.value).toBe("");
  });

  it("ChatInput: escape on the channel button closes the menu and stops there", () => {
    const outer = vi.fn();
    document.addEventListener("keydown", outer);
    render(<ChatInput sessionId="s1" onSay={vi.fn()} onLocalError={vi.fn()} />);
    const button = screen.getByLabelText("Canal de la entrada");
    fireEvent.click(button);
    expect(screen.queryByRole("menu")).not.toBeNull();
    fireEvent.keyDown(button, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(outer).not.toHaveBeenCalled();
    document.removeEventListener("keydown", outer);
  });

  it("chatTeam and chatGuild keys send to the party and guild channels", () => {
    const { type, onSay } = setup();
    type("a los dos");
    act(() => void pressShortcut("chatTeam"));
    expect(onSay).toHaveBeenLastCalledWith({ channel: "$", text: "a los dos" });
    type("al gremio");
    act(() => void pressShortcut("chatGuild"));
    expect(onSay).toHaveBeenLastCalledWith({ channel: "%", text: "al gremio" });
  });

  it("chat shortcuts only exist while the field is mounted", () => {
    const { input } = setup();
    expect(input.dataset.shortcutContext).toBe("chatInput");
  });
});
