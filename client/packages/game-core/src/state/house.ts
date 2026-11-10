/**
 * Estado de casas, cofres y teclado de código (sprint 24 T5). Fuentes en `packets/house.ts` de
 * `@dc/protocol`. Puro: los reducers no mutan.
 *
 * Reglas del servidor que condicionan el estado (Java 1.8.102, `02-game/src`):
 * - Al entrar en un mapa llega un `hP` por casa (y un `hL+` si es del jugador); tras comprar,
 *   vender o cambiar el precio se recargan todas las del mapa (`game/world/HouseManager.java:35-90,
 *   158-175`). Por eso `houses` se vacía en cada `GDM`.
 * - El teclado se abre con `KCK` desde las skills de casa (81/84/97) y de cofre (104/105/153),
 *   que el cliente envió antes con `GA500<celda>;<skill>` (`area/map/GameCase.java:1120-1208`).
 *   Un código erróneo llega como `KKE` seguido de `KV` (`area/map/entity/House.java:66-67`).
 * - `KK0|<n>` también reparte puntos de característica si el servidor abrió el teclado para eso
 *   (`game/GameClient.java:8519-8534`), así que `submitCode` solo vale con el teclado abierto por
 *   un `KCK`.
 */

import type { GuildEmblemWire, PacketOf } from "@dc/protocol";

import type { SessionState, WorldSystemsState } from "./types";

/** Skills de casa que abren el teclado o el diálogo (`GameCase.java:1120-1208`). */
export const HOUSE_SKILLS: readonly number[] = Object.freeze([
  81, 84, 97, 98, 108,
]);
/** Skills de cofre (`GameCase.java:1152-1195`). */
export const TRUNK_SKILLS: readonly number[] = Object.freeze([104, 105, 153]);

/** Casa del mapa (`hP`), con lo que añaden `hL+` (dueño) y `hG` (gremio). */
export interface HouseInfo {
  houseId: number;
  ownerPseudo: string | null;
  forSale: boolean;
  guild: { name: string; emblem: GuildEmblemWire | null } | null;
  /** `hL+`: solo si la casa es del jugador. */
  owned: { access: number; forSale: boolean; price: number } | null;
  /** `hG`: derechos del gremio sobre la casa; `null` sin `hG` o sin gremio. */
  guildRights: number | null;
}

/** Diálogo de compra o venta abierto por `hCK`. */
export interface HouseDialogState {
  houseId: number;
  price: number;
}

/** Teclado de código (`KCK`). `wrong` pasa a `true` con `KKE` y vuelve a `false` al enviar. */
export interface CodePadState {
  mode: "enter" | "set";
  digits: number;
  wrong: boolean;
  target: "house" | "trunk";
}

/**
 * Última respuesta `hG` (sprint 49, `GuildHouseRights`): la casa en la que está el personaje y, si la
 * comparte con su gremio, nombre, emblema y derechos. Dentro de la casa no llega `hP` (la puerta está
 * en otro mapa), así que vive aparte de `houses`.
 */
export interface HouseGuildShareState {
  houseId: number;
  guild: {
    name: string;
    emblem: GuildEmblemWire | null;
    rights: number;
  } | null;
}

/** Parte de `WorldSystemsState` que pertenece a T5; T2, T3 y T4 añaden el resto. */
export interface HouseSystemsState {
  houses: ReadonlyMap<number, HouseInfo>;
  /** `hG` de la casa actual; `null` hasta pedirlo y al cambiar de mapa. */
  houseGuild: HouseGuildShareState | null;
  /**
   * Casas del personaje vistas con `hL+` en esta sesión (sprint 49). No se vacía al cambiar de mapa:
   * dentro de la casa no llega `hL+` y hace falta para ofrecer la configuración de gremio.
   */
  ownedHouses: ReadonlySet<number>;
  houseDialog: HouseDialogState | null;
  codePad: CodePadState | null;
  /** Veces que el servidor dijo `KKE`; la UI lo observa porque `KKE` y `KV` llegan juntos. */
  codeWrongCount: number;
  /** Última skill enviada con `GA500` (`useObject`); decide el `target` del teclado. */
  lastSkill: number | null;
}

export type HouseReducerPacket = PacketOf<
  | "house.properties"
  | "house.owned"
  | "house.saleDialog"
  | "house.saleSet"
  | "house.close"
  | "house.guild"
  | "house.code"
>;

export function createHouseSystemsState(): HouseSystemsState {
  return {
    houses: new Map(),
    houseGuild: null,
    ownedHouses: new Set(),
    houseDialog: null,
    codePad: null,
    codeWrongCount: 0,
    lastSkill: null,
  };
}

