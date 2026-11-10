/**
 * Fabricación con bolsa y banco (sprint 48, H58). Fuentes relativas a `02-game/src/`; capturas en
 * `fixtures/golden/job/bank-craft.jsonl`.
 *
 * Vive dentro del taller nativo (`world.craft.bank`): se abre con `ECK3` de un taller de
 * fabricación (no de forjamagia, `state/fm.ts` `FM_WORKSHOP_TYPES`, ni la rotura, skill 181) y el
 * cliente pide `YCF|S` como el Flash (`DemonisBankCraft.mount`). Respuestas `YCF|<json>`
 * (`feature/craft/BankCraftRuntime.java:50-93`):
 * - `refused` sin sesión: el servidor no lo tiene (falta el marcador `craft-bank/enabled`) o el
 *   taller no vale; el modo no se ofrece (`available: false`).
 * - `ready`: sesión, existencias de bolsa y banco y recetas del oficio.
 * - `confirmed` / `refused` / `uncertain` a un `YCF|C` con el mismo `seq`. `uncertain` bloquea la
 *   sesión hasta reabrir el taller (el servidor también la bloquea).
 * Una respuesta de otro personaje o de otra sesión se ignora (`receive` del Flash).
 */

import type {
  BankCraftRecipe,
  BankCraftResult,
  BankCraftStock,
  PacketOf,
} from "@dc/protocol";

import { FM_WORKSHOP_TYPES } from "./fm";
import type { SessionState } from "./types";

/** Skill de la rotura de objetos (`area/map/GameCase.java:1295-1299`): no es fabricación. */
export const DECRAFT_SKILL = 181;
/** Cantidad por confirmación (`BankCraftRuntime`, «Cantidad: de 1 a 100 por confirmación»). */
export const BANK_CRAFT_MAX_COUNT = 100;

export interface BankCraftState {
  /** `null` hasta la primera respuesta; `false` tras un `refused` sin sesión. */
  available: boolean | null;
  session: string | null;
  seq: number;
  /** `YCF|C` enviado sin respuesta. */
  pending: boolean;
  /** Resultado incierto: no se puede volver a fabricar en esta sesión. */
  blocked: boolean;
  notice: string | null;
  level: number | null;
  stock: ReadonlyMap<number, BankCraftStock>;
  recipes: readonly BankCraftRecipe[];
  result: BankCraftResult | null;
}

export function createBankCraftState(): BankCraftState {
  return {
    available: null,
    session: null,
    seq: 0,
    pending: false,
    blocked: false,
    notice: null,
    level: null,
    stock: new Map(),
    recipes: [],
    result: null,
  };
}

/** ¿El taller de esta skill admite la fabricación con el banco? */
export function bankCraftSkill(skillId: number): boolean {
  return skillId !== DECRAFT_SKILL && !FM_WORKSHOP_TYPES.has(skillId);
}

export function reduceBankCraft(
  state: SessionState,
  packet: PacketOf<"demonis.bankCraft">,
): SessionState {
  const craft = state.world.craft;
  const bank = craft?.bank;
  if (craft === null || bank === undefined || bank === null) return state;
  if (packet.owner !== state.character?.id) return state;
  if (bank.session !== null && packet.session !== bank.session) return state;
  let next: BankCraftState;
  if (packet.status === "ready") {
    if (bank.pending || bank.blocked || (packet.seq ?? 0) < bank.seq) {
      return state;
    }
    next = {
      ...bank,
      available: true,
      session: packet.session,
      seq: packet.seq ?? 0,
      notice: packet.notice,
    };
  } else if (packet.status === "refused" && bank.session === null) {
    next = { ...bank, available: false, notice: packet.notice };
  } else {
    if (!bank.pending || packet.seq !== bank.seq) return state;
    next = {
      ...bank,
      pending: false,
      blocked: packet.status === "uncertain",
      notice: packet.notice,
      result: packet.result,
    };
  }
  if (packet.stock !== null) {
    next = {
      ...next,
      stock: new Map(packet.stock.map((s) => [s.template, s])),
    };
  }
  if (packet.recipes !== null) next = { ...next, recipes: packet.recipes };
  if (packet.level !== null) next = { ...next, level: packet.level };
  return {
    ...state,
    world: { ...state.world, craft: { ...craft, bank: next } },
  };
}
