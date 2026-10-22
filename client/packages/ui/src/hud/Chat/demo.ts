/**
 * Datos de ejemplo del chat para historias y tests (sprint 16, T5): las líneas de la maqueta v8
 * sobre un estado de sesión real, de modo que la vista se prueba con `selectChatLines`.
 */

import type { ChatLine, LangData, SessionState } from "@dc/game-core";
import { selectChatLines } from "@dc/game-core";

import { DEMO_LANG, demoState } from "../demoData";

export const DEMO_CHAT_LANG: LangData = {
  ...DEMO_LANG,
  items: {
    I: {
      u: {
        "468": { n: "Pan de Amakna", l: 1, t: 35 },
        "2411": { n: "Pócima de Recuerdo", l: 1, t: 12 },
      },
    },
  },
} as unknown as LangData;

const TYPES: Readonly<Record<number, string>> = { 468: "Pan", 2411: "Pócima" };

export function demoItemType(templateId: number): string | undefined {
  return TYPES[templateId];
}

let id = 0;
function msg(
  channel: string,
  kind: ChatLine["kind"],
  sender: string,
  text: string,
  itemsData = "",
): ChatLine {
  id += 1;
  return {
    id,
    at: 1_000 * id,
    channel,
    kind,
    senderId: id,
    senderName: sender,
    parts: [],
    text,
    itemsData,
  };
}
function local(kind: ChatLine["kind"], text: string): ChatLine {
  id += 1;
  return {
    id,
    at: 1_000 * id,
    channel: "",
    kind,
    parts: [{ t: "text", v: text }],
  };
}

export function demoChatLines(): ChatLine[] {
  id = 0;
  return [
    local(
      "info",
      "Bienvenido a Pippop. Recuerda: nunca compartas tu contraseña con nadie.",
    ),
    local("info", "Tu conexión anterior fue el 16/10/2026 a las 22:14."),
    local(
      "event",
      "(Evento) El WorldBoss Bouftou Real aparecerá en Astrub dentro de 10 minutos.",
    ),
    msg(
      "*",
      "message",
      "Kerubim",
      "¿alguien para la mazmorra de los jalatós? Estoy en [4,-19]",
    ),
    msg(":", "message", "Bellatix", "vendo °0 x100, 2 kamas cada uno", "468!."),
    msg("$", "message", "Erasmia", "voy hacia el zaap"),
    msg("F", "whisperFrom", "Nelweyn", "¿me pasas una °0?", "2411!."),
    msg("%", "message", "Tozkadu", "¡he subido a nivel 13!"),
    msg(
      "?",
      "message",
      "Kwakito",
      "el gremio Los Jalatós busca miembros de nivel 60 o más",
    ),
    msg("*", "emote", "Aldebrand", "*se estira y bosteza.*"),
    local("error", "No puedes usar este objeto en este momento."),
  ];
}

export const DEMO_CHANNELS = "*#%!pi$:?^";

/** Estado de sesión del personaje de la maqueta con `lines` en el chat. */
export function demoChatState(
  lines: readonly ChatLine[] = demoChatLines(),
  channels: string = DEMO_CHANNELS,
): SessionState {
  const base = demoState();
  return { ...base, chat: { ...base.chat, lines, channels } };
}

export function demoSelectedLines(state: SessionState): readonly ChatLine[] {
  return selectChatLines(state, DEMO_CHAT_LANG);
}
