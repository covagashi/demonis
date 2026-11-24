/**
 * Intenciones de logros (sprint 27 T3). Todas devuelven efectos `{ type: "command", text, key? }`
 * que ejecuta la cola de comandos de la sesión (`intents/commands.ts`, T2): el antiflood del canal
 * general (500 ms) y el de `.succes` (150 ms) los resuelve la cola. El texto del comando lo arma
 * `out.demonis.achievementCommand`. Fuente: `feature/achievements/AchievementRuntime.java:202-220`.
 */

import { type AchievementArgs, out } from "@dc/protocol";

import type { Effect } from "../session/autoReplies";
import type { AchievementRequest } from "../state/achievements";
import type { SessionState } from "../state/types";
import { runCommandIntent, splitIdList } from "./commands";
import { refuse } from "./login";
import type {
  AchievementClaimAllIntent,
  AchievementClaimIntent,
  AchievementDetailIntent,
  AchievementPinnedRefreshIntent,
  AchievementRewardsIntent,
  AchievementsListIntent,
  AchievementsOpenIntent,
  IntentOutcome,
} from "./types";

/** Teclas de deduplicación de la cola (una petición pendiente por tecla). */
export const ACHIEVEMENT_KEYS = {
  list: "ach.list",
  detail: "ach.detail",
  rewards: "ach.rewards",
  pinned: "ach.pinned",
} as const;

/** Rangos del servidor (`AchievementRuntime.java:222-224`). */
const PAGE_MAX = 999;
const FILTER_MAX = 7;
/** Tope de ids en `lot` y en `suivis` (`AchievementPresentation.java:21-26`). */
export const ACHIEVEMENT_BATCH_MAX = 256;
export const ACHIEVEMENT_PINNED_REFRESH_MAX = 3;
/** Mapa donde el servidor no deja reclamar (`AchievementRuntime.java:164`). */
const NO_CLAIM_MAP = 13000;

