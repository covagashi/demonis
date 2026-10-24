/**
 * Estado y reducer de los logros de Demonis (sprint 27 T3). Fuente: `feature/achievements/
 * AchievementRuntime.java` (relativa a `02-game/src/`); formatos reales en
 * `sprints/reports/sprint-27-t1.md` y goldens en `fixtures/golden/demonis/achievements-*`.
 *
 * `DemonisState.achievements` guarda lo último que mandó el servidor (`ZHA|N`, `L2`, `D`, `R`,
 * `P`). Un paquete con `charId` distinto del personaje de la sesión no cambia el estado
 * (`AchievementRuntime` manda siempre el id del jugador). Las peticiones salen por las
 * intenciones de `intents/achievements.ts`, que pasan por la cola de comandos de chat.
 *
 * Los seguidos (hasta 3 por personaje) se guardan en local con `pinnedStore` sobre
 * `window.dc.store` (clave `demonis.achievements`).
 */

import type {
  AchievementDetailPacket,
  AchievementListPacket,
  AchievementPinnedPacket,
  AchievementRewardsPacket,
  ServerPacket,
} from "@dc/protocol";

import type { SessionState } from "./types";

export type AchievementList = Omit<AchievementListPacket, "kind" | "charId">;
export type AchievementDetail = Omit<
  AchievementDetailPacket,
  "kind" | "charId"
>;
export type AchievementRewards = Omit<
  AchievementRewardsPacket,
  "kind" | "charId"
>;
export type AchievementPinned = Omit<
  AchievementPinnedPacket,
  "kind" | "charId"
>;

/** Última vista pedida con `achievementsList` (para reencolarla tras reclamar). */
export interface AchievementRequest {
  page: number;
  category: number;
  filter: number;
  query: string;
}

export interface AchievementsState {
  /** Logros terminados sin reclamar (`ZHA|N`); `null` hasta el primer paquete. */
  claimable: number | null;
  list: AchievementList | null;
  detail: AchievementDetail | null;
  rewards: AchievementRewards | null;
  pinned: AchievementPinned | null;
  /** Resumen de `ZHA|R` (resultado de `lot`); `null` si venía vacío. */
  lastSummary: string | null;
  requested: AchievementRequest | null;
  /**
   * El servidor respondió por chat que el sistema de logros no está activado
   * (`AchievementRuntime.java:189`; en el game Kotlin, `AchievementRuntime.kt:235`). Vuelve a
   * `false` con cualquier paquete `ZHA`.
   */
  disabled: boolean;
}

export function createAchievementsState(): AchievementsState {
  return {
    claimable: null,
    list: null,
    detail: null,
    rewards: null,
    pinned: null,
    lastSummary: null,
    requested: null,
    disabled: false,
  };
}

/** Máximo de logros seguidos por personaje (`AchievementPresentation.java:21-26`). */
export const ACHIEVEMENT_PINNED_MAX = 3;

/**
 * Mensajes de «sistema de logros no activado». El game Java manda
 * `Le système de succès n'est pas activé.` (`AchievementRuntime.java:189`) y el Kotlin
 * `El sistema de logros no está activado.` (`server/game/src/feature/achievements/
 * AchievementRuntime.kt:235`); llegan por `cs` (`chat.server`) dentro de un `<font>`.
 */
export const ACHIEVEMENTS_DISABLED_NOTICES: readonly string[] = [
  "Le système de succès n'est pas activé.",
  "El sistema de logros no está activado.",
];

function isDisabledNotice(html: string): boolean {
  const text = html.replace(/<[^>]*>/g, "");
  return ACHIEVEMENTS_DISABLED_NOTICES.some((notice) => text.includes(notice));
}

function strip<T extends { kind: string; charId: number }>(
  packet: T,
): Omit<T, "kind" | "charId"> {
  const { kind: _kind, charId: _charId, ...data } = packet;
  return data;
}

function withAchievements(
  state: SessionState,
  achievements: AchievementsState,
): SessionState {
  return { ...state, demonis: { ...state.demonis, achievements } };
}

/**
 * Reducer de los paquetes `ZHA` y del aviso de logros desactivados. Se aplica después del
 * reducer principal (como `reduceFm`).
 */
