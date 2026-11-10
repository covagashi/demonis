/**
 * Bocadillos y caritas sobre la cabeza (sprint 51, H34 y H57). El reducer guarda los últimos
 * `MAX_CHAT_OVERHEADS` en `ChatState.overheads` con un `seq` creciente; la vista pinta los que aún
 * no ha pintado. Puro y sin DOM.
 */

import type { LangData } from "../lang/types";
import type { ChatState, SessionState } from "../state/types";
import { splitMessage } from "./inline";
import type { ChatOverhead, ChatPart } from "./types";

/** Tope de la cola: de sobra para los mensajes de un mapa entre dos fotogramas. */
export const MAX_CHAT_OVERHEADS = 20;

/** Lo que dura un bocadillo: 4 s más 50 ms por carácter (`Bubble.as:31-33`, `Constants.as:32-33`). */
export function bubbleDurationMs(text: string): number {
  return 4000 + text.length * 50;
}

/** Lo que dura una carita sobre la cabeza (`SMILEY_DELAY`, `dofus/Constants.as:159`). */
export const SMILEY_DURATION_MS = 3000;

type NewOverhead =
  | Omit<Extract<ChatOverhead, { kind: "say" | "think" }>, "seq">
  | Omit<Extract<ChatOverhead, { kind: "smiley" }>, "seq">;

/** `chat` con `item` al final de la cola (y el más antiguo fuera si se pasa del tope). */
export function pushOverhead(chat: ChatState, item: NewOverhead): ChatState {
  const list = chat.overheads ?? [];
  const seq = (list[list.length - 1]?.seq ?? 0) + 1;
  const next = [...list, { ...item, seq } as ChatOverhead];
  return {
    ...chat,
    overheads:
      next.length > MAX_CHAT_OVERHEADS
        ? next.slice(next.length - MAX_CHAT_OVERHEADS)
        : next,
  };
}

/**
 * Texto del bocadillo de un emote `*texto*` (`Chat.as:350-356`): sin el punto final (salvo puntos
 * suspensivos) y con la primera letra en mayúscula, entre asteriscos.
 */
export function emoteBubbleText(raw: string): string {
  const trimmed =
    raw.charAt(raw.length - 2) === "." && raw.charAt(raw.length - 3) !== "."
      ? `${raw.slice(0, -2)}*`
      : raw;
  return `*${trimmed.charAt(1).toUpperCase()}${trimmed.slice(2)}`;
}

/**
 * ¿Lleva bocadillo un `cMK` del canal general? Solo si quien habla está en el mapa y no hay una
 * pelea en curso (`!Game.isRunning`, `Chat.as:351,366,381`); la colocación sí los enseña.
 */
export function wantsBubble(state: SessionState, senderId: number): boolean {
  if (state.fight !== null && state.fight.phase === "active") return false;
  return state.actors.has(senderId);
}

/** Bocadillo o carita listo para pintar: texto ya resuelto con el lang. */
export type OverheadView =
  | {
      seq: number;
      actorId: number;
      kind: "say" | "think";
      text: string;
      durationMs: number;
    }
  | {
      seq: number;
      actorId: number;
      kind: "smiley";
      smiley: number;
      durationMs: number;
    };

function plain(parts: readonly ChatPart[]): string {
  return parts
    .map((p) => {
      switch (p.t) {
        case "item":
          return `[${p.name}]`;
        case "pos":
          return `[${p.x}, ${p.y}]`;
        case "emote":
          return `*${p.v}*`;
        default:
          return p.v;
      }
    })
    .join("");
}

/**
 * Bocadillos y caritas de la cola posteriores a `afterSeq`, con los objetos enlazados resueltos
 * (`[nombre]`). `censor` (opcional) filtra el texto como `applyInputCensorship`.
 */
export function selectOverheads(
  state: SessionState,
  lang: LangData,
  afterSeq: number,
  censor?: (text: string) => string,
): OverheadView[] {
  const out: OverheadView[] = [];
  for (const o of state.chat.overheads ?? []) {
    if (o.seq <= afterSeq) continue;
    if (o.kind === "smiley") {
      out.push({ ...o, durationMs: SMILEY_DURATION_MS });
      continue;
    }
    const resolved = plain(splitMessage(o.text, o.itemsData, lang));
    const text = censor === undefined ? resolved : censor(resolved);
    out.push({
      seq: o.seq,
      actorId: o.actorId,
      kind: o.kind,
      text,
      durationMs: bubbleDurationMs(text),
    });
  }
  return out;
}

/** `seq` del último bocadillo o carita de la cola; 0 sin ninguno. */
export function lastOverheadSeq(state: SessionState): number {
  const list = state.chat.overheads ?? [];
  return list[list.length - 1]?.seq ?? 0;
}
