/** Tipos del chat (sprint 16, T1; C4 `ChatState`). */

import type { InfoEntry } from "@dc/protocol";

/**
 * Trozo de una línea de chat (T2). Nunca se guarda HTML: el color y el formato del `cs` del
 * servidor son datos de la parte `text`, que el renderer traduce a su estilo.
 */
export type ChatPart =
  | {
      t: "text";
      v: string;
      /** `#RRGGBB` del `<font color>` del servidor. */
      color?: string;
      bold?: true;
      italic?: true;
      underline?: true;
    }
  | {
      t: "item";
      templateId: number;
      /** Efectos comprimidos de red (`76#b#0#0#0d0+11`); vacío si no hay (`.`). */
      effects: string;
      name: string;
      level: number;
    }
  | { t: "pos"; x: number; y: number }
  | { t: "emote"; v: string }
  | { t: "think"; v: string }
  /**
   * Sprint 18: enlace que reabre el último resultado de pelea (`SessionState.lastFightResult`);
   * `v` = texto del enlace. Lo produce `fightLogLines` con el hito `end` (T2) y lo hace
   * clicable `ChatLog` (T6).
   */
  | { t: "fightResult"; v: string }
  /**
   * Sprint 49: enlace que abre la pestaña Recaudadores del gremio (`asfunction:onHref,
   * OpenGuildTaxCollectors` del aviso de ataque, `Guild.as:819`).
   */
  | { t: "guildCollectors"; v: string };

/**
 * Parámetro de un texto del lang: tal cual, el nombre de un recaudador (lang `names`) o el de un
 * área (`maps.MA.a[id].n`; -1 o desconocida, `UNKNOWN_AREA`, sprint 52).
 */
export type ChatLangParam =
  | string
  | number
  | { collector: [number, number] }
  | { area: number };

/**
 * Texto del lang de una línea local (sprint 49): `key` de `lang.lang` con sus `%1..%n`. `fallback`
 * es la plantilla en español si el lang no la tiene; `link` convierte la línea en un enlace.
 */
export interface ChatLangText {
  key: string;
  params: readonly ChatLangParam[];
  fallback: string;
  link?: "guildCollectors";
}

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
  | "whisperTo"
  /** Sprint 18: mensaje de pelea (`fightLogLines`), color `--c-chat-info`. */
  | "fight";

/** Una línea del chat. `channel` es la letra de red; el general se guarda como `*`. */
export interface ChatLine {
  id: number;
  at: number;
  channel: string;
  kind: ChatLineKind;
  senderId?: number;
  senderName?: string;
  /**
   * Partes ya troceadas sin lang (el nombre de un objeto enlazado sale vacío). El renderer usa
   * `selectChatLines(state, lang)`, que las rehace con el lang a partir de `text`/`itemsData`/`info`.
   */
  parts: ChatPart[];
  /** Texto de red de un `cMK` (sin el marcador de emote o pensamiento), para re-trocear con lang. */
  text?: string;
  /** Datos de objetos de un `cMK` (`<id>!<efectos>!...`). */
  itemsData?: string;
  /** Entrada `Im` de origen, para resolverla con el lang. */
  info?: InfoEntry;
  /** Texto del lang de un aviso local (sprint 49), para resolverlo con el lang. */
  langText?: ChatLangText;
}

/**
 * Lo que se pinta encima de la cabeza de un actor (sprint 51): el bocadillo de quien habla o
 * piensa en el canal del mapa (`Chat.as:354-384`, `addSpriteBubble`) y la carita de `cS`
 * (`Chat.as:438-451`, `SmileyOverHead`). `seq` crece con cada uno; la vista pinta los nuevos.
 */
export type ChatOverhead =
  | {
      seq: number;
      actorId: number;
      kind: "say" | "think";
      /** Texto de red (con los `°n` de los objetos) y sus datos, para resolverlo con el lang. */
      text: string;
      itemsData: string;
    }
  | { seq: number; actorId: number; kind: "smiley"; smiley: number };

/** Objeto enlazado en un mensaje: `[name]` en el texto, `templateId` y efectos de red. */
export interface ChatItemRef {
  templateId: number;
  name: string;
  /** Efectos comprimidos del objeto (`76#b#0#0#0d0+11`); sin ellos se manda `.`. */
  effects?: string;
}
