import type { FamilyEntry } from "../entry";
import { fail, int, rest } from "../fields";

/**
 * Familia `chat`: chat, canales y mensajes informativos del servidor (`cMK`, `cME`, `cs`, `cC`,
 * `Im`, `M`, `IC`). Fuentes relativas a `02-game/src/` (Demonis 1.8.102). Formato exacto:
 * sprints/sprint-16-hud.md, «Chat: formatos exactos» y T1.
 */

/**
 * `cMK<canal>|<idEmisor>|<nombre>|<mensaje>[|<datosObjetos>]`. `channel` es `""` (general), `F`
 * (privado recibido), `T` (privado enviado), `#`, `$`, `%`, `!`, `:`, `?`, `^`, `@` o `e`.
 * `itemsData` es todo lo que sigue al cuarto `|` (`""` si no hay): el servidor no reenvía los
 * datos de objetos en el canal general (`GameClient.java:2303`).
 */
export interface ChatMessagePacket {
  kind: "chat.message";
  channel: string;
  senderId: number;
  senderName: string;
  text: string;
  itemsData: string;
}

/** `cME<código><nombre>`: `f<nombre>` = no conectado; el AS2 conoce también `S`, `e` y `n`. */
export interface ChatErrorPacket {
  kind: "chat.error";
  code: string;
  name: string;
}

/** `cs<html>`; en la práctica `<font color='#RRGGBB'>texto</font>`. Va sin tocar. */
export interface ChatServerPacket {
  kind: "chat.server";
  html: string;
}

/** `cC<+|-><letras>`: canales activados o desactivados. */
export interface ChatChannelsPacket {
  kind: "chat.channels";
  on: boolean;
  letters: string;
}

/** Una entrada de `Im`: tipo 0 info, 1 error, 2 pvp, 3 gremio. */
export interface InfoEntry {
  type: 0 | 1 | 2 | 3;
  id: number;
  params: string[];
}

/** `Im<tipo><id>[;<p1~p2~...>]`, varias entradas separadas por `|`. */
export interface InfoMessagePacket {
  kind: "info.message";
  entries: InfoEntry[];
}

/** `M<raw>`: mensaje de servidor (`M1<id>|...`, `M10` = antiflood, `M145|texto`). */
export interface InfoServerPacket {
  kind: "info.server";
  raw: string;
}

/** `IC<x>|<y>` pone la brújula; `IC|` la quita. */
export type InfoCompassPacket =
  | { kind: "info.compass"; x: number; y: number }
  | { kind: "info.compass"; clear: true };

/**
 * `cS<id>|<carita>`: carita de un actor (sprint 51, H34). El servidor la difunde al mapa o a la
 * pelea (`common/SocketManager.java:1155-1159,1556-1567`; `client/Player.java:3192-3203`).
 */
export interface ChatSmileyPacket {
  kind: "chat.smiley";
  actorId: number;
  smiley: number;
}

export type ChatPacket =
  | ChatMessagePacket
  | ChatSmileyPacket
  | ChatErrorPacket
  | ChatServerPacket
  | ChatChannelsPacket
  | InfoMessagePacket
  | InfoServerPacket
  | InfoCompassPacket;

// common/SocketManager.java:1274-1277,1291-1296,1750,2557 (el AS2 lee el canal en
// `charAt(0)`, `dofus/aks/Chat.as:216-222`)
function parseMessage(line: string): ChatMessagePacket {
  const parts = rest(line, "cMK").split("|");
  if (parts.length < 4) {
    fail(`cMK: se esperaban al menos 4 campos, llegaron ${parts.length}`);
  }
  const [channel = "", id, name, text] = parts;
  return {
    kind: "chat.message",
    channel,
    senderId: int(id, "cMK.senderId"),
    senderName: name ?? "",
    text: text ?? "",
    itemsData: parts.slice(4).join("|"),
  };
}

// common/SocketManager.java:1155-1159,1556-1567; dofus/aks/Chat.as:438-451
function parseSmiley(line: string): ChatSmileyPacket {
  const [id, smiley] = rest(line, "cS").split("|");
  return {
    kind: "chat.smiley",
    actorId: int(id, "cS.actorId"),
    smiley: int(smiley, "cS.smiley"),
  };
}

