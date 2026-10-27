import {
  type CodePadState,
  createInitialState,
  type HouseDialogView,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CODE_SHAKE_MS, CodePad } from "../../src/panels/house/CodePad";
import { HousePanel } from "../../src/panels/house/HousePanel";
import { HouseSaleDialog } from "../../src/panels/house/HouseSaleDialog";
import { pressShortcut } from "../shortcuts/press";

const PAD: CodePadState = {
  mode: "enter",
  digits: 8,
  wrong: false,
  target: "house",
};

afterEach(() => {
  vi.useRealTimers();
});

describe("CodePad", () => {
  it("CodePad submits typed digits", () => {
    const onSubmit = vi.fn();
    render(
      <CodePad
        pad={PAD}
        wrongCount={0}
        onSubmit={onSubmit}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Introduce el código")).toBeTruthy();
    // Ratón: 1 y 2; teclado físico: 3, Retroceso, 4.
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    fireEvent.click(screen.getByRole("button", { name: "2" }));
    fireEvent.keyDown(document, { key: "3" });
    fireEvent.keyDown(document, { key: "Backspace" });
    fireEvent.keyDown(document, { key: "4" });
    expect(screen.getByTestId("code-display").getAttribute("aria-label")).toBe(
      "Código: 3 de 8 cifras",
    );
    act(() => void pressShortcut("acceptDialog"));
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("124");
    // Espacio (`codeClear`) vacía el visor.
    act(() => void pressShortcut("codeClear"));
    expect(screen.getByTestId("code-display").getAttribute("aria-label")).toBe(
      "Código: 0 de 8 cifras",
    );
    for (const k of "12") fireEvent.keyDown(document, { key: k });
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("limits the code to the pad digits and shows the set text", () => {
    const onSubmit = vi.fn();
    render(
      <CodePad
        pad={{ ...PAD, mode: "set", digits: 4 }}
        wrongCount={0}
        onSubmit={onSubmit}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Elige un código nuevo")).toBeTruthy();
    for (const k of "123456") fireEvent.keyDown(document, { key: k });
    act(() => void pressShortcut("acceptDialog"));
    expect(onSubmit).toHaveBeenCalledWith("1234");
  });

  it("CodePad shakes on wrong code", () => {
    vi.useFakeTimers();
    const props = { pad: PAD, onSubmit: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<CodePad {...props} wrongCount={0} />);
    fireEvent.keyDown(document, { key: "5" });
    const display = screen.getByTestId("code-display");
    expect(display.hasAttribute("data-shaking")).toBe(false);
    expect(screen.queryByText("Código incorrecto")).toBeNull();

    rerender(<CodePad {...props} wrongCount={1} />);
    expect(display.hasAttribute("data-shaking")).toBe(true);
    expect(screen.getByText("Código incorrecto")).toBeTruthy();
    // El código tecleado se borra tras el fallo.
    expect(display.getAttribute("aria-label")).toBe("Código: 0 de 8 cifras");

    act(() => {
      vi.advanceTimersByTime(CODE_SHAKE_MS);
    });
    expect(display.hasAttribute("data-shaking")).toBe(false);
    // El aviso sigue hasta que se vuelve a teclear.
    expect(screen.getByText("Código incorrecto")).toBeTruthy();
    fireEvent.keyDown(document, { key: "1" });
    expect(screen.queryByText("Código incorrecto")).toBeNull();
  });
});

describe("HouseSaleDialog", () => {
  const sell: HouseDialogView = {
    houseId: 12,
    name: "Casa pequeña de Piedra",
    price: 0,
    mode: "sell",
    ownerPseudo: "Dcuno",
    guildName: null,
  };

  it("HouseSaleDialog validates price", () => {
    const onSell = vi.fn();
    render(
      <HouseSaleDialog
        view={sell}
        onBuy={vi.fn()}
        onSell={onSell}
        onClose={vi.fn()}
      />,
    );
    const field = screen.getByLabelText("Precio de venta");
    const confirm = screen.getByRole("button", { name: "Poner en venta" });
    expect(confirm.getAttribute("aria-disabled")).toBe("true");

    for (const bad of ["0", "2000000001", "12a"]) {
      fireEvent.change(field, { target: { value: bad } });
      expect(confirm.getAttribute("aria-disabled")).toBe("true");
      expect(
        screen.getByText(/Escribe un precio entre 1 y 2 000 000 000/),
      ).toBeTruthy();
    }
    fireEvent.change(field, { target: { value: "2000000000" } });
    expect(confirm.getAttribute("aria-disabled")).toBeNull();
    fireEvent.change(field, { target: { value: "2 500 000" } });
    fireEvent.click(confirm);
    expect(onSell).toHaveBeenCalledExactlyOnceWith(2_500_000);
  });

  it("buy mode shows the price and has no price field", () => {
    const onBuy = vi.fn();
    render(
      <HouseSaleDialog
        view={{ ...sell, mode: "buy", price: 2_500_000, ownerPseudo: null }}
        onBuy={onBuy}
        onSell={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByLabelText("Precio de venta")).toBeNull();
    expect(screen.getByTestId("house-price").textContent).toMatch(/2.500.000/);
    fireEvent.click(screen.getByRole("button", { name: "Comprar" }));
    expect(onBuy).toHaveBeenCalledTimes(1);
  });
});

describe("HousePanel", () => {
  it("shows the wrong code notice when KKE and KV are reduced in one step", () => {
    const base = createInitialState("h1");
    const open: SessionState = {
      ...base,
      world: { ...base.world, codePad: PAD },
    };
    // `KKE` + `KV` en el mismo lote: el teclado desaparece y el contador sube a la vez.
    const closed: SessionState = {
      ...base,
      world: { ...base.world, codePad: null, codeWrongCount: 1 },
    };
    const props = { lang: {} as LangData, onIntent: vi.fn() };
    const { rerender } = render(<HousePanel {...props} state={open} />);
    expect(screen.queryByText("Código incorrecto")).toBeNull();
    rerender(<HousePanel {...props} state={closed} />);
    expect(screen.getByText("Código incorrecto")).toBeTruthy();
    expect(
      screen.getByTestId("code-display").hasAttribute("data-shaking"),
    ).toBe(true);
  });
});
