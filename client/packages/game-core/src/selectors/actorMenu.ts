/**
 * Menú contextual sobre actores (sprint 16 T3, «Menú contextual sobre actores»). Ninguna entrada
 * construye cadenas de paquete: las que actúan llevan una `Intent` para `session.do`, y las que
 * solo tocan la interfaz (mensaje privado) llevan una acción `ui` que resuelve el renderer.
 */

import type { Actor } from "../actors/types";
import type { Intent } from "../intents/types";
import type { LangData } from "../lang/types";
import { NPC_ACTION_TALK, selectNpcActions } from "./npcActions";

/**
 * Acción solo de interfaz: `whisperTo` pone `/w <nombre> ` en la entrada del chat;
 * `chooseDirection` abre las flechas de orientación (`DirectionChooser`, sprint 52).
 */
export type MenuUiAction =
  | { type: "whisperTo"; name: string }
  | { type: "chooseDirection" };

export interface MenuItem {
  id: string;
  label: string;
  icon?: string;
  /** Si existe, la entrada está deshabilitada y este es el motivo (va en el tooltip). */
  disabledReason?: string;
  intent?: Intent;
  ui?: MenuUiAction;
}

export interface ActorMenuContext {
  /** Id del actor del personaje propio. */
  selfId: number;
  lang: LangData;
  /** `type` de las intenciones que existen (`AVAILABLE_INTENTS`). */
  availableIntents: ReadonlySet<string>;
  inFight: boolean;
  /** Gestos conocidos (`eL`, `SessionState.worldEntry.emotes`); sin dato, ninguno. */
  emotes?: readonly number[];
  /**
   * Pelea en curso, para «Expulsar» en la colocación (`GQ<id>`): solo a un jugador del mismo
   * equipo; el servidor no expulsa a quien lanzó la pelea (`game/GameClient.java:7542-7551`).
   */
  fight?: {
    phase: string;
    myTeam: number | null;
    teamOf(id: number): number | null;
  } | null;
  /**
   * Artesanos del mapa (`EW`, `SessionState.worldEntry.publicCrafts`): actor -> skills con las que
   * puede trabajar aquí (sprint 48, H28). Sin dato, ninguno.
   */
  publicCrafts?: ReadonlyMap<number, readonly number[]>;
  /**
   * Nombre del gremio propio (sprint 50, H51): «Atacar» al recaudador solo si es de otro gremio
   * (`DofusBattlefield.as:1900-1906`). Sin dato, ninguno.
   */
  guildName?: string | null;
  /**
   * El mapa es una casa propia (`selectIndoorHouse(...).own`, sprint 53, H78): «Expulsar» a otro
   * jugador (`hQ<id>`, `GameManager.as:1408-1413`). Sin dato, no se ofrece.
   */
  ownHouse?: boolean;
}

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

const SOON = "Disponible en breve";

/** Gesto que sienta al personaje (`lang.emotes.EM`, `game/GameClient.java:6119-6122`). */
const EMOTE_SIT = 1;

const disabled = (id: string, label: string, reason: string): MenuItem => ({
  id,
  label,
  disabledReason: reason,
});

/** Nombre del gesto en `lang.emotes.EM[id].n`, o `null`. */
function emoteName(lang: LangData, id: number): string | null {
  const n = rec(rec(rec(lang.emotes)?.EM)?.[String(id)])?.n;
  return typeof n === "string" && n !== "" ? n : null;
}

/**
 * Menú del personaje propio: un gesto por entrada, «Sentarse» primero, en el orden de `eL`. En
 * pelea el servidor no admite gestos (`game/GameClient.java:6113-6114`).
 */
function selfMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  // Sprint 52 (H51): tumba o, si no, orientación (`GameManager.as:1336-1345`).
  const tomb = actor.wire.type === "player" && actor.wire.dead;
  const own: MenuItem[] = tomb
    ? [
        {
          id: "freeSoul",
          label: langText(ctx.lang, "FREE_MY_SOUL") ?? "Liberar mi alma",
          intent: { type: "freeSoul" },
        },
      ]
    : ctx.inFight
      ? []
      : [
          {
            id: "direction",
            label:
              langText(ctx.lang, "CHANGE_DIRECTION") ??
              "Cambiar su orientación",
            ui: { type: "chooseDirection" },
          },
        ];
  const known = ctx.emotes ?? [];
  const ids = [
    ...known.filter((id) => id === EMOTE_SIT),
    ...known.filter((id) => id !== EMOTE_SIT),
  ];
  const shop: MenuItem[] = ctx.inFight
    ? []
    : [
        // Modo mercante (sprint 47, H21): tienda propia (`ER6`) y pasar a mercante (`Eq`).
        { id: "store", label: "Mi tienda", intent: { type: "openOwnStore" } },
        {
          id: "merchantMode",
          label: "Modo mercante",
          intent: { type: "merchantMode", confirm: false },
        },
      ];
  const emotes = ids.map((id): MenuItem => {
    const label =
      emoteName(ctx.lang, id) ??
      (id === EMOTE_SIT ? "Sentarse" : `Gesto ${id}`);
    const itemId = id === EMOTE_SIT ? "sit" : `emote.${id}`;
    if (ctx.inFight) return disabled(itemId, label, "No disponible en pelea");
    if (!ctx.availableIntents.has("useEmote")) {
      return disabled(itemId, label, SOON);
    }
    return { id: itemId, label, intent: { type: "useEmote", emote: id } };
  });
  // Sprint 53 (H80): «Dar bofetada» abre el menú fuera de pelea y sin tumba; manda `¡Ay!` al
  // canal general (`GameManager.as:1330-1332`; `game/GameClient.java:2292`).
  const slap: MenuItem[] =
    tomb || ctx.inFight
      ? []
      : [
          {
            id: "slap",
            label: langText(ctx.lang, "HIT_HIMSELF") ?? "Dar bofetada",
            intent: {
              type: "say",
              channel: "*",
              text: langText(ctx.lang, "SLAP_SENTENCE") ?? "¡Ay!",
            },
          },
        ];
  return [...slap, ...shop, ...own, ...emotes];
}

