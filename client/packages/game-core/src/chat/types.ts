/** Tipos del chat (sprint 16, T1; C4 `ChatState`). */

/**
 * Trozo de una línea de chat. T1 solo produce `text`; T2 (troceo: enlaces de objeto, de posición,
 * emotes) amplía esta unión con sus variantes. Nunca se guarda HTML.
 */
export type ChatPart = { t: "text"; v: string };

export type ChatLineKind =
  | "message"
  | "emote"
  | "think"
  | "info"
  | "error"
  | "server"
  | "pvp"
  | "guild"
  | "event"
  | "whisperFrom"
  | "whisperTo";

/** Una línea del chat. `channel` es la letra de red; el general se guarda como `*`. */
export interface ChatLine {
  id: number;
  at: number;
  channel: string;
  kind: ChatLineKind;
  senderId?: number;
  senderName?: string;
  parts: ChatPart[];
}

/** Objeto enlazado en un mensaje: `[name]` en el texto, `templateId` y efectos de red. */
export interface ChatItemRef {
  templateId: number;
  name: string;
  /** Efectos comprimidos del objeto (`76#b#0#0#0d0+11`); sin ellos se manda `.`. */
  effects?: string;
}