/** `"trunk"` para las skills de cofre, `"house"` para las de casa y `null` para cualquier otra. */
export function codeTargetOf(skill: number | null): "house" | "trunk" | null {
  if (skill === null) return null;
  if (TRUNK_SKILLS.includes(skill)) return "trunk";
  return HOUSE_SKILLS.includes(skill) ? "house" : null;
}

function setWorld(
  state: SessionState,
  patch: Partial<WorldSystemsState>,
): SessionState {
  return { ...state, world: { ...state.world, ...patch } };
}

function patchHouse(
  state: SessionState,
  houseId: number,
  change: (house: HouseInfo) => HouseInfo,
): SessionState {
  const house = state.world.houses.get(houseId);
  if (house === undefined) return state;
  const houses = new Map(state.world.houses);
  houses.set(houseId, change(house));
  return setWorld(state, { houses });
}

function withOwned(state: SessionState, houseId: number): SessionState {
  const owned = state.world.ownedHouses;
  if (owned.has(houseId)) return state;
  return setWorld(state, { ownedHouses: new Set(owned).add(houseId) });
}

/** Guarda la skill de un `GA500` enviado (la usa `useObjectIntent`). */
export function noteSkillSent(
  state: SessionState,
  skill: number,
): SessionState {
  return state.world.lastSkill === skill
    ? state
    : setWorld(state, { lastSkill: skill });
}

/** Cada `GDM` vacía las casas, el diálogo y el teclado: lo del mapa anterior ya no vale. */
export function clearHousesOnNewMap(state: SessionState): SessionState {
  const w = state.world;
  if (
    w.houses.size === 0 &&
    w.houseGuild === null &&
    w.houseDialog === null &&
    w.codePad === null &&
    w.lastSkill === null
  ) {
    return state;
  }
  return setWorld(state, {
    houses: new Map(),
    houseGuild: null,
    houseDialog: null,
    codePad: null,
    lastSkill: null,
  });
}

export function reduceHouse(
  state: SessionState,
  packet: HouseReducerPacket,
): SessionState {
  switch (packet.kind) {
    case "house.properties": {
      const houses = new Map(state.world.houses);
      houses.set(packet.houseId, {
        houseId: packet.houseId,
        ownerPseudo: packet.ownerPseudo,
        forSale: packet.forSale,
        guild: packet.guild,
        owned: null,
        guildRights: null,
      });
      return setWorld(state, { houses });
    }
    case "house.owned":
      return patchHouse(
        withOwned(state, packet.houseId),
        packet.houseId,
        (h) => ({
          ...h,
          owned: {
            access: packet.access,
            forSale: packet.forSale,
            price: packet.price,
          },
        }),
      );
    case "house.saleDialog":
      // `hCK` responde a la skill de compra o venta: la consume, como el `KCK` (ver `reduceCode`).
      return setWorld(state, {
        houseDialog: { houseId: packet.houseId, price: packet.price },
        lastSkill: null,
      });
    case "house.saleSet":
      return patchHouse(state, packet.houseId, (h) => ({
        ...h,
        forSale: true,
        owned: {
          access: h.owned?.access ?? 0,
          forSale: true,
          price: packet.price,
        },
      }));
    case "house.close":
      return state.world.houseDialog === null
        ? state
        : setWorld(state, { houseDialog: null });
    case "house.guild":
      return patchHouse(
        setWorld(state, {
          houseGuild: { houseId: packet.houseId, guild: packet.guild },
        }),
        packet.houseId,
        (h) => ({
          ...h,
          guild:
            packet.guild === null
              ? null
              : { name: packet.guild.name, emblem: packet.guild.emblem },
          guildRights: packet.guild === null ? null : packet.guild.rights,
        }),
      );
    case "house.code":
      return reduceCode(state, packet);
  }
}

function reduceCode(
  state: SessionState,
  packet: PacketOf<"house.code">,
): SessionState {
  if ("close" in packet) {
    // `KV` cierra el teclado pero no toca `lastSkill`: el `KV` que acompaña a `KKE` puede llegar
    // después de que el cliente haya vuelto a mandar la skill (captura del e2e, 23-oct-2026).
    return state.world.codePad === null
      ? state
      : setWorld(state, { codePad: null });
  }
  if ("wrong" in packet) {
    const pad = state.world.codePad;
    return setWorld(state, {
      codePad: pad === null ? null : { ...pad, wrong: true },
      codeWrongCount: state.world.codeWrongCount + 1,
    });
  }
  const target = codeTargetOf(state.world.lastSkill);
  // El `KCK` solo sale tras una skill de casa o cofre; sin ella no hay teclado válido.
  if (target === null) return state;
  // El `KCK` consume la skill: otro `KCK` necesita una skill nueva (trampa `KK0|`).
  return setWorld(state, {
    codePad: {
      mode: packet.mode,
      digits: packet.digits,
      wrong: false,
      target,
    },
    lastSkill: null,
  });
}
