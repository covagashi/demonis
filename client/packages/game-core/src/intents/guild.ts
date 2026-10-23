/**
 * Intenciones de gremio (sprint 23 T5). Envían `gC`, `gV`, `gI*`, `gJ*`, `gK`, `gP` y `gE*`
 * (`game/GameClient.java:7623-8330`, en `02-game/src`). Los derechos se comprueban aquí con la
 * regla del servidor (`guild/rights.ts`); sin el derecho la intención se rechaza sin enviar nada.
 */

import { out } from "@dc/protocol";

import { can, GUILD_RIGHTS } from "../guild/rights";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AcceptGuildInviteIntent,
  CloseGuildCreateIntent,
  CreateGuildIntent,
  EditGuildAnnounceIntent,
  EditGuildNoteIntent,
  IntentOutcome,
  InviteToGuildIntent,
  KickFromGuildIntent,
  RefuseGuildInviteIntent,
  RequestGuildInfoIntent,
  SetMemberProfileIntent,
} from "./types";

/** Longitud máxima de un nombre de personaje. */
const NAME_MAX = 40;
/** Longitud máxima del nombre de un gremio (`GameClient.java:7756`); el resto lo valida el servidor con `gCEan`. */
const GUILD_NAME_MAX = 20;
/** Máximo de la nota y el anuncio (`GameClient.java:8001`). */
const TEXT_MAX = 2048;
/** Máximo de `%` de XP que se puede dar al gremio (`GuildMember.setAllRights`). */
const XP_PERCENT_MAX = 90;
const SECTIONS = ["G", "M", "B", "F", "H", "T", "I"] as const;

function send(state: SessionState, line: string): IntentOutcome {
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}

function inWorld(state: SessionState): boolean {
  return state.phase === "world" && state.character !== null;
}

function validName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name.length >= 1 &&
    name.length <= NAME_MAX &&
    !/[|\n\r\0;]/.test(name)
  );
}

const isInt = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n);

export function requestGuildInfoIntent(
  state: SessionState,
  intent: RequestGuildInfoIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!SECTIONS.includes(intent.section)) return refuse(state, "invalid");
  if (state.social.guild === null) return refuse(state, "noGuild");
  return send(state, out.guild.info(intent.section));
}

export function inviteToGuildIntent(
  state: SessionState,
  intent: InviteToGuildIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validName(intent.name) || intent.name === state.character?.name) {
    return refuse(state, "invalid");
  }
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  if (!can(guild.myRights, GUILD_RIGHTS.INVITE)) {
    return refuse(state, "noRights");
  }
  return send(state, out.guild.invite(intent.name));
}

/** `gJK<id>`: solo con una invitación pendiente; la deja de mostrar al enviarla. */
export function acceptGuildInviteIntent(
  state: SessionState,
  _intent: AcceptGuildInviteIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const invite = state.social.guildInvite;
  if (invite === null) return refuse(state, "notFound");
  const next = { ...state, social: { ...state.social, guildInvite: null } };
  return send(next, out.guild.accept(invite.fromId));
}

/** `gJE<id>`: el servidor no contesta al que rechaza. */
export function refuseGuildInviteIntent(
  state: SessionState,
  _intent: RefuseGuildInviteIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const invite = state.social.guildInvite;
  if (invite === null) return refuse(state, "notFound");
  const next = { ...state, social: { ...state.social, guildInvite: null } };
  return send(next, out.guild.refuse(invite.fromId));
}

/** `gK<nombre>`: expulsar con `BAN`; con el nombre propio es salir y no exige derecho. */
export function kickFromGuildIntent(
  state: SessionState,
  intent: KickFromGuildIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validName(intent.name)) return refuse(state, "invalid");
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  const leaving = intent.name === state.character?.name;
  if (!leaving && !can(guild.myRights, GUILD_RIGHTS.BAN)) {
    return refuse(state, "noRights");
  }
  return send(state, out.guild.kick(intent.name));
}

