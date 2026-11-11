/**
 * Intenciones de gremio (sprint 23 T5). Envían `gC`, `gV`, `gI*`, `gJ*`, `gK`, `gP`, `gE*`, `gB` y `gb`
 * (`game/GameClient.java:7643-8350`, en `02-game/src`). Los derechos se comprueban aquí con la
 * regla del servidor (`guild/rights.ts`); sin el derecho la intención se rechaza sin enviar nada.
 */

import { out } from "@dc/protocol";

import { checkGuildBoost, checkGuildSpellBoost } from "../guild/boosts";
import { can, GUILD_RIGHTS } from "../guild/rights";
import { requestGuildTab } from "../reducers/guild";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AcceptGuildInviteIntent,
  CloseGuildCreateIntent,
  CreateGuildIntent,
  DefendCollectorIntent,
  EditGuildAnnounceIntent,
  EditGuildNoteIntent,
  GuildBoostIntent,
  GuildBoostSpellIntent,
  IntentOutcome,
  InviteToGuildIntent,
  KickFromGuildIntent,
  OpenGuildTabIntent,
  PlaceCollectorIntent,
  RefuseGuildInviteIntent,
  RemoveCollectorIntent,
  RequestGuildInfoIntent,
  SetMemberProfileIntent,
  TeleportGuildFarmIntent,
  TeleportGuildHouseIntent,
} from "./types";

/** Longitud máxima de un nombre de personaje. */
const NAME_MAX = 40;
/** Longitud máxima del nombre de un gremio (`GameClient.java:7776`); el resto lo valida el servidor con `gCEan`. */
const GUILD_NAME_MAX = 20;
/** Máximo de la nota y el anuncio (`GameClient.java:8021`). */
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

const BOOST_KEYS = ["p", "x", "o", "k"] as const;

/**
 * `gB<p|x|o|k>` (`GameClient.java:7690-7718`): con el derecho `BOOST`, los puntos y sin pasar el
 * tope (`guild/boosts.ts`). Hace falta haber pedido `gIB`; el servidor contesta con otro `gIB`.
 */
export function guildBoostIntent(
  state: SessionState,
  intent: GuildBoostIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!BOOST_KEYS.includes(intent.key)) return refuse(state, "invalid");
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  if (!can(guild.myRights, GUILD_RIGHTS.BOOST)) {
    return refuse(state, "noRights");
  }
  if (guild.boosts === null) return refuse(state, "unavailable");
  const check = checkGuildBoost(guild.boosts, intent.key);
  if (check !== "ok") return refuse(state, check);
  return send(state, out.guild.boost(intent.key));
}

/** `gb<hechizo>` (`GameClient.java:7720-7750`): un hechizo de la lista de `gIB`, 5 puntos. */
export function guildBoostSpellIntent(
  state: SessionState,
  intent: GuildBoostSpellIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!isInt(intent.spellId) || intent.spellId <= 0) {
    return refuse(state, "invalid");
  }
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  if (!can(guild.myRights, GUILD_RIGHTS.BOOST)) {
    return refuse(state, "noRights");
  }
  if (guild.boosts === null) return refuse(state, "unavailable");
  const check = checkGuildSpellBoost(guild.boosts, intent.spellId);
  if (check !== "ok") return refuse(state, check);
  return send(state, out.guild.boostSpell(intent.spellId));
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
 * `gP<id>|<rango>|<%xp>|<derechos>` (`GameClient.java:8223-8305`). Se compara con la fila de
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
  // El servidor cambia `|` y NUL por espacio, recorta y corta a 2048 (`GameClient.java:8020-8024`).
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
 * `gC<fondo>|<colorFondo>|<símbolo>|<colorSímbolo>|<nombre>` (`GameClient.java:7753-7839`).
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

/** Derecho de casa «teletransporte del gremio» (`kernel/Constant.java`, `H_GTELE`). */
export const HOUSE_GUILD_TELEPORT = 128;
const TABS = ["members", "collectors", "farms", "houses", "boosts", "rights"];

function free(state: SessionState): IntentOutcome | null {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  if (state.social.guild === null) return refuse(state, "noGuild");
  return null;
}

/**
 * `gf<mapa>` (`game/GameClient.java:7847-7871`): un cercado de la lista `gIF`. El servidor gasta
 * la poción de cercado de gremio (9035) o contesta `Im1159` si no la hay.
 */
