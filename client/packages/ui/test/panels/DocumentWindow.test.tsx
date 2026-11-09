import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { DocumentWindow } from "../../src/panels/document";

const BOOK = {
  type: "book",
  title: "La elección de los dioses",
  subtitle: "",
  author: "Anónimo",
  style: 0,
  pages: [
    "<p class='n'><b>Capítulo uno</b></p><script>alert(1)</script><p>Texto<br/>seguido</p>",
    "<p><font color='#ff0000'>Rojo</font> <img src=x onerror=alert(1)>fin</p>",
  ],
};

function mount(doc: typeof BOOK | null) {
  const onClose = vi.fn();
  const view = render(
    <WindowManager store={memoryStore()}>
      <DocumentWindow doc={doc} onClose={onClose} />
    </WindowManager>,
  );
  return { onClose, ...view };
}

describe("DocumentWindow", () => {
  it("DocumentWindow pages a book and only renders safe tags", () => {
    const { onClose, container } = mount(BOOK);
    expect(screen.getByText("Capítulo uno")).toBeTruthy();
    expect(screen.getByText("Página 1 de 2")).toBeTruthy();
    expect(container.querySelector("script")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Rojo").getAttribute("style")).toContain("color");
    expect(container.querySelector("img")).toBeNull();
    const closes = screen.getAllByRole("button", { name: "Cerrar" });
    fireEvent.click(closes[closes.length - 1] as HTMLElement);
    expect(onClose).toHaveBeenCalled();
  });

  it("DocumentWindow says when the text is missing", () => {
    mount(null);
    expect(
      screen.getByText("No se encuentra el texto de este documento."),
    ).toBeTruthy();
  });
});
