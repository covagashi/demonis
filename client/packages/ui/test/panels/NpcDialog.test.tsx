import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NpcDialog, type NpcDialogView } from "../../src/panels/dialog";

const VIEW: NpcDialogView = {
  npcName: "Kelog Korflex",
  question: "Hola, soy Kelog Korflex el famoso panadero de Amakna.",
  answers: [
    { id: 363, text: "Informarse sobre los panes" },
    { id: 365, text: "Informarse sobre los trabajillos" },
    {
      id: 364,
      text: "Informarse sobre el oficio de Panadero",
      tag: "Oficio",
      kind: "do",
    },
  ],
};

describe("NpcDialog", () => {
  it("NpcDialog answers with number keys", () => {
    const onAnswer = vi.fn();
    const onClose = vi.fn();
    render(
      <NpcDialog
        view={VIEW}
        typewriter={false}
        onAnswer={onAnswer}
        onClose={onClose}
      />,
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(window, { key: "2" });
    expect(onAnswer).toHaveBeenCalledWith(365);
    fireEvent.keyDown(window, { key: "3" });
    expect(onAnswer).toHaveBeenLastCalledWith(364);
    // Una tecla sin respuesta no hace nada; Esc cierra.
    fireEvent.keyDown(window, { key: "7" });
    expect(onAnswer).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /panes/ }));
    expect(onAnswer).toHaveBeenLastCalledWith(363);
  });

  it("NpcDialog greys answers while pending", () => {
    const onAnswer = vi.fn();
    render(
      <NpcDialog
        view={VIEW}
        typewriter={false}
        pending
        onAnswer={onAnswer}
        onClose={() => {}}
      />,
    );
    const first = screen.getByRole("button", { name: /panes/ });
    expect(first.getAttribute("aria-disabled")).toBe("true");
    expect(first.getAttribute("data-pending")).toBe("true");
    fireEvent.click(first);
    fireEvent.keyDown(window, { key: "1" });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("NpcDialog types the text and skips with space", () => {
    vi.useFakeTimers();
    try {
      render(<NpcDialog view={VIEW} onAnswer={() => {}} onClose={() => {}} />);
      expect(screen.queryByText(VIEW.question)).toBeNull();
      act(() => {
        vi.advanceTimersByTime(60);
      });
      expect(screen.queryByText(VIEW.question)).toBeNull();
      fireEvent.keyDown(window, { key: " " });
      expect(screen.getByText(VIEW.question)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("NpcDialog offers to end the talk when there are no answers", () => {
    const onClose = vi.fn();
    const onAnswer = vi.fn();
    render(
      <NpcDialog
        view={{ ...VIEW, answers: [] }}
        typewriter={false}
        onAnswer={onAnswer}
        onClose={onClose}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Terminar la conversación/ }),
    );
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAnswer).not.toHaveBeenCalled();
  });
});