const isCount = (n: unknown, max: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;
// `[1-9][0-9]{0,8}` (`AchievementPresentation.java:21`)
const isAchievementId = (n: unknown): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 999_999_999;

type Pending = { text: string; key?: string };

/** Pasa cada comando por `runCommandIntent` (charset, longitud, canal `*`) y junta los efectos. */
function commands(
  state: SessionState,
  next: SessionState,
  list: readonly Pending[],
  now: number,
): IntentOutcome {
  const effects: Effect[] = [];
  for (const c of list) {
    const o = runCommandIntent(
      state,
      c.key === undefined
        ? { type: "runCommand", text: c.text }
        : { type: "runCommand", text: c.text, key: c.key },
      now,
    );
    if (!o.result.ok) return refuse(state, o.result.reason);
    effects.push(...o.effects);
  }
  return { result: { ok: true }, state: next, effects };
}

function withRequested(
  state: SessionState,
  requested: AchievementRequest,
): SessionState {
  return {
    ...state,
    demonis: {
      ...state.demonis,
      achievements: { ...state.demonis.achievements, requested },
    },
  };
}

function listCommand(request: AchievementRequest): Pending {
  const args: AchievementArgs =
    request.query === ""
      ? {
          kind: "list",
          page: request.page,
          category: request.category,
          filter: request.filter,
        }
      : { kind: "list", ...request };
  return {
    text: out.demonis.achievementCommand(args),
    key: ACHIEVEMENT_KEYS.list,
  };
}

function ready(state: SessionState): boolean {
  return state.phase === "world" && state.character !== null;
}

/** El servidor no deja reclamar en combate, en intercambio ni en el mapa 13000. */
function claimBlocked(state: SessionState): boolean {
  return (
    state.fight !== null ||
    state.exchange !== null ||
    state.map?.id === NO_CLAIM_MAP
  );
}

/** `.succes`: abre la vista por defecto (página 0, Síntesis, sin filtro). */
export function achievementsOpenIntent(
  state: SessionState,
  _intent: AchievementsOpenIntent,
  now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  return commands(
    state,
    withRequested(state, { page: 0, category: 0, filter: 0, query: "" }),
    [
      {
        text: out.demonis.achievementCommand({ kind: "open" }),
        key: ACHIEVEMENT_KEYS.list,
      },
    ],
    now,
  );
}

/** `.succes <p> <c> <f> [<query>]`. Valida rangos; la categoría contra la lista si ya hay una. */
export function achievementsListIntent(
  state: SessionState,
  intent: AchievementsListIntent,
  now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  const { page, category, filter } = intent;
  const query = intent.query ?? "";
  const categories = state.demonis.achievements.list?.categories.length;
  if (
    !isCount(page, PAGE_MAX) ||
    !isCount(filter, FILTER_MAX) ||
    !isCount(category, categories === undefined ? 999 : categories - 1) ||
    typeof query !== "string"
  ) {
    return refuse(state, "invalid");
  }
  const requested = { page, category, filter, query };
  return commands(
    state,
    withRequested(state, requested),
    [listCommand(requested)],
    now,
  );
}

/** `.succes voir <id>`. */
export function achievementDetailIntent(
  state: SessionState,
  intent: AchievementDetailIntent,
  now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  if (!isAchievementId(intent.id)) return refuse(state, "invalid");
  return commands(
    state,
    state,
    [
      {
        text: out.demonis.achievementCommand({ kind: "detail", id: intent.id }),
        key: ACHIEVEMENT_KEYS.detail,
      },
    ],
    now,
  );
}

/** `.succes recompenses`. */
export function achievementRewardsIntent(
  state: SessionState,
  _intent: AchievementRewardsIntent,
  now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  return commands(
    state,
    state,
    [
      {
        text: out.demonis.achievementCommand({ kind: "rewards" }),
        key: ACHIEVEMENT_KEYS.rewards,
      },
    ],
    now,
  );
}

/**
 * `.succes recuperer <id>` y, detrás, la vista actual (`requested`): el servidor responde con la
 * página 0 de Síntesis aunque el usuario mire otra categoría.
 */
export function achievementClaimIntent(
  state: SessionState,
  intent: AchievementClaimIntent,
  now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  if (!isAchievementId(intent.id)) return refuse(state, "invalid");
  if (claimBlocked(state)) return refuse(state, "busy");
  const requested = state.demonis.achievements.requested;
  return commands(
    state,
    state,
    [
      {
        text: out.demonis.achievementCommand({ kind: "claim", id: intent.id }),
      },
      ...(requested === null ? [] : [listCommand(requested)]),
    ],
    now,
  );
}

/**
 * `.succes lot <ids>` partido en comandos de 200 caracteres como máximo (sin `key`) y, detrás, la
 * vista actual (`requested`): el servidor solo contesta al lote con `ZHA|N` y `ZHA|R`
 * (`AchievementRuntime.java:181-193`), y sin relista la ventana seguía ofreciendo «Reclamar» en lo
 * ya recuperado (sprint 63, T9).
 */
export function achievementClaimAllIntent(
  state: SessionState,
  intent: AchievementClaimAllIntent,
  now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  const ids = intent.ids;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isAchievementId)) {
    return refuse(state, "invalid");
  }
  if (ids.length > ACHIEVEMENT_BATCH_MAX) return refuse(state, "limit");
  if (claimBlocked(state)) return refuse(state, "busy");
  const prefix = out.demonis.achievementCommand({
    kind: "claimBatch",
    ids: [],
  });
  const requested = state.demonis.achievements.requested;
  return commands(
    state,
    state,
    [
      ...splitIdList(prefix.trimEnd(), ids).map((text) => ({ text })),
      ...(requested === null ? [] : [listCommand(requested)]),
    ],
    now,
  );
}

/**
 * `.succes suivis <ids>` (1 a 3 ids). Con la lista vacía no se manda nada: el estado `pinned`
 * se vacía en local.
 */
export function achievementPinnedRefreshIntent(
  state: SessionState,
  intent: AchievementPinnedRefreshIntent,
  now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  const ids = intent.ids;
  if (
    !Array.isArray(ids) ||
    ids.length > ACHIEVEMENT_PINNED_REFRESH_MAX ||
    !ids.every(isAchievementId)
  ) {
    return refuse(state, "invalid");
  }
  if (ids.length === 0) {
    return {
      result: { ok: true },
      state: {
        ...state,
        demonis: {
          ...state.demonis,
          achievements: {
            ...state.demonis.achievements,
            pinned: { entries: [] },
          },
        },
      },
      effects: [],
    };
  }
  return commands(
    state,
    state,
    [
      {
        text: out.demonis.achievementCommand({ kind: "pinned", ids }),
        key: ACHIEVEMENT_KEYS.pinned,
      },
    ],
    now,
  );
}
