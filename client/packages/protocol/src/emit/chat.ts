/**
 * Emisores de chat. Fuentes relativas a `02-game/src/`. Formato exacto:
 * sprints/sprint-16-hud.md, «Chat: formatos exactos».
 */
export interface ChatOut {
  /**
   * `BM<destino>|<mensaje>|<datosObjetos>` (`game/GameClient.java:2266-2544`; el servidor lee el
   * destino con `charAt(2)` y el nombre del privado hasta el primer `|`). No limpia el texto:
   * quitar `|` y `ù`, el tope de 200 y de 1000 caracteres y los `°n` son de la intención `say`.
   */
  say(dest: string, message: string, itemsData: string): string;
  /**
   * `cC+<letra>` / `cC-<letra>`: una sola letra por paquete, el servidor lee `charAt(3)`
   * (`game/GameClient.java:2834-2844`); si no es una letra, `RangeError`.
   */
  channel(letter: string, on: boolean): string;
  /**
   * `BS<carita>` (sprint 51, H34): el servidor lee el número tras las dos letras y difunde `cS`
   * (`game/GameClient.java:2227-2228`, `client/Player.java:3192-3203`).
   */
  smiley(id: number): string;
}

// game/GameClient.java:2266-2544
function say(dest: string, message: string, itemsData: string): string {
  return `BM${dest}|${message}|${itemsData}`;
}

// game/GameClient.java:2834-2844
function channel(letter: string, on: boolean): string {
  if ([...letter].length !== 1) {
    throw new RangeError(
      `cC.letter: se esperaba exactamente una letra, llego ${JSON.stringify(letter)}`,
    );
  }
  return `cC${on ? "+" : "-"}${letter}`;
}

// game/GameClient.java:2227-2228; dofus/aks/Chat.as:133-141
function smiley(id: number): string {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new RangeError(`BS.id: se esperaba un entero positivo, llego ${id}`);
  }
  return `BS${id}`;
}

export const chat: ChatOut = Object.freeze({ say, channel, smiley });