export function reduceAchievements(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  const current = state.demonis.achievements;
  switch (packet.kind) {
    case "chat.server":
      return isDisabledNotice(packet.html) && !current.disabled
        ? withAchievements(state, { ...current, disabled: true })
        : state;
    case "demonis.achievementCount":
    case "demonis.achievementList":
    case "demonis.achievementDetail":
    case "demonis.achievementRewards":
    case "demonis.achievementPinned":
      break;
    default:
      return state;
  }
  // Un paquete de otro personaje no cambia nada (el servidor lo ignora igual).
  if (state.character === null || packet.charId !== state.character.id) {
    return state;
  }
  const base = { ...current, disabled: false };
  switch (packet.kind) {
    case "demonis.achievementCount":
      return withAchievements(state, { ...base, claimable: packet.claimable });
    case "demonis.achievementList":
      return withAchievements(state, { ...base, list: strip(packet) });
    case "demonis.achievementDetail":
      return withAchievements(state, { ...base, detail: strip(packet) });
    case "demonis.achievementRewards":
      return withAchievements(state, {
        ...base,
        rewards: strip(packet),
        lastSummary: packet.summary === "" ? null : packet.summary,
      });
    case "demonis.achievementPinned":
      return withAchievements(state, { ...base, pinned: strip(packet) });
  }
}

// ---------------------------------------------------------------------------------------------
// Seguidos en local (C2, clave `demonis.achievements`)
// ---------------------------------------------------------------------------------------------

/**
 * Añade o quita `id`. Si ya está, se quita; si no está y ya hay `ACHIEVEMENT_PINNED_MAX`, la lista
 * no cambia (la UI avisa). Devuelve una lista nueva.
 */
export function togglePinned(list: readonly number[], id: number): number[] {
  if (list.includes(id)) return list.filter((x) => x !== id);
  if (list.length >= ACHIEVEMENT_PINNED_MAX) return [...list];
  return [...list, id];
}

/** Clave de C2 que toca el módulo. */
export type AchievementsStoreKey = "demonis.achievements";

/** Lo que `pinnedStore` necesita de `window.dc.store`; `dc.store` encaja tal cual. */
export interface AchievementsStoreBackend {
  get(key: AchievementsStoreKey): Promise<unknown>;
  set(key: AchievementsStoreKey, value: unknown): Promise<void>;
}

/** Valor guardado: `{ [serverId]: { [charId]: number[] } }`. */
export type AchievementsStoreValue = Record<string, Record<string, number[]>>;

export interface PinnedStore {
  /** Seguidos del personaje (vacío si no hay nada o el valor guardado no es válido). */
  load(serverId: number, charId: number): Promise<number[]>;
  /** Guarda los seguidos del personaje sin tocar los de los demás. */
  save(serverId: number, charId: number, ids: readonly number[]): Promise<void>;
}

function cleanIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const ids: number[] = [];
  for (const x of value) {
    if (
      typeof x === "number" &&
      Number.isSafeInteger(x) &&
      x > 0 &&
      !ids.includes(x)
    ) {
      ids.push(x);
    }
  }
  return ids.slice(0, ACHIEVEMENT_PINNED_MAX);
}

function cleanStore(value: unknown): AchievementsStoreValue {
  const result: AchievementsStoreValue = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return result;
  }
  for (const [server, chars] of Object.entries(value)) {
    if (typeof chars !== "object" || chars === null || Array.isArray(chars)) {
      continue;
    }
    const entry: Record<string, number[]> = {};
    for (const [char, ids] of Object.entries(chars))
      entry[char] = cleanIds(ids);
    result[server] = entry;
  }
  return result;
}

/** Seguidos persistidos por servidor y personaje (como mucho 3, sin repetidos). */
export function pinnedStore(backend: AchievementsStoreBackend): PinnedStore {
  // Las escrituras se encadenan para que dos `save` seguidos no pisen el valor del otro.
  let chain: Promise<unknown> = Promise.resolve();
  return {
    async load(serverId, charId) {
      let raw: unknown;
      try {
        raw = await backend.get("demonis.achievements");
      } catch {
        return [];
      }
      return cleanStore(raw)[String(serverId)]?.[String(charId)] ?? [];
    },
    save(serverId, charId, ids) {
      const run = async (): Promise<void> => {
        let raw: unknown;
        try {
          raw = await backend.get("demonis.achievements");
        } catch {
          raw = undefined;
        }
        const value = cleanStore(raw);
        const server = String(serverId);
        value[server] = { ...value[server], [String(charId)]: cleanIds(ids) };
        await backend.set("demonis.achievements", value);
      };
      const next = chain.then(run, run);
      chain = next.catch(() => undefined);
      return next;
    },
  };
}
