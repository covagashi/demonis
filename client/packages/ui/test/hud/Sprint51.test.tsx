import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { TurnIllustration } from "../../src/fight/TurnIllustration";
import { ChatInput } from "../../src/hud/Chat/ChatInput";
import { ChatPanel } from "../../src/hud/Chat/ChatPanel";
import { placeBar } from "../../src/hud/MovableBar";
import { SideMenu } from "../../src/hud/SideMenu";
import { pressShortcut } from "../shortcuts/press";

function chatInput(extra: Partial<Parameters<typeof ChatInput>[0]> = {}) {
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
  const type = (value: string) =>
    fireEvent.change(input, { target: { value } });
  const enter = () => act(() => void pressShortcut("chatSend"));
  return { input, type, enter, onSay };
}

describe("sprint 51: chat (H33)", () => {
  it("whisperHistoryUp and Down walk the /w targets sent, like ChatConsoleParser", () => {
    const { input, type, enter } = chatInput();
    type("/w Ana hola");
    enter();
    type("/w Bob hola");
    enter();
    type("/w Bob otra");
    enter();
    act(() => void pressShortcut("whisperHistoryUp"));
    expect(input.value).toBe("/w Bob ");
    act(() => void pressShortcut("whisperHistoryUp"));
    expect(input.value).toBe("/w Ana ");
    act(() => void pressShortcut("whisperHistoryUp"));
    expect(input.value).toBe("/w Ana ");
    act(() => void pressShortcut("whisperHistoryDown"));
    expect(input.value).toBe("/w Bob ");
    act(() => void pressShortcut("whisperHistoryDown"));
    expect(input.value).toBe("");
  });

  it("autocomplete completes a single name and lists several", () => {
    const { input, type } = chatInput({
      names: () => ["Dcuno", "Dcdos", "Pippop"],
    });
    type("/w pip");
    act(() => void pressShortcut("autocomplete"));
    expect(input.value).toBe("/w Pippop ");
    type("hola d");
    act(() => void pressShortcut("autocomplete"));
    expect(input.value).toBe("hola Dc");
    expect(screen.getByRole("status").textContent).toBe(
      "Nombres posibles: Dcdos, Dcuno",
    );
  });

  it("the smiley picker lists 15 smileys and sends the chosen one", () => {
    const onPick = vi.fn();
    chatInput({
      smileys: { count: 15, url: (n) => `/s/${n}.svg`, onPick },
    });
    fireEvent.click(screen.getByRole("button", { name: "Caritas" }));
    expect(screen.getAllByRole("menuitem")).toHaveLength(15);
    fireEvent.click(screen.getByRole("menuitem", { name: "Carita 4" }));
    expect(onPick).toHaveBeenCalledWith(4);
    expect(screen.queryAllByRole("menuitem")).toHaveLength(0);
  });

  it("chatMinimize and chatMaximize move between folded, normal and big", () => {
    render(
      <ContextMenuProvider>
        <ChatPanel
          sessionId="s1"
          lines={[]}
          channels="*"
          onSay={() => ({ ok: true })}
          onSetChannel={vi.fn()}
        />
      </ContextMenuProvider>,
    );
    const panel = screen.getByRole("complementary");
    expect(panel.getAttribute("data-size")).toBe("normal");
    act(() => void pressShortcut("chatMaximize"));
    expect(panel.getAttribute("data-size")).toBe("max");
    act(() => void pressShortcut("chatMinimize"));
    expect(panel.getAttribute("data-size")).toBe("normal");
    act(() => void pressShortcut("chatMinimize"));
    expect(panel.getAttribute("data-size")).toBe("min");
    fireEvent.click(screen.getByRole("button", { name: "Agrandar el chat" }));
    expect(panel.getAttribute("data-size")).toBe("max");
  });
});

describe("sprint 51: banner y barra móvil (H31, H32)", () => {
  it("SideMenu draws the mount entry right after the guild in the plus menu", () => {
    const onToggle = vi.fn();
    render(
      <SideMenu
        availablePanels={["guild", "options"]}
        onOpenPanel={vi.fn()}
        mount={{ open: false, onToggle }}
        plusMenu={{ claimable: null, onOpenWindow: vi.fn() }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Más funciones" }));
    const ids = [
      ...document.querySelectorAll('[role="menuitem"][data-panel]'),
    ].map((b) => b.getAttribute("data-panel"));
    expect(ids).toEqual(["friends", "guild", "jobs", "mount"]);
    fireEvent.click(screen.getByRole("menuitem", { name: /Montura/ }));
    expect(onToggle).toHaveBeenCalled();
  });

  it("placeBar snaps to the nearest edge and turns vertical on the sides", () => {
    const bounds = { w: 1000, h: 600 };
    const size = { w: 200, h: 50 };
    expect(placeBar(400, 300, size, bounds, false, 5)).toEqual({
      x: 400,
      y: 300,
      vertical: false,
    });
    expect(placeBar(10, 300, size, bounds, false, 5)).toEqual({
      x: 0,
      y: 300,
      vertical: true,
    });
    expect(placeBar(400, 540, size, bounds, true, 5)).toMatchObject({
      vertical: false,
    });
    // Con 15 huecos o más siempre en fila.
    expect(placeBar(10, 300, size, bounds, false, 15).vertical).toBe(false);
  });
});

describe("sprint 51: ilustración del turno (resto de H50)", () => {
  it("TurnIllustration shows artwork, name and level, and falls back to the portrait", () => {
    render(
      <TurnIllustration
        name="Dcuno"
        level={42}
        team={0}
        artwork="/a/big/10.webp"
        portrait="/a/mini/10.webp"
      />,
    );
    const root = screen.getByRole("status", { name: "Turno de Dcuno" });
    expect(root.textContent).toContain("Nivel 42");
    const img = root.querySelector("img");
    expect(img?.getAttribute("src")).toBe("/a/big/10.webp");
    if (img !== null) fireEvent.error(img);
    expect(root.querySelector("img")?.getAttribute("src")).toBe(
      "/a/mini/10.webp",
    );
  });

  it("sprint 53 (E12): when the portrait fails too it falls back to the initials", () => {
    render(
      <TurnIllustration
        name="Dcuno"
        level={42}
        team={0}
        artwork="/a/big/10.webp"
        portrait="/a/mini/10.webp"
      />,
    );
    const root = screen.getByRole("status", { name: "Turno de Dcuno" });
    const first = root.querySelector("img");
    if (first !== null) fireEvent.error(first);
    const second = root.querySelector("img");
    if (second !== null) fireEvent.error(second);
    expect(root.querySelector("img")).toBeNull();
    expect(root.textContent).toContain("Dc");
  });
});
