/**
 * Intención de oficios (sprint 21 T5). Fuente: `JO<indiceCliente>|<bits>|<casillas>`,
 * `game/GameClient.java:8462-8476` (`02-game/src`); el servidor ignora un índice desconocido y
 * contesta con el `JO` que acaba de guardar.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type { IntentOutcome, SetJobOptionsIntent } from "./types";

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
