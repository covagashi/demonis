import { describe, expect, it, vi } from "vitest";

import { loadItemPrices } from "../../src/renderer/session/itemPrices";

describe("loadItemPrices", () => {
  it("lee data/item-prices.json de assets", async () => {
    const fetcher = vi.fn(async (url: string) => {
      expect(url).toBe("dca://assets/data/item-prices.json");
      return new Response(JSON.stringify({ "311": 40 }));
    });
    expect(await loadItemPrices("dca://assets/", fetcher)).toEqual({
      "311": 40,
    });
  });

  it("devuelve null con aviso si falta o no es un objeto", async () => {
    const warn = vi.fn();
    expect(
      await loadItemPrices(
        "dca://assets/",
        async () => new Response("", { status: 404 }),
        warn,
      ),
    ).toBeNull();
    expect(
      await loadItemPrices(
        "dca://assets/",
        async () => new Response("[1]"),
        warn,
      ),
    ).toBeNull();
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
