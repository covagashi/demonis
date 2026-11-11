import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { ChatInput } from "../../src/hud/Chat/ChatInput";
import { TutorialOverlay } from "../../src/hud/TutorialOverlay";
import { GmToolsWindow } from "../../src/panels/gmTools";
import { pressShortcut } from "../shortcuts/press";

describe("sprint 52: minijuego (T1, H17)", () => {
  it("shows the center text and the countdown, and asks before leaving", () => {
    const onCancel = vi.fn();
    render(
      <TutorialOverlay
        centerText={{ text: "Tofu smash", background: true }}
        secondsLeft={4}
        canCancel
        onCancel={onCancel}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe("Tofu smash");
    expect(screen.getByRole("timer").textContent).toBe("4");
    fireEvent.click(
      screen.getByRole("button", { name: "Salir del modo guía" }),
    );
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("without canCancel there is no button (TutorialManager.start)", () => {
    render(
      <TutorialOverlay
        centerText={null}
        secondsLeft={null}
        canCancel={false}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("sprint 52: herramientas de MJ (T5, H30)", () => {
  function mount(onCommand = vi.fn(() => ({ ok: true as const }))) {
    render(
      <WindowManager store={memoryStore()}>
        <GmToolsWindow
          lines={[{ seq: 1, at: 0, level: 0, text: "Hay 2 jugadores" }]}
          searchItems={() => [
            {
              id: 286,
              name: "Poción de vida",
              type: 12,
              typeName: "Poción",
              level: 1,
            },
          ]}
          searchMonsters={() => [
            {
              id: 31,
              name: "Larva Azul",
              gfx: 1563,
              grades: [{ grade: 2, level: 2 }],
            },
          ]}
          onCommand={onCommand}
          onClose={vi.fn()}
        />
      </WindowManager>,
    );
    return onCommand;
  }

  it("the console shows BAT lines and sends the typed command", () => {
    const onCommand = mount();
    expect(screen.getByTestId("gm-console-log").textContent).toContain(
      "Hay 2 jugadores",
    );
    const input = screen.getByLabelText("Comando de MJ");
    fireEvent.change(input, { target: { value: "WHO" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommand).toHaveBeenCalledWith("WHO");
    expect((input as HTMLInputElement).value).toBe("");
    // Flecha arriba recupera el último comando.
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect((input as HTMLInputElement).value).toBe("WHO");
  });

  it("the item and monster tabs send ITEM, SPAWN and MORPH", () => {
    const onCommand = mount();
    fireEvent.click(screen.getByRole("tab", { name: "Objetos" }));
    fireEvent.click(screen.getByText("Poción de vida"));
    fireEvent.change(screen.getByLabelText("Cantidad"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Invocar" }));
    expect(onCommand).toHaveBeenLastCalledWith("ITEM 286 10");
    fireEvent.click(screen.getByRole("tab", { name: "Monstruos" }));
    fireEvent.click(screen.getByText("Larva Azul"));
    fireEvent.click(screen.getByRole("button", { name: "Invocar el grupo" }));
    expect(onCommand).toHaveBeenLastCalledWith("SPAWN 31,2,2");
    fireEvent.click(screen.getByRole("tab", { name: "Apariencia" }));
    fireEvent.click(screen.getByText("Larva Azul"));
    fireEvent.click(screen.getByRole("button", { name: "Transformarme" }));
    expect(onCommand).toHaveBeenLastCalledWith("MORPH 1563");
  });

  it("chat commands go to onCommand", () => {
    const onCommand = vi.fn(() => ({ ok: true as const }));
    render(
      <ChatInput
        sessionId="s1"
        onSay={vi.fn(() => ({ ok: true as const }))}
        onCommand={onCommand}
        onLocalError={vi.fn()}
      />,
    );
    const input = screen.getByLabelText("Mensaje");
    fireEvent.change(input, { target: { value: "/whois Dcdos" } });
    act(() => void pressShortcut("chatSend"));
    expect(onCommand).toHaveBeenCalledWith({
      kind: "command",
      command: "whois",
      name: "Dcdos",
    });
  });
});

describe("sprint 52: cinemáticas (T2, H29)", () => {
  it("plays the video and asks before skipping; the end of the video also ends it", async () => {
    const { CinematicOverlay } = await import("../../src/hud/CinematicOverlay");
    const onEnd = vi.fn();
    render(<CinematicOverlay src="/assets/cinematics/4.mp4" onEnd={onEnd} />);
    const video = screen.getByTestId("cinematic").querySelector("video");
    expect(video?.getAttribute("src")).toBe("/assets/cinematics/4.mp4");
    expect(screen.getByText("Cargando...")).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Pasar la animación",
      })[0] as HTMLElement,
    );
    expect(onEnd).not.toHaveBeenCalled();
    const buttons = screen.getAllByRole("button", {
      name: "Pasar la animación",
    });
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    expect(onEnd).toHaveBeenCalledTimes(1);
    if (video !== null && video !== undefined) fireEvent.ended(video);
    expect(onEnd).toHaveBeenCalledTimes(2);
  });

  it("sprint 53 (E13): paints SUB.<id>.<n> over the video by frame, with line breaks", async () => {
    const { CinematicOverlay } = await import("../../src/hud/CinematicOverlay");
    const texts: Record<number, string> = {
      1: "En este Mundo, existen 6 talismanes\nque encierran poder.",
      2: "",
      3: "Encuentra los Dofus",
    };
    render(
      <CinematicOverlay
        src="/assets/cinematics/8.mp4"
        onEnd={vi.fn()}
        subtitles={{
          fps: 20,
          spans: [
            { n: 1, from: 1, to: 20 },
            { n: 2, from: 21, to: 40 },
            { n: 3, from: 10, to: 30, center: true },
          ],
          text: (n) => texts[n] ?? null,
        }}
      />,
    );
    const video = screen.getByTestId("cinematic").querySelector("video");
    const at = async (seconds: number): Promise<void> => {
      Object.defineProperty(video, "currentTime", {
        value: seconds,
        configurable: true,
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 40));
      });
    };
    await at(0.5);
    expect(screen.getByTestId("cinematic-subtitle").textContent).toBe(texts[1]);
    // El fotograma 21 (1 s) es del subtítulo 2, que está vacío: nada que pintar.
    expect(screen.getByTestId("cinematic-title").textContent).toBe(texts[3]);
    await at(1.05);
    expect(screen.queryByTestId("cinematic-subtitle")).toBeNull();
    // El campo del centro vive a la vez que el del pie (fotogramas 10 a 30).
    expect(screen.getByTestId("cinematic-title").textContent).toBe(texts[3]);
    await at(5);
    expect(screen.queryByTestId("cinematic-subtitle")).toBeNull();
  });
});
