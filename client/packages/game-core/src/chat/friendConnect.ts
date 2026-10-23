/**
 * Aviso de conexión de un amigo (sprint 23 T3):
 * `Im0143;<seudónimo> (<b><a href='asfunction:onHref,ShowPlayerPopupMenu,<nombre>'><nombre></a></b>)`
 * (`common/SocketManager.java:1963-1969`, en `02-game/src`). El cliente extrae los nombres por
 * expresión regular y nunca interpreta ni guarda el HTML.
 */

import type { InfoEntry } from "@dc/protocol";

/** Id de `Im` (tipo 0) del aviso de conexión. */
export const FRIEND_CONNECT_INFO_ID = 143;

const CONNECT_RE =
  /^(.*?) \(<b><a href='asfunction:onHref,ShowPlayerPopupMenu,([^']*)'>([^<]*)<\/a><\/b>\)$/;

/** `true` si la entrada es el aviso de conexión de un amigo. */
export function isConnectInfo(info: InfoEntry): boolean {
  return info.type === 0 && info.id === FRIEND_CONNECT_INFO_ID;
}

export interface ConnectWho {
  /** Seudónimo de la cuenta (la clave de `SocialState.friends`). */
  account: string;
  /** Nombre del personaje. */
  name: string;
}

/**
 * Seudónimo y nombre del personaje de un `Im0143`, o `null` si el formato no cuadra o los
 * nombres llevarían marcas de HTML.
 */
export function extractConnectName(info: InfoEntry): ConnectWho | null {
  if (!isConnectInfo(info)) return null;
  const match = CONNECT_RE.exec(info.params.join("~"));
  if (match === null) return null;
  const account = match[1] ?? "";
  const name = match[3] ?? "";
  if (/[<>]/.test(account) || name === "" || account === "") return null;
  return { account, name };
}

/** Texto en español de la línea de evento de chat (canal `e`). */
export function connectLineText(info: InfoEntry): string {
  const who = extractConnectName(info);
  if (who !== null) {
    return `Tu amigo ${who.account} (${who.name}) se ha conectado`;
  }
  // Formato inesperado: nunca se pinta HTML, solo lo que quede sin etiquetas.
  const plain = info.params.join("~").replace(/<[^>]*>/g, "");
  return plain === ""
    ? "Un amigo se ha conectado"
    : `Un amigo se ha conectado (${plain})`;
}
