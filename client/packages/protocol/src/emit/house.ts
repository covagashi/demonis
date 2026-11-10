import { wireInt } from "./numbers";

/**
 * Emisores de casas, cofres y teclado de código (sprint 24 T5). Fuentes relativas a
 * `02-game/src/`. Números en decimal; la validación es de las intenciones de game-core.
 */
export interface HouseOut {
  /**
   * `KK0|<código>` (entrar o abrir cofre) o `KK1|<código>` (poner código nuevo), `sendKey`
   * (`game/GameClient.java:8517-8551`). `KK0|<n>` también reparte puntos de característica si el
   * servidor abrió el teclado para eso (`get_savestat`, `:8499-8514`).
   */
  code(mode: "enter" | "set", code: string): string;
  /** `KV`: cierra el teclado (`game/GameClient.java:8507-8509`). */
  closeCode(): string;
  /** `hB<precio>`: comprar; el servidor ignora el argumento (`game/GameClient.java:8353-8356`). */
  buy(price: number): string;
  /** `hS<precio>`: poner en venta (`game/GameClient.java:8367-8370`; `HouseManager.java:158`). */
  sell(price: number): string;
  /** `hV`: cierra el diálogo (`game/GameClient.java:8371-8373`). */
  closeDialog(): string;
  /** `hQ<id jugador>`: salir o expulsar de la casa (`game/GameClient.java:8363-8366`). */
  leave(playerId: number): string;
  /**
   * `hG`: pedir el estado de la casa para el gremio; `hG+` compartirla, `hG-` dejar de compartirla
   * y `hG<derechos>` cambiar los derechos en decimal (`game/world/HouseManager.java:245-279`,
   * `Houses.as:25-40`). Solo con la casa elegida en el servidor (`getInHouse`).
   */
  guild(op: "state" | "share" | "unshare"): string;
  guildRights(rights: number): string;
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
  guild: (op: "state" | "share" | "unshare") =>
    op === "share" ? "hG+" : op === "unshare" ? "hG-" : "hG",
  guildRights: (rights: number) => `hG${wireInt(rights, "hG.rights")}`,
});
