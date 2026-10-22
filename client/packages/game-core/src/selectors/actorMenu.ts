/**
 * Menú contextual sobre actores (sprint 16 T3, «Menú contextual sobre actores»). Ninguna entrada
 * construye cadenas de paquete: las que actúan llevan una `Intent` para `session.do`, y las que
 * solo tocan la interfaz (mensaje privado) llevan una acción `ui` que resuelve el renderer.
 */

import type { Actor } from "../actors/types";
import type { Intent } from "../intents/types";
import type { LangData } from "../lang/types";

/** Acción solo de interfaz: `whisperTo` pone `/w <nombre> ` en la entrada del chat. */
export interface MenuUiAction {
  type: "whisperTo";
  name: string;
}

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
}

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

const sprint = (n: number): string => `Disponible en el sprint ${n}`;

const disabled = (id: string, label: string, reason: string): MenuItem => ({
  id,
  label,
  disabledReason: reason,
});

function playerMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  if (actor.wire.type !== "player") return [];
  if (actor.id === ctx.selfId) {
    return [
      disabled("sit", "Sentarse", sprint(23)),
      disabled("emotes", "Emotes…", sprint(23)),
    ];
  }
  const name = actor.wire.name;
  const invite: MenuItem = ctx.availableIntents.has("partyInvite")
    ? {
        id: "partyInvite",
        label: "Invitar al grupo",
        intent: { type: "partyInvite", name },
      }
    : disabled("partyInvite", "Invitar al grupo", sprint(20));
  const challenge: MenuItem = ctx.inFight
    ? disabled("challenge", "Desafiar", "No disponible en pelea")
    : ctx.availableIntents.has("challengePlayer")
      ? {
          id: "challenge",
          label: "Desafiar",
          intent: { type: "challengePlayer", playerId: actor.id },
        }
      : disabled("challenge", "Desafiar", sprint(18));
  return [
    {
      id: "whisper",
      label: "Mensaje privado",
      ui: { type: "whisperTo", name },
    },
    invite,
    disabled("exchange", "Intercambiar", sprint(22)),
    challenge,
    disabled("sheet", "Ver ficha", sprint(23)),
  ];
}

/** Acción 3 del lang `npc` (`N.a[3]`): «Hablar», la que abre el diálogo (`DC`). */
const NPC_ACTION_TALK = 3;

function npcMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  if (actor.wire.type !== "npc") return [];
  const npc = rec(ctx.lang.npc)?.N;
  const actions = rec(rec(rec(npc)?.d)?.[String(actor.wire.templateId)])?.a;
  const texts = rec(rec(npc)?.a);
  const ids = Array.isArray(actions)
    ? actions.filter((a): a is number => typeof a === "number")
    : [];
  const text = (id: number): string | null => {
    const t = texts?.[String(id)];
    return typeof t === "string" && t !== "" ? t : null;
  };
  // Las intenciones de diálogo e intercambio con PNJ son del sprint 22: hasta entonces todas las
  // entradas salen deshabilitadas (backlog: «Sprint 16 T3: acciones de PNJ»).
  const items: MenuItem[] = [
    disabled("talk", text(NPC_ACTION_TALK) ?? "Hablar", sprint(22)),
  ];
  for (const id of ids) {
    const label = text(id);
    if (id === NPC_ACTION_TALK || label === null) continue;
    items.push(disabled(`npc.action.${id}`, label, sprint(22)));
  }
  return items;
}

function monsterGroupMenu(actor: Actor, ctx: ActorMenuContext): MenuItem[] {
  if (ctx.inFight) {
    return [disabled("attack", "Atacar", "No disponible en pelea")];
  }
  if (!ctx.availableIntents.has("attackGroup")) {
    return [disabled("attack", "Atacar", sprint(14))];
  }
  return [
    {
      id: "attack",
      label: "Atacar",
      intent: { type: "attackGroup", groupId: actor.id },
    },
  ];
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
    default:
      return [];
  }
}
