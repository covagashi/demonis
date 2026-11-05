/**
 * Precios de los objetos que cobra y paga el servidor (sprint 22, pregunta 5): `item_template.prix`
 * por plantilla, desde `<assetsBaseUrl>data/item-prices.json` (etapa `pnpm pipeline item-prices`).
 * Si no se puede leer, devuelve `null` con un aviso y la tienda cae al `p` del lang marcado como
 * «Precio sin confirmar».
 */

import type { ItemPrices } from "@dc/ui";

export async function loadItemPrices(
  assetsBaseUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  warn: (message: string) => void = (m) => console.warn(m),
): Promise<ItemPrices | null> {
  const url = `${assetsBaseUrl}data/item-prices.json`;
  try {
    const res = await fetcher(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as unknown;
    if (data === null || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("no es un objeto");
    }
    return data as ItemPrices;
  } catch (error) {
    warn(
      `precios: no se pudo leer ${url}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}
