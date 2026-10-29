/**
 * Troceo de mensajes y textos `Im` (sprint 16, T2). Puro y sin excepciones: un dato que falta
 * del lang degrada a texto.
 *
 * Fuentes: `ChatManager.parseInlineItems` (`dofus/managers/ChatManager.as:641-643`),
 * `parseInlinePos` (`:657-690`, tope `MAX_POS_REPLACE`) y `dofus/aks/Infos.as:94-215`.
 */

import type { InfoEntry } from "@dc/protocol";

import type { LangData } from "../lang/types";
import { sanitizeServerHtml } from "./sanitize";
import type { ChatPart } from "./types";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

/** Máximo de enlaces de posición por mensaje (`MAX_POS_REPLACE`). */
export const MAX_POS_REPLACE = 10;

const THINK = "!THINK!";

/** Plantilla de objeto del lang `items`: `I.u[id] = { n, l, ... }`. */
function itemTemplate(
  lang: LangData,
  templateId: number,
): { name: string; level: number } {
  const entry = rec(rec(rec(lang.items)?.I)?.u)?.[String(templateId)];
  const r = rec(entry);
  const name = typeof r?.n === "string" ? r.n.trim() : "";
  const level = typeof r?.l === "number" ? r.l : Number(r?.l ?? 0);
  return { name, level: Number.isFinite(level) ? level : 0 };
}

/** Nombre de objeto para los textos `Im`; sin lang, `Objeto <id>`. */
function itemName(lang: LangData, templateId: number): string {
  const { name } = itemTemplate(lang, templateId);
  return name === "" ? `Objeto ${templateId}` : name;
}

function textPart(v: string): ChatPart {
  return { t: "text", v };
}

/**
 * `text` de un `cMK` a partes. `itemsData` = `<id>!<efectos>!<id>!<efectos>...`: `°i` es el par `i`
 * (sin par queda como texto); `[x,y]` y `[x, y]` son posiciones (hasta 10). `*texto*` es un emote
 * y `!THINK!texto` un pensamiento. Sin nombre en el lang el objeto sale con nombre vacío.
 */
export function splitMessage(
  text: string,
  itemsData: string,
  lang: LangData,
): ChatPart[] {
  if (text.startsWith(THINK))
    return [{ t: "think", v: text.slice(THINK.length) }];
  if (text.length >= 2 && text.startsWith("*") && text.endsWith("*")) {
    return [{ t: "emote", v: text.slice(1, -1) }];
  }
  const data = itemsData === "" ? [] : itemsData.split("!");
  const parts: ChatPart[] = [];
  const re = /°(\d+)|\[(-?\d+), ?(-?\d+)\]/g;
  let at = 0;
  let posCount = 0;
  let pending = "";
  const flush = (): void => {
    if (pending !== "") parts.push(textPart(pending));
    pending = "";
  };
  for (let m = re.exec(text); m !== null; m = re.exec(text)) {
    pending += text.slice(at, m.index);
    at = m.index + m[0].length;
    if (m[1] !== undefined) {
      const index = Number(m[1]);
      const idText = data[index * 2];
      const templateId = Number(idText);
      if (idText === undefined || !/^\d+$/.test(idText)) {
        pending += m[0];
        continue;
      }
      const effects = data[index * 2 + 1] ?? "";
      flush();
      const info = itemTemplate(lang, templateId);
      parts.push({
        t: "item",
        templateId,
        effects: effects === "." ? "" : effects,
        name: info.name,
        level: info.level,
      });
    } else if (posCount < MAX_POS_REPLACE) {
      posCount++;
      flush();
      parts.push({ t: "pos", x: Number(m[2]), y: Number(m[3]) });
    } else {
      pending += m[0];
    }
  }
  pending += text.slice(at);
  flush();
  return parts;
}

const INFO_PREFIX = ["INFOS_", "ERROR_", "PVP_", "GUILD_"] as const;

/** Clave lang de una entrada `Im`. */
export function infoKey(entry: InfoEntry): string {
  return `${INFO_PREFIX[entry.type]}${entry.id}`;
}

/**
 * `Im` a texto: clave por tipo, `%1..%n` por los parámetros y, en los ids 21 y 22
 * (`<cantidad>~<idPlantilla>`), el `%2` es el nombre del objeto. Clave inexistente: «Mensaje
 * <clave>» con los parámetros. Los textos `INFOS_`/`ERROR_` del lang salen en francés (backlog).
 */
export function resolveInfo(entry: InfoEntry, lang: LangData): ChatPart[] {
  const key = infoKey(entry);
  const params = [...entry.params];
  if (entry.type === 0 && (entry.id === 21 || entry.id === 22)) {
    const id = Number(params[1]);
    if (Number.isInteger(id)) params[1] = itemName(lang, id);
  }
  const template = rec(lang.lang)?.[key];
  if (typeof template !== "string" || template === "") {
    const suffix = params.length > 0 ? ` (${params.join(", ")})` : "";
    return [textPart(`Mensaje ${key}${suffix}`)];
  }
  // Algunos textos del lang llevan `<b>` (60 de 579): se pintan en negrita, no con la etiqueta a la vista.
  return sanitizeServerHtml(
    template.replace(/%(\d+)/g, (m, n: string) => params[Number(n) - 1] ?? m),
  );
}