/** Texto de `lang.lang[clave]`, o `null`. */
function langText(lang: LangData, key: string): string | null {
  const v = rec(lang.lang)?.[key];
  return typeof v === "string" && v !== "" ? v : null;
}

/** Nombre de la habilidad (`lang.skills.SK[id].d`), o `Habilidad <id>`. */
function skillName(lang: LangData, id: number): string {
  const d = rec(rec(rec(lang.skills)?.SK)?.[String(id)])?.d;
  return typeof d === "string" && d !== "" ? d : `Habilidad ${id}`;
}

/**
 * Taller con cliente (sprint 48, H28; AS2 `managers/GameManager.as:1440-1462`): si el otro es
 * artesano en este mapa, «Preguntar a <habilidad>» (`ER13`) por cada skill suya; si no, y el propio
 * personaje lo es, «Invitar a <habilidad>» (`ER12`). El Flash no dibuja ningún icono sobre el actor.
 */
function craftEntries(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  const theirs = ctx.publicCrafts?.get(actor.id) ?? [];
  const mine = ctx.publicCrafts?.get(ctx.selfId) ?? [];
  const mode = theirs.length > 0 ? "ask" : "invite";
  const skills = theirs.length > 0 ? theirs : mine;
  const prefix = mode === "ask" ? "Preguntar a" : "Invitar a";
  return skills.map((skillId): MenuItem => {
    const id = `craft.${mode}.${skillId}`;
    const label = `${prefix} ${skillName(ctx.lang, skillId)}`;
    if (!ctx.availableIntents.has("requestCraft")) {
      return disabled(id, label, SOON);
    }
    return {
      id,
      label,
      intent: { type: "requestCraft", mode, playerId: actor.id, skillId },
    };
  });
}

/** Menú de otro jugador en pelea: mensaje privado y, en la colocación, «Expulsar». */
function fightPlayerMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  const name = actor.wire.type === "player" ? actor.wire.name : "";
  const items: MenuItem[] = [
    {
      id: "whisper",
      label: "Mensaje privado",
      ui: { type: "whisperTo", name },
    },
  ];
  const fight = ctx.fight;
  if (
    fight != null &&
    fight.phase === "placement" &&
    fight.myTeam !== null &&
    fight.teamOf(actor.id) === fight.myTeam
  ) {
    items.push(
      ctx.availableIntents.has("kickFromFight")
        ? {
            id: "kickFromFight",
            label: "Expulsar del combate",
            intent: { type: "kickFromFight", playerId: actor.id },
          }
        : disabled("kickFromFight", "Expulsar del combate", SOON),
    );
  }
  return items;
}

function playerMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  if (actor.wire.type !== "player") return [];
  if (actor.id === ctx.selfId) return selfMenu(actor, ctx);
  const name = actor.wire.name;
  if (ctx.inFight) return fightPlayerMenu(actor, ctx);
  const invite: MenuItem = ctx.availableIntents.has("partyInvite")
    ? {
        id: "partyInvite",
        label: "Invitar al grupo",
        intent: { type: "partyInvite", name },
      }
    : disabled("partyInvite", "Invitar al grupo", SOON);
  const challenge: MenuItem = ctx.inFight
    ? disabled("challenge", "Desafiar", "No disponible en pelea")
    : ctx.availableIntents.has("challengePlayer")
      ? {
          id: "challenge",
          label: "Desafiar",
          intent: { type: "challengePlayer", playerId: actor.id },
        }
      : disabled("challenge", "Desafiar", SOON);
  const exchange: MenuItem = ctx.inFight
    ? disabled("exchange", "Intercambiar", "No disponible en pelea")
    : ctx.availableIntents.has("requestTrade")
      ? {
          id: "exchange",
          label: "Intercambiar",
          intent: { type: "requestTrade", playerId: actor.id },
        }
      : disabled("exchange", "Intercambiar", SOON);
  // Sprint 53 (H78): en la casa propia, `hQ<id>` devuelve al visitante a la puerta.
  const kickLabel = langText(ctx.lang, "KICKOFF") ?? "Expulsar";
  const kickHouse: MenuItem[] = ctx.ownHouse
    ? [
        ctx.availableIntents.has("leaveHouse")
          ? {
              id: "kickFromHouse",
              label: kickLabel,
              intent: { type: "leaveHouse", id: actor.id },
            }
          : disabled("kickFromHouse", kickLabel, SOON),
      ]
    : [];
  return [
    {
      id: "whisper",
      label: "Mensaje privado",
      ui: { type: "whisperTo", name },
    },
    invite,
    ...kickHouse,
    exchange,
    challenge,
    ...craftEntries(actor, ctx),
    // Sprint 52 (H30): `WHOIS` (`BW<nombre>`, `GameManager.as:1358-1361`).
    {
      id: "whois",
      label: langText(ctx.lang, "WHOIS") ?? "Informaciones",
      intent: { type: "whoIs", name },
    },
  ];
}

