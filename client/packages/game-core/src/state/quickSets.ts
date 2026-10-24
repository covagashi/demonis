/**
 * Equipamientos rápidos (sprint 28 T3): tipos, reducers y selector. Fuentes relativas a
 * `02-game/src`: `game/GameClient.java:1362-1394` y `:8512-8577` (`x*`),
 * `common/SocketManager.java:205-214` (`xC`, `Os`), `client/Player.java:6130-6145`. Formatos
 * reales: `sprints/reports/sprint-28-t1.md`.
 *
 * El servidor no reenvía los objetos tras `xS` ni `xE` nuevo: el cliente los fija con lo equipado
 * en ese momento (posiciones 0 a 16 del inventario local).
 */

import type { PacketOf } from "@dc/protocol";

import type { SessionState } from "./types";

export const QUICK_SET_SLOTS = 10;
/** Margen del estado pendiente: pasado este tiempo sin respuesta la UI vuelve a la normalidad. */
export const QUICK_SET_PENDING_MS = 3_000;
/** Últimas posiciones de equipo que guarda un conjunto (0 a 16). */
export const QUICK_SET_EQUIP_MAX_POSITION = 16;

/** Objeto de un conjunto: guid decimal del inventario y posición de equipo. */
export interface QuickSetItem {
  readonly guid: number;
  readonly position: number;
}

/** `items = null`: objetos desconocidos (llegó un `xC` pero no un `Os`). */
export interface QuickSet {
  readonly index: number;
  readonly icon: number;
  readonly name: string;
  readonly items: readonly QuickSetItem[] | null;
}

export type QuickSetAction = "create" | "rename" | "save" | "equip" | "delete";

/** Acción enviada que aún no tiene respuesta; `at` es el `now` del envío. */
export interface QuickSetPending {
  readonly action: QuickSetAction;
  readonly at: number;
}

/** Hueco de `selectQuickSets`. */
export interface QuickSetSlot {
  readonly index: number;
  readonly set: QuickSet | null;
  /** Todos sus objetos conocidos están equipados en su posición (y hay al menos uno). */
  readonly inUse: boolean;
  /** Acción pendiente (menos de 3 s sin respuesta), o `null`. */
  readonly pending: QuickSetAction | null;
}

/** Lo equipado ahora: objetos del inventario en las posiciones 0 a 16, por posición. */
export function equippedQuickSetItems(state: SessionState): QuickSetItem[] {
  const items: QuickSetItem[] = [];
  for (const item of state.inventory.items.values()) {
    if (item.position >= 0 && item.position <= QUICK_SET_EQUIP_MAX_POSITION) {
      items.push({ guid: item.guid, position: item.position });
    }
  }
  return items.sort((a, b) => a.position - b.position || a.guid - b.guid);
}

function without<K, V>(map: ReadonlyMap<K, V>, key: K): Map<K, V> {
  const next = new Map(map);
  next.delete(key);
  return next;
}

/** `xC<n>|<icono>|<nombre>`; icono 0 = borrado. */
export function reduceQuickSet(
  state: SessionState,
  packet: PacketOf<"item.quickSet">,
): SessionState {
  const { inventory } = state;
  const pending = without(inventory.quickSetPending, packet.index);
  if (packet.removed) {
    return {
      ...state,
      inventory: {
        ...inventory,
        quickSets: without(inventory.quickSets, packet.index),
        quickSetPending: pending,
        quickSetError: null,
      },
    };
  }
  const existing = inventory.quickSets.get(packet.index);
  const action = inventory.quickSetPending.get(packet.index)?.action;
  const items =
    action === "save" || action === "create"
      ? equippedQuickSetItems(state)
      : (existing?.items ?? null);
  const quickSets = new Map(inventory.quickSets);
  quickSets.set(packet.index, {
    index: packet.index,
    icon: packet.icon,
    name: packet.name,
    items,
  });
  return {
    ...state,
    inventory: {
      ...inventory,
      quickSets,
      quickSetPending: pending,
      quickSetError: null,
    },
  };
}

/** `Os…` de la entrada al mundo: rellena `items` (crea el hueco si no hubo `xC`). */
export function reduceQuickSetsLegacy(
  state: SessionState,
  packet: PacketOf<"item.quickSetsLegacy">,
): SessionState {
  if (packet.sets.length === 0) return state;
  const quickSets = new Map(state.inventory.quickSets);
  for (const legacy of packet.sets) {
    quickSets.set(legacy.index, {
      index: legacy.index,
      icon: legacy.icon,
      name: legacy.name,
      items: legacy.items.map((i) => ({ guid: i.guid, position: i.position })),
    });
  }
  return { ...state, inventory: { ...state.inventory, quickSets } };
}

// Textos reales del servidor (sprint-28-t1) y sus originales franceses.
const REJECTION =
  /nombra primero|nommez d.abord|conjunto inv[aá]lido|ensemble invalide|conjunto est[aá] vac[ií]o|ensemble est vide|equipamiento r[aá]pido\s*:|[eé]quipement rapide\s*:/i;
const EQUIPPED =
  /equipo r[aá]pido '.*' ha sido equipado|[eé]quipement rapide '.*' a [eé]t[eé] [eé]quip[eé]/i;

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

/**
 * `cs` de equipamientos rápidos. Un rechazo se guarda en `quickSetError` y cancela lo pendiente;
 * «equipado» cierra el `equip` pendiente. Cualquier otro `cs` no cambia nada. El texto sigue
 * yendo al chat por su camino.
 */
export function reduceQuickSetText(
  state: SessionState,
  html: string,
): SessionState {
  const text = plainText(html);
  const { inventory } = state;
  if (REJECTION.test(text)) {
    return {
      ...state,
      inventory: {
        ...inventory,
        quickSetError: text,
        quickSetPending: new Map(),
      },
    };
  }
  if (EQUIPPED.test(text)) {
    const pending = new Map(inventory.quickSetPending);
    for (const [index, p] of pending) {
      if (p.action === "equip") pending.delete(index);
    }
    return {
      ...state,
      inventory: {
        ...inventory,
        quickSetPending: pending,
        quickSetError: null,
      },
    };
  }
  return state;
}

/**
 * Conjunto al que apunta un acceso rápido `{ kind: "quickSet", index }` del sprint 16. Su `index`
 * va de 1 a 10 (`-(n + 1)` en el cable), así que el hueco es `index - 1`.
 */
export function resolveQuickSetShortcut(
  state: SessionState,
  index: number,
): QuickSet | null {
  return state.inventory.quickSets.get(index - 1) ?? null;
}

function isInUse(state: SessionState, set: QuickSet | undefined): boolean {
  if (set === undefined || set.items === null || set.items.length === 0) {
    return false;
  }
  return set.items.every(
    (i) => state.inventory.items.get(i.guid)?.position === i.position,
  );
}

/**
 * Los 10 huecos. Con `now` el pendiente caduca a los 3 s; sin él se devuelve tal cual.
 */
export function selectQuickSets(
  state: SessionState,
  now?: number,
): QuickSetSlot[] {
  const slots: QuickSetSlot[] = [];
  for (let index = 0; index < QUICK_SET_SLOTS; index++) {
    const set = state.inventory.quickSets.get(index);
    const p = state.inventory.quickSetPending.get(index);
    const live =
      p !== undefined &&
      (now === undefined || now - p.at < QUICK_SET_PENDING_MS);
    slots.push({
      index,
      set: set ?? null,
      inUse: isInUse(state, set),
      pending: live ? p.action : null,
    });
  }
  return slots;
}