/**
 * `gP<id>|<rango>|<%xp>|<derechos>` (`GameClient.java:8203-8285`). Se compara con la fila de
 * `members` (hay que haber pedido `gIM`): rango con `RANK`, derechos con `RIGHT`, XP de otro con
 * `ALLXP` y la propia con `HISXP`. El líder (`rights == 1`) puede todo. Un miembro sin ese
 * derecho no puede tocar al líder (rango 1).
 */
export function setMemberProfileIntent(
  state: SessionState,
  intent: SetMemberProfileIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const { id, rank, xpPercent, rights } = intent;
  if (
    !isInt(id) ||
    !isInt(rank) ||
    !isInt(xpPercent) ||
    !isInt(rights) ||
    rank < 1 ||
    xpPercent < 0 ||
    xpPercent > XP_PERCENT_MAX ||
    rights < 0
  ) {
    return refuse(state, "invalid");
  }
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  const target = guild.members?.get(id);
  if (target === undefined) return refuse(state, "notFound");
  if (guild.myRights !== 1) {
    if (target.rank === 1) return refuse(state, "noRights");
    const mine = target.id === state.character?.id;
    const allowed =
      (target.rank !== rank && can(guild.myRights, GUILD_RIGHTS.RANK)) ||
      (target.rights !== rights && can(guild.myRights, GUILD_RIGHTS.RIGHT)) ||
      (target.xpPercent !== xpPercent &&
        can(guild.myRights, mine ? GUILD_RIGHTS.HISXP : GUILD_RIGHTS.ALLXP));
    if (!allowed) return refuse(state, "noRights");
  }
  return send(state, out.guild.profile(id, rank, xpPercent, rights));
}

function editText(
  state: SessionState,
  text: unknown,
  flag: number,
  build: (clean: string) => string,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (typeof text !== "string") return refuse(state, "invalid");
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  if (!can(guild.myRights, flag)) return refuse(state, "noRights");
  // El servidor cambia `|` y NUL por espacio, recorta y corta a 2048 (`GameClient.java:8000-8004`).
  const clean = text.replace(/[|\0\r\n]/g, " ").trim();
  if (clean.length > TEXT_MAX) return refuse(state, "tooLong");
  return send(state, build(clean));
}

export function editGuildNoteIntent(
  state: SessionState,
  intent: EditGuildNoteIntent,
  _now: number,
): IntentOutcome {
  return editText(
    state,
    intent.text,
    GUILD_RIGHTS.EDIT_NOTES,
    out.guild.editNote,
  );
}

export function editGuildAnnounceIntent(
  state: SessionState,
  intent: EditGuildAnnounceIntent,
  _now: number,
): IntentOutcome {
  return editText(
    state,
    intent.text,
    GUILD_RIGHTS.EDIT_INFOS,
    out.guild.editAnnounce,
  );
}

/**
 * `gC<fondo>|<colorFondo>|<símbolo>|<colorSímbolo>|<nombre>` (`GameClient.java:7733-7819`).
 * Solo con el panel abierto (`gn`).
 */
export function createGuildIntent(
  state: SessionState,
  intent: CreateGuildIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const { bg, bgColor, symbol, symbolColor, name } = intent;
  if (
    !isInt(bg) ||
    !isInt(bgColor) ||
    !isInt(symbol) ||
    !isInt(symbolColor) ||
    bg < 0 ||
    symbol < 0 ||
    typeof name !== "string" ||
    name.length < 1 ||
    name.length > GUILD_NAME_MAX ||
    /[|\n\r\0]/.test(name)
  ) {
    return refuse(state, "invalid");
  }
  if (state.social.guild !== null) return refuse(state, "unavailable");
  if (!state.social.guildCreate.open) return refuse(state, "unavailable");
  return send(
    state,
    out.guild.create({
      background: bg,
      backgroundColor: bgColor,
      symbol,
      symbolColor,
      name,
    }),
  );
}

/** `gV`: cierra el panel de creación (el servidor devuelve otro `gV`). */
export function closeGuildCreateIntent(
  state: SessionState,
  _intent: CloseGuildCreateIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  return send(state, out.guild.closeCreate());
}
