import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { CinematicOverlay } from "../../src/hud/CinematicOverlay";
import { DocumentWindow } from "../../src/panels/document";
import { GameBeginWindow } from "../../src/panels/gameBegin";

const PARCHMENT = {
  type: "parchment",
  title: "Pergamino",
  subtitle: "",
  author: "",
  style: 0,
  pages: [
    "<p>Texto <a href='asfunction:onHref,34|29'>Ir en busca de Noai</a></p><p><a href='https://example.com'>fuera</a></p>",
  ],
};

describe("sprint 53: bienvenida (H75, AskGameBegin)", () => {
  it("shows the title, the subtitle and the three paragraphs; OK calls onOk", () => {
    const onOk = vi.fn();
    render(
      <WindowManager store={memoryStore()}>
        <GameBeginWindow
          title="¡Bienvenido/a en DOFUS!"
          subtitle="¡Bienvenido(a) al Mundo de los Doce!"
          paragraphs={["Estás en Incarnam.", "El Templo.", "Tu fiel Bun."]}
          onOk={onOk}
        />
      </WindowManager>,
    );
    expect(screen.getByText("¡Bienvenido/a en DOFUS!")).toBeTruthy();
    expect(
      screen.getByText("¡Bienvenido(a) al Mundo de los Doce!"),
    ).toBeTruthy();
    expect(screen.getByText("Estás en Incarnam.")).toBeTruthy();
    expect(screen.getByText("El Templo.")).toBeTruthy();
    expect(screen.getByText("Tu fiel Bun.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onOk).toHaveBeenCalledTimes(1);
  });
});

describe("sprint 53: enlace de misión del pergamino (H73)", () => {
  function mount(doc: typeof PARCHMENT, onQuestLink = vi.fn()) {
    render(
      <WindowManager store={memoryStore()}>
        <DocumentWindow doc={doc} onClose={vi.fn()} onQuestLink={onQuestLink} />
      </WindowManager>,
    );
    return onQuestLink;
  }

  it("paints asfunction:onHref,34 as a button that reports the quest", () => {
    const onQuestLink = mount(PARCHMENT);
    fireEvent.click(
      screen.getByRole("button", { name: "Ir en busca de Noai" }),
    );
    expect(onQuestLink).toHaveBeenCalledWith(29);
    // Otros enlaces se aplanan a texto.
    expect(screen.queryByRole("button", { name: "fuera" })).toBeNull();
    expect(screen.getByText("fuera")).toBeTruthy();
  });

  it("only parchments link: in a book the anchor is plain text", () => {
    mount({ ...PARCHMENT, type: "book" });
    expect(
      screen.queryByRole("button", { name: "Ir en busca de Noai" }),
    ).toBeNull();
    expect(screen.getByText(/Ir en busca de Noai/u)).toBeTruthy();
  });
});

describe("sprint 53: la introducción acaba a los 120 s (H75)", () => {
  it("CinematicOverlay with maxSeconds calls onEnd once the time is up", () => {
    vi.useFakeTimers();
    try {
      const onEnd = vi.fn();
      render(<CinematicOverlay src="x.mp4" onEnd={onEnd} maxSeconds={120} />);
      vi.advanceTimersByTime(119_000);
      expect(onEnd).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1_500);
      expect(onEnd).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