/**
 * Entradas del PNJ en el orden del lang (sprint 22, T5; `selectNpcActions`). Una acción con
 * intención se habilita solo si `availableIntents` conoce su `type`; si no (o si es desconocida)
 * sale deshabilitada con «Disponible en breve». Un PNJ sin «Hablar» en el lang lo recibe al
 * principio. Las ids son `talk` y `npc.action.<id>`.
 */
function npcMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  if (actor.wire.type !== "npc") return [];
  const actions = selectNpcActions(actor, ctx.lang);
  if (!actions.some((a) => a.id === NPC_ACTION_TALK)) {
    const label = rec(rec(rec(ctx.lang.npc)?.N)?.a)?.[String(NPC_ACTION_TALK)];
    actions.unshift({
      id: NPC_ACTION_TALK,
      label: typeof label === "string" && label !== "" ? label : "Hablar",
      intent: { kind: "talkTo", actorId: actor.id },
    });
  }
  return actions.map((action): MenuItem => {
    const id =
      action.id === NPC_ACTION_TALK ? "talk" : `npc.action.${action.id}`;
    const spec = action.intent;
    if (spec === null || !ctx.availableIntents.has(spec.kind)) {
      return disabled(id, action.label, SOON);
    }
    // Las intenciones de PNJ (T2/T3) amplían `Intent`; `kind` pasa a ser su `type`.
    const { kind, ...rest } = spec;
    return {
      id,
      label: action.label,
      intent: { type: kind, ...rest } as unknown as Intent,
    };
  });
}

function monsterGroupMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  if (ctx.inFight) {
    return [disabled("attack", "Atacar", "No disponible en pelea")];
  }
  if (!ctx.availableIntents.has("attackGroup")) {
    return [disabled("attack", "Atacar", SOON)];
  }
  return [
    {
      id: "attack",
      label: "Atacar",
      intent: { type: "attackGroup", groupId: actor.id },
    },
  ];
}

/** Mercante (sprint 47, H21): «Comprar» abre su tienda (`ER4|<id>`). */
function merchantMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  if (ctx.inFight) return [];
  return [
    {
      id: "merchantBuy",
      label: "Comprar",
      intent: { type: "openMerchant", actorId: actor.id },
    },
  ];
}

/**
 * Recaudador (sprint 47, H22): «Recoger el botín» (`ER8`); el servidor exige gremio y derecho.
 * Sprint 50 (H51): «Atacar» (`GA909`), deshabilitado si es del gremio propio, como el Flash
 * (`DofusBattlefield.as:1906`).
 */
function collectorMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  if (ctx.inFight) return [];
  const loot: MenuItem = ctx.availableIntents.has("collectorLoot")
    ? {
        id: "collectorLoot",
        label: "Recoger el botín",
        intent: { type: "collectorLoot", actorId: actor.id },
      }
    : disabled("collectorLoot", "Recoger el botín", SOON);
  const ownGuild =
    actor.wire.type === "collector" &&
    ctx.guildName != null &&
    actor.wire.guild.name === ctx.guildName;
  const attack: MenuItem = !ctx.availableIntents.has("attackCollector")
    ? disabled("attackCollector", "Atacar", SOON)
    : ownGuild
      ? disabled("attackCollector", "Atacar", "Es un recaudador de tu gremio")
      : {
          id: "attackCollector",
          label: "Atacar",
          intent: { type: "attackCollector", actorId: actor.id },
        };
  return [loot, attack];
}

/** Entradas del menú de `actor`, en orden; vacío para los tipos sin menú. */
export function buildActorMenu(
  actor: Actor,
  ctx: ActorMenuContext,
): MenuItem[] {
  switch (actor.kind) {
    case "player":
      return playerMenu(actor, ctx);
    case "npc":
      return npcMenu(actor, ctx);
    case "monsterGroup":
      return monsterGroupMenu(actor, ctx);
    case "collector":
      return collectorMenu(actor, ctx);
    case "merchant":
      return merchantMenu(actor, ctx);
    default:
      return [];
  }
}
