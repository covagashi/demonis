import type { LangData, PointsShopView } from "@dc/game-core";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { PointsShop, SupportWindow } from "../../src/panels/points-shop";

const LANG: LangData = {
  items: {
    I: {
      u: {
        "2475": { n: "Sombrero Polykrome", t: 16, l: 1, g: 26, p: 0 },
        "8956": { n: "Capa Polykrome", t: 17, l: 1, g: 4, p: 0 },
      },
      t: { "16": { n: "Sombrero" }, "17": { n: "Capa" } },
      ss: {},
    },
  },
} as unknown as LangData;

function makeView(over: Partial<PointsShopView> = {}): PointsShopView {
  return {
    open: true,
    loaded: true,
    articles: [
      { templateId: 2475, points: 400 },
      { templateId: 8956, points: 1200 },
    ],
    balance: 500,
    negative: false,
    buyError: false,
    buyErrorCount: 0,
    support: { code: "PIP-4K7QD", url: "https://ko-fi.com/pippop" },
    ...over,
  };
}

function mountShop(
  view: PointsShopView,
  handlers: Partial<{
    onBuy: (id: number) => void;
    onSupport: () => void;
    onClose: () => void;
  }> = {},
): void {
  render(
    <WindowManager store={memoryStore()}>
      <PointsShop
        view={view}
        lang={LANG}
        onBuy={handlers.onBuy ?? (() => {})}
        onSupport={handlers.onSupport ?? (() => {})}
        onClose={handlers.onClose ?? (() => {})}
      />
    </WindowManager>,
  );
}

describe("PointsShop", () => {
  it("PointsShop: shows balance, prices in points and the cosmetic note", () => {
    mountShop(makeView());
    expect(screen.getByText("Sombrero Polykrome")).toBeTruthy();
    expect(screen.getByText("400 puntos")).toBeTruthy();
    expect(screen.getByText("1 200 puntos")).toBeTruthy();
    expect(
      document.querySelector('[data-part="balance"]')?.textContent,
    ).toMatch(/Saldo:\s*500\s*puntos/);
    expect(screen.getByText(/ninguna ventaja en el juego/)).toBeTruthy();
  });

  it("PointsShop: disables the buy button when points are not enough", () => {
    const onBuy = vi.fn();
    mountShop(makeView(), { onBuy });
    const cheap = screen.getByRole("button", {
      name: "Comprar Sombrero Polykrome",
    });
    const dear = screen.getByRole("button", { name: "Comprar Capa Polykrome" });
    expect(dear.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(dear);
    expect(onBuy).not.toHaveBeenCalled();
    fireEvent.click(cheap);
    expect(onBuy).toHaveBeenCalledWith(2475);
  });

  it("PointsShop: a negative balance blocks everything and explains why", () => {
    const onBuy = vi.fn();
    mountShop(makeView({ balance: -50, negative: true }), { onBuy });
    expect(
      screen.getByText(
        "Tu saldo es negativo por una devolución; no puedes comprar.",
      ),
    ).toBeTruthy();
    for (const button of screen.getAllByRole("button", { name: /^Comprar / })) {
      expect(button.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(button);
    }
    expect(onBuy).not.toHaveBeenCalled();
  });

  it("PointsShop: shows a rejected purchase and the loading state", () => {
    mountShop(makeView({ buyError: true, buyErrorCount: 1 }));
    expect(screen.getByText("No se ha podido comprar")).toBeTruthy();
  });

  it("PointsShop: loading and the support button", () => {
    const onSupport = vi.fn();
    mountShop(makeView({ loaded: false, articles: [] }), { onSupport });
    expect(screen.getByText("Abriendo la tienda...")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Apoyar a Pippop" }));
    expect(onSupport).toHaveBeenCalledTimes(1);
  });
});

describe("SupportWindow", () => {
  const mountSupport = (
    support: { code: string; url: string } | null,
    onOpenUrl: (url: string) => void = () => {},
  ): void => {
    render(
      <WindowManager store={memoryStore()}>
        <SupportWindow
          support={support}
          onOpenUrl={onOpenUrl}
          onClose={() => {}}
        />
      </WindowManager>,
    );
  };

  it("SupportWindow: shows the code, copies it and opens Ko-fi", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const onOpenUrl = vi.fn();
    mountSupport(
      { code: "PIP-4K7QD", url: "https://ko-fi.com/pippop" },
      onOpenUrl,
    );
    expect(screen.getByText(/100 puntos/)).toBeTruthy();
    expect(document.querySelector('[data-part="code"]')?.textContent).toBe(
      "PIP-4K7QD",
    );
    fireEvent.click(screen.getByRole("button", { name: "Copiar" }));
    expect(writeText).toHaveBeenCalledWith("PIP-4K7QD");
    expect(await screen.findByText("Código copiado")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir Ko-fi" }));
    expect(onOpenUrl).toHaveBeenCalledWith("https://ko-fi.com/pippop");
  });

  it("SupportWindow: without EYC there is no code and no Ko-fi button", () => {
    mountSupport(null);
    expect(document.querySelector('[data-part="code"]')).toBeNull();
    expect(screen.queryByRole("button", { name: "Abrir Ko-fi" })).toBeNull();
    expect(document.querySelector('[data-part="off"]')).not.toBeNull();
  });
});
