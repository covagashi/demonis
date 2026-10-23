/**
 * Acciones de un PNJ (sprint 22, T5). `lang.npc.N.d[plantilla].a` lista los ids de acción en el
 * orden del cliente Flash y `N.a[id]` su texto. Aquí cada acción se traduce a una intención
 * descriptiva; las que no se conocen salen con `intent: null` para que el menú las muestre
 * deshabilitadas. Las intenciones `talkTo` y `openNpcShop` las implementan T2 y T3: este tipo solo
 * las nombra, el menú las convierte en `Intent` cuando existen en `AVAILABLE_INTENTS`.
 */

import type { Actor } from "../actors/types";
import type { LangData } from "../lang/types";

/** Acción 3 del lang `npc`: «Hablar» (`DC`). */
export const NPC_ACTION_TALK = 3;

/** Ids de acción del lang `npc` que abren la tienda: 1 = Comprar/Vender, 5 = Vender, 6 = Comprar. */
const SHOP_ACTIONS: ReadonlySet<number> = new Set([1, 5, 6]);
/** Acción 2 del lang `npc`: «Intercambiar» (trueque, `ER2|<id>`). */
const NPC_ACTION_TRADE = 2;

export type NpcActionIntent =
  | { kind: "talkTo"; actorId: number }
  | { kind: "openNpcShop"; actorId: number }
  /** Trueque con el PNJ: `ER2|<actorId>` (lo arma la sesión; aquí solo se describe). */
  | { kind: "npcTrade"; actorId: number };

export interface NpcAction {
  /** Id de la acción en `lang.npc.N.a`. */
  id: number;
  /** Texto de `N.a[id]`; `Acción <id>` si el lang no lo trae. */
  label: string;
  /** `null` si el cliente aún no sabe qué hacer con esta acción. */
  intent: NpcActionIntent | null;
}

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

function intentFor(id: number, actorId: number): NpcActionIntent | null {
  if (id === NPC_ACTION_TALK) return { kind: "talkTo", actorId };
  if (SHOP_ACTIONS.has(id)) return { kind: "openNpcShop", actorId };
  if (id === NPC_ACTION_TRADE) return { kind: "npcTrade", actorId };
  return null;
}

/** Acciones del PNJ `actor` en el orden del lang; vacío si no es un PNJ o su plantilla no tiene. */
export function selectNpcActions(actor: Actor, lang: LangData): NpcAction[] {
  if (actor.wire.type !== "npc") return [];
  const npc = rec(rec(lang.npc)?.N);
  const ids = rec(rec(npc?.d)?.[String(actor.wire.templateId)])?.a;
  if (!Array.isArray(ids)) return [];
  const texts = rec(npc?.a);
  const actions: NpcAction[] = [];
  for (const id of ids) {
    if (typeof id !== "number") continue;
    const text = texts?.[String(id)];
    actions.push({
      id,
      label: typeof text === "string" && text !== "" ? text : `Acción ${id}`,
      intent: intentFor(id, actor.id),
    });
  }
  return actions;
}
