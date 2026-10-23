/**
 * Menú contextual sobre actores (sprint 16 T3, «Menú contextual sobre actores»). Ninguna entrada
 * construye cadenas de paquete: las que actúan llevan una `Intent` para `session.do`, y las que
 * solo tocan la interfaz (mensaje privado) llevan una acción `ui` que resuelve el renderer.
 */

import type { Actor } from "../actors/types";
import type { Intent } from "../intents/types";
import type { LangData } from "../lang/types";
import { NPC_ACTION_TALK, selectNpcActions } from "./npcActions";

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
  const exchange: MenuItem = ctx.inFight
    ? disabled("exchange", "Intercambiar", "No disponible en pelea")
    : ctx.availableIntents.has("requestTrade")
      ? {
          id: "exchange",
          label: "Intercambiar",
          intent: { type: "requestTrade", playerId: actor.id },
        }
      : disabled("exchange", "Intercambiar", sprint(22));
  return [
    {
      id: "whisper",
      label: "Mensaje privado",
      ui: { type: "whisperTo", name },
    },
    invite,
    exchange,
    challenge,
    disabled("sheet", "Ver ficha", sprint(23)),
  ];
}

const SOON = "Disponible en breve";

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