// common/SocketManager.java:1413-1417; dofus/aks/Chat.as:199-215
function parseError(line: string): ChatErrorPacket {
  const body = rest(line, "cME");
  if (body.length === 0) fail("cME: falta el código");
  return { kind: "chat.error", code: body.charAt(0), name: body.slice(1) };
}

// common/SocketManager.java:797-810
function parseServerText(line: string): ChatServerPacket {
  return { kind: "chat.server", html: rest(line, "cs") };
}

// common/SocketManager.java:287-291,2102-2106; game/GameClient.java:2834-2844
function parseChannels(line: string): ChatChannelsPacket {
  const body = rest(line, "cC");
  const sign = body.charAt(0);
  if (sign !== "+" && sign !== "-") {
    fail(`cC: se esperaba + o -, llego ${JSON.stringify(sign)}`);
  }
  return { kind: "chat.channels", on: sign === "+", letters: body.slice(1) };
}

// common/SocketManager.java:758-792,2649-2664; dofus/aks/Infos.as:94-215
function parseInfoMessage(line: string): InfoMessagePacket {
  const entries = rest(line, "Im")
    .split("|")
    .map((entry): InfoEntry => {
      const type = entry.charAt(0);
      if (type !== "0" && type !== "1" && type !== "2" && type !== "3") {
        fail(`Im: tipo desconocido ${JSON.stringify(type)}`);
      }
      const semi = entry.indexOf(";");
      const idText = semi === -1 ? entry.slice(1) : entry.slice(1, semi);
      const params = semi === -1 ? "" : entry.slice(semi + 1);
      return {
        type: Number(type) as InfoEntry["type"],
        id: int(idText, "Im.id"),
        params: params === "" ? [] : params.split("~"),
      };
    });
  return { kind: "info.message", entries };
}

// common/SocketManager.java:2211-2214,2239-2242,2671-2674
function parseInfoServer(line: string): InfoServerPacket {
  return { kind: "info.server", raw: rest(line, "M") };
}

// common/SocketManager.java:2379-2395
function parseCompass(line: string): InfoCompassPacket {
  const body = rest(line, "IC");
  if (body === "|") return { kind: "info.compass", clear: true };
  const [x, y, ...more] = body.split("|");
  if (more.length > 0) fail("IC: sobran campos");
  return {
    kind: "info.compass",
    x: int(x, "IC.x"),
    y: int(y, "IC.y"),
  };
}

/** Entradas de la familia. */
export const CHAT_ENTRIES: readonly FamilyEntry<ChatPacket>[] = [
  {
    prefix: "cMK",
    kind: "chat.message",
    source:
      "common/SocketManager.java:1274-1277,1291-1296,1750,2557; game/GameClient.java:2303,2325,2539-2540",
    parse: parseMessage,
  },
  {
    prefix: "cS",
    kind: "chat.smiley",
    source: "common/SocketManager.java:1155-1159,1556-1567",
    parse: parseSmiley,
  },
  {
    prefix: "cME",
    kind: "chat.error",
    source: "common/SocketManager.java:1413-1417",
    parse: parseError,
  },
  {
    prefix: "cs",
    kind: "chat.server",
    source: "common/SocketManager.java:797-810",
    parse: parseServerText,
  },
  {
    prefix: "cC",
    kind: "chat.channels",
    source:
      "common/SocketManager.java:287-291,2102-2106; client/Player.java:2446",
    parse: parseChannels,
  },
  {
    prefix: "Im",
    kind: "info.message",
    source: "common/SocketManager.java:758-792,2649-2664",
    parse: parseInfoMessage,
  },
  {
    prefix: "M",
    kind: "info.server",
    source:
      "common/SocketManager.java:2211-2214,2239-2242,2671-2674; game/GameClient.java:2293-2295",
    parse: parseInfoServer,
  },
  {
    prefix: "IC",
    kind: "info.compass",
    source: "common/SocketManager.java:2379-2395",
    parse: parseCompass,
  },
];
