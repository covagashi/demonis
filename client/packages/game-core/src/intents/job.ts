/**
 * Intención de oficios (sprint 21 T5). Fuente: `JO<indiceCliente>|<bits>|<casillas>`,
 * `game/GameClient.java:8482-8496` (`02-game/src`); el servidor ignora un índice desconocido y
 * contesta con el `JO` que acaba de guardar.
 */

import { out } from "@dc/protocol";

import { startCrafterSearch } from "../state/crafters";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  FindCraftersIntent,
  IntentOutcome,
  SetJobOptionsIntent,
  SetPublicModeIntent,
} from "./types";

export function setJobOptionsIntent(
  state: SessionState,
  intent: SetJobOptionsIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const { publicSlots } = intent;
  if (
    !Number.isSafeInteger(publicSlots) ||
    publicSlots < 0 ||
    typeof intent.cheap !== "boolean" ||
    typeof intent.freeOnFail !== "boolean" ||
    typeof intent.noResource !== "boolean"
  ) {
    return refuse(state, "invalid");
  }
  const job = state.jobs.list.find((j) => j.jobId === intent.jobId);
  if (job === undefined) return refuse(state, "notFound");
  const bits =
    (intent.cheap ? 1 : 0) +
    (intent.freeOnFail ? 2 : 0) +
    (intent.noResource ? 4 : 0);
  return {
    result: { ok: true },
    state,
    effects: [
      {
        type: "send",
        line: out.job.options(job.clientIndex, bits, publicSlots),
      },
    ],
  };
}

/**
 * `EJF<oficio>` (sprint 48, H39): solo con el libro abierto (`ECK14`) y con un oficio de su lista.
 * Vacía la lista local: el servidor manda las filas nuevas (`game/GameClient.java:5887-5923`).
 */
export function findCraftersIntent(
  state: SessionState,
  intent: FindCraftersIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  const book = state.world.crafterBook;
  if (book === null) return refuse(state, "notFound");
  if (!book.jobs.includes(intent.jobId)) return refuse(state, "invalid");
  return {
    result: { ok: true },
    state: startCrafterSearch(state, intent.jobId),
    effects: [{ type: "send", line: out.job.findCrafters(intent.jobId) }],
  };
}

/** `EW+`/`EW-` (sprint 48, H39; `game/GameClient.java:5925-5957`): fuera de pelea. */
export function setPublicModeIntent(
  state: SessionState,
  intent: SetPublicModeIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (typeof intent.enabled !== "boolean") return refuse(state, "invalid");
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.job.publicMode(intent.enabled) }],
  };
}
