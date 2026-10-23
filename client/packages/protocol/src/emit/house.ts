import { wireInt } from "./numbers";

/**
 * Emisores de casas, cofres y teclado de código (sprint 24 T5). Fuentes relativas a
 * `02-game/src/`. Números en decimal; la validación es de las intenciones de game-core.
 */
export interface HouseOut {
  /**
   * `KK0|<código>` (entrar o abrir cofre) o `KK1|<código>` (poner código nuevo), `sendKey`
   * (`game/GameClient.java:8497-8531`). `KK0|<n>` también reparte puntos de característica si el
   * servidor abrió el teclado para eso (`get_savestat`, `:8499-8514`).
   */
  code(mode: "enter" | "set", code: string): string;
  /** `KV`: cierra el teclado (`game/GameClient.java:8487-8489`). */
  closeCode(): string;
  /** `hB<precio>`: comprar; el servidor ignora el argumento (`game/GameClient.java:8333-8336`). */
  buy(price: number): string;
  /** `hS<precio>`: poner en venta (`game/GameClient.java:8347-8350`; `HouseManager.java:158`). */
  sell(price: number): string;
  /** `hV`: cierra el diálogo (`game/GameClient.java:8351-8353`). */
  closeDialog(): string;
  /** `hQ<id jugador>`: salir o expulsar de la casa (`game/GameClient.java:8343-8346`). */
  leave(playerId: number): string;
}

export const house: HouseOut = Object.freeze({
  code: (mode: "enter" | "set", code: string) => {
    if (!/^\d+$/.test(code)) {
      throw new Error("KK: el código solo lleva dígitos");
    }
    return `KK${mode === "enter" ? 0 : 1}|${code}`;
  },
  closeCode: () => "KV",
  buy: (price: number) => `hB${wireInt(price, "hB.price")}`,
  sell: (price: number) => `hS${wireInt(price, "hS.price")}`,
  closeDialog: () => "hV",
  leave: (playerId: number) => `hQ${wireInt(playerId, "hQ.id")}`,
});