export function teleportGuildFarmIntent(
  state: SessionState,
  intent: TeleportGuildFarmIntent,
  _now: number,
): IntentOutcome {
  const blocked = free(state);
  if (blocked !== null) return blocked;
  if (!isInt(intent.mapId)) return refuse(state, "invalid");
  const farms = state.social.guild?.farms?.farms ?? [];
  if (!farms.some((f) => f.mapId === intent.mapId)) {
    return refuse(state, "notFound");
  }
  return send(state, out.guild.teleportFarm(intent.mapId));
}

/**
 * `gh<casa>` (`game/GameClient.java:7897-7924`): una casa de `gIH` con el derecho de
 * teletransporte (`Im1136` si no) y la poción de casa de gremio (8883, `Im1137` si no).
 */
export function teleportGuildHouseIntent(
  state: SessionState,
  intent: TeleportGuildHouseIntent,
  _now: number,
): IntentOutcome {
  const blocked = free(state);
  if (blocked !== null) return blocked;
  if (!isInt(intent.houseId)) return refuse(state, "invalid");
  const house = state.social.guild?.houses?.find(
    (h) => h.id === intent.houseId,
  );
  if (house === undefined) return refuse(state, "notFound");
  if ((house.rights & HOUSE_GUILD_TELEPORT) === 0) {
    return refuse(state, "noRights");
  }
  return send(state, out.guild.teleportHouse(intent.houseId));
}

/**
 * `gH` (`game/GameClient.java:7666-7667, 7926-7960`): con el derecho `POSPERCO` y sitio en el cupo
 * del gremio (`TaxCollectorsViewer.as:41-49`). Los demás rechazos (diez miembros, mapa libre,
 * kamas) los da el servidor por `Im113`, `Im182` o `Im1168;1`.
 */
export function placeCollectorIntent(
  state: SessionState,
  _intent: PlaceCollectorIntent,
  _now: number,
): IntentOutcome {
  const blocked = free(state);
  if (blocked !== null) return blocked;
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  if (!can(guild.myRights, GUILD_RIGHTS.POSPERCO)) {
    return refuse(state, "noRights");
  }
  const collectors = guild.collectors;
  if (collectors === null) return refuse(state, "unavailable");
  if (collectors.current >= collectors.max) return refuse(state, "limit");
  return send(state, out.guild.placeCollector());
}

/**
 * `gF<id>` (`game/GameClient.java:7873-7895`): con el derecho `POSPERCO` y el recaudador fuera de
 * pelea (`inFight > 0` no se retira).
 */
export function removeCollectorIntent(
  state: SessionState,
  intent: RemoveCollectorIntent,
  _now: number,
): IntentOutcome {
  const blocked = free(state);
  if (blocked !== null) return blocked;
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  if (!can(guild.myRights, GUILD_RIGHTS.POSPERCO)) {
    return refuse(state, "noRights");
  }
  const collector = guild.collectors?.list.find(
    (c) => c.id === intent.collectorId,
  );
  if (collector === undefined) return refuse(state, "notFound");
  if (collector.state !== 0) return refuse(state, "busy");
  return send(state, out.guild.removeCollector(collector.id));
}

/**
 * `gTJ<id>` / `gTV<id>` (`game/GameClient.java:8306-8340`): solo con el recaudador atacado
 * (`state` 1, colocación; en 2 la pelea ya empezó). El servidor no pide derecho; quita al defensor
 * si está ocupado al empezar la pelea (`FightPlacement.kt`, `startFightOnce`).
 */
export function defendCollectorIntent(
  state: SessionState,
  intent: DefendCollectorIntent,
  _now: number,
): IntentOutcome {
  const blocked = free(state);
  if (blocked !== null) return blocked;
  const guild = state.social.guild;
  const collector = guild?.collectors?.list.find(
    (c) => c.id === intent.collectorId,
  );
  if (guild === null || collector === undefined) {
    return refuse(state, "notFound");
  }
  const myId = state.character?.id;
  const defending =
    guild.collectorFights
      .get(collector.id)
      ?.defenders.some((d) => d.id === myId) === true;
  if (intent.join) {
    if (collector.state !== 1) return refuse(state, "unavailable");
    if (defending) return refuse(state, "invalid");
    return send(state, out.guild.joinDefense(collector.id));
  }
  if (!defending) return refuse(state, "invalid");
  return send(state, out.guild.leaveDefense(collector.id));
}

/** Local: abre el gremio en una pestaña (enlace del aviso de ataque). No manda nada. */
export function openGuildTabIntent(
  state: SessionState,
  intent: OpenGuildTabIntent,
  _now: number,
): IntentOutcome {
  if (!TABS.includes(intent.tab)) return refuse(state, "invalid");
  if (state.social.guild === null) return refuse(state, "noGuild");
  return {
    result: { ok: true },
    state: requestGuildTab(state, intent.tab),
    effects: [],
  };
}
