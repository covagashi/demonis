/**
 * Intenciones de la fabricación con bolsa y banco (sprint 48, H58; `feature/craft/
 * BankCraftRuntime.java:50-93`). `bankCraftRead` -> `YCF|S` (lo manda la ventana al abrir el
 * taller, como el Flash), `bankCraftMake` -> `YCF|C|<sesión>|<seq+1>|<plantilla>|<n>|<firma>`. El
 * `YCF|X|<sesión>` va delante del `EV` de `leaveExchange` (`bankCraftCloseLine`).
 */

import { out } from "@dc/protocol";

import { BANK_CRAFT_MAX_COUNT } from "../state/bankCraft";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  BankCraftMakeIntent,
  BankCraftReadIntent,
  IntentOutcome,
} from "./types";

/** Runa de firma (`job/JobAction.java:730-733`): solo a nivel 100 del oficio. */
const SIGNATURE_RUNE = 7508;

function gate(state: SessionState) {
  if (state.phase !== "world" || state.character === null) return "phase";
  if (state.fight !== null) return "fight";
  const bank = state.world.craft?.bank;
  return bank === undefined || bank === null ? "notFound" : bank;
}

export function bankCraftReadIntent(
  state: SessionState,
  _intent: BankCraftReadIntent,
  _now: number,
): IntentOutcome {
  const bank = gate(state);
  if (typeof bank === "string") return refuse(state, bank);
  if (bank.pending || bank.blocked) return refuse(state, "busy");
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.demonis.bankCraftRead() }],
  };
}

export function bankCraftMakeIntent(
  state: SessionState,
  intent: BankCraftMakeIntent,
  _now: number,
): IntentOutcome {
  const bank = gate(state);
  if (typeof bank === "string") return refuse(state, bank);
  if (bank.pending || bank.blocked) return refuse(state, "busy");
  const craft = state.world.craft;
  if (bank.session === null || craft === null) return refuse(state, "invalid");
  const { count } = intent;
  if (
    !Number.isSafeInteger(count) ||
    count < 1 ||
    count > BANK_CRAFT_MAX_COUNT ||
    typeof intent.signed !== "boolean"
  ) {
    return refuse(state, "invalid");
  }
  const recipe = bank.recipes.find((r) => r.template === intent.template);
  if (recipe === undefined || !recipe.supported)
    return refuse(state, "invalid");
  if (recipe.cases + (intent.signed ? 1 : 0) > craft.slots) {
    return refuse(state, "limit");
  }
  if (intent.signed && bank.level !== 100) return refuse(state, "invalid");
  const need = [
    ...recipe.ingredients,
    ...(intent.signed ? [{ template: SIGNATURE_RUNE, need: 1 }] : []),
  ];
  for (const ing of need) {
    const s = bank.stock.get(ing.template);
    if ((s?.bag ?? 0) + (s?.bank ?? 0) < ing.need * count) {
      return refuse(state, "invalid");
    }
  }
  const seq = bank.seq + 1;
  return {
    result: { ok: true },
    state: {
      ...state,
      world: {
        ...state.world,
        craft: {
          ...craft,
          bank: { ...bank, seq, pending: true, result: null, notice: null },
        },
      },
    },
    effects: [
      {
        type: "send",
        line: out.demonis.bankCraftMake(
          bank.session,
          seq,
          intent.template,
          count,
          intent.signed,
        ),
      },
    ],
  };
}

/** `YCF|X|<sesión>` si hay una sesión abierta (va antes del `EV`); `null` si no. */
export function bankCraftCloseLine(state: SessionState): string | null {
  const session = state.world.craft?.bank?.session ?? null;
  return session === null ? null : out.demonis.bankCraftClose(session);
}
