/**
 * Estado y reducer del diario de misiones nativo (sprint 29 T2). Fuente: `game/GameClient.java:
 * 9972-9984`, `quest/Quest.java:139-178` y `feature/frigost/quests/FrigostQuestRuntime.java`
 * (relativas a `02-game/src/`); formatos reales en `sprints/reports/sprint-29-t1.md` y goldens en
 * `fixtures/golden/quest/*`.
 *
 * El servidor no reenvía `QL` solo. Avisa con `Im054` (empezada), `Im055` (objetivo validado) e
 * `Im056` (terminada); las misiones de Frigost no mandan `Im055`/`Im056`: terminan con el `cs`
 * «Misión terminada : …» y el progreso de `.fouiller` con «Búsqueda terminada : …» (T1). Cualquiera
 * de los cuatro deja `stale` en `true`; un `QL` nuevo lo baja. Si el diario está abierto
 * (`open`), `autoReplies` pide `QL` (y `QS<openId>`) con la separación de `questsRefresh`.
 */

import type {
  QuestDetailPacket,
  QuestListEntry,
  ServerPacket,
} from "@dc/protocol";

import type { SessionState } from "./types";

export type QuestEntry = QuestListEntry;
export type QuestDetail = Omit<QuestDetailPacket, "kind">;

export interface QuestsState {
  /** Lista del último `QL`; `null` hasta el primero. */
  list: readonly QuestEntry[] | null;
  /** Último `QS` recibido por misión. */
  details: ReadonlyMap<number, QuestDetail>;
  /** Misión abierta en el diario (`questDetail`); `null` si no hay ninguna. */
  openId: number | null;
  /** El servidor avisó de un cambio y el último `QL` ya no vale. */
  stale: boolean;
  /** El diario está abierto (`questsOpen` hasta `questsClose`): activa el refresco automático. */
  open: boolean;
}

export function createQuestsState(): QuestsState {
  return {
    list: null,
    details: new Map(),
    openId: null,
    stale: false,
    open: false,
  };
}

/** Ids de `Im` que marcan el diario como viejo (tipo información). */
export const QUEST_STALE_INFO_IDS: readonly number[] = [54, 55, 56];

/**
 * Textos de `cs` que marcan el diario como viejo, comparados sin etiquetas, en minúsculas y sin
 * tildes. Es el único sitio donde viven: las misiones de Frigost no mandan `Im055`/`Im056`. El
 * servidor real habla español; los textos del Java original van en francés.
 */
export const QUEST_STALE_NOTICES: readonly string[] = [
  "mision terminada",
  "busqueda terminada",
  "mission terminee",
  "recherche terminee",
];

function normalize(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** El paquete deja el diario desactualizado (`Im054/055/056` o el `cs` de fin de misión/búsqueda). */
export function isQuestStalePacket(packet: ServerPacket): boolean {
  switch (packet.kind) {
    case "info.message":
      return packet.entries.some(
        (e) => e.type === 0 && QUEST_STALE_INFO_IDS.includes(e.id),
      );
    case "chat.server": {
      const text = normalize(packet.html);
      return QUEST_STALE_NOTICES.some((notice) => text.startsWith(notice));
    }
    default:
      return false;
  }
}

function withQuests(state: SessionState, quests: QuestsState): SessionState {
  return { ...state, quests };
}

/** Reducer de `QL`, `QS` y de los avisos que dejan el diario viejo. Se aplica tras el principal. */
export function reduceQuests(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  const current = state.quests;
  switch (packet.kind) {
    case "char.selected":
      return withQuests(state, createQuestsState());
    case "quest.list": {
      const ids = new Set(packet.quests.map((q) => q.id));
      const details = new Map(
        [...current.details].filter(([id]) => ids.has(id)),
      );
      return withQuests(state, {
        ...current,
        list: packet.quests,
        details,
        openId:
          current.openId !== null && ids.has(current.openId)
            ? current.openId
            : null,
        stale: false,
      });
    }
    case "quest.detail": {
      const { kind: _kind, ...detail } = packet;
      const details = new Map(current.details);
      details.set(packet.id, detail);
      return withQuests(state, { ...current, details });
    }
    default:
      return isQuestStalePacket(packet) && !current.stale
        ? withQuests(state, { ...current, stale: true })
        : state;
  }
}
