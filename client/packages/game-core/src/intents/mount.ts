/**
 * Intenciones de montura, establo y cercado (sprint 24 T4). Envían `R*`, `Er*` y `Ef*`
 * (`game/GameClient.java:9729-9882` y `:5179+`, `:5326+`, en `02-game/src`). Ninguna vale en pelea.
 * `toggleRide` exige montura equipada y montable; el servidor además pide nivel 60 y calla si no
 * se cumple (sprint 24 T1), cosa que el cliente no comprueba.
 */

import { out } from "@dc/protocol";

import { PARK_EXCHANGE_TYPE } from "../state/mount";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  BuyParkIntent,
  CastrateMountIntent,
  CloseParkDialogIntent,
  DescribeMountIntent,
  FreeMountIntent,
  IntentOutcome,
  MoveParkMountIntent,
  MoveStableMountIntent,
  RemoveParkObjectIntent,
  RenameMountIntent,
  SellParkIntent,
  SetMountXpShareIntent,
  ToggleRideIntent,
} from "./types";

export const MOUNT_NAME_MAX = 20;
export const MOUNT_XP_SHARE_MAX = 90;
export const PARK_PRICE_MAX = 2_000_000_000;

function send(state: SessionState, line: string): IntentOutcome {
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}

/** Fase de mundo, personaje presente y fuera de pelea; `null` si todo va bien. */
function gate(state: SessionState): IntentOutcome | null {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  return null;
}

/** `Rr`: montar o desmontar. */
export function toggleRideIntent(
  state: SessionState,
  _intent: ToggleRideIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  const mount = state.world.mount.equipped;
  if (mount === null) return refuse(state, "noMount");
  if (!mount.mountable) return refuse(state, "notMountable");
  return send(state, out.mount.ride());
}

/** `Rx<porcentaje>`: XP donada, entero de 0 a 90. */
export function setMountXpShareIntent(
  state: SessionState,
  intent: SetMountXpShareIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (state.world.mount.equipped === null) return refuse(state, "noMount");
  const { percent } = intent;
  if (
    !Number.isSafeInteger(percent) ||
    percent < 0 ||
    percent > MOUNT_XP_SHARE_MAX
  ) {
    return refuse(state, "invalid");
  }
  return send(state, out.mount.xpShare(percent));
}

/** `Rn<nombre>`: de 1 a 20 caracteres, sin `|` (separador del cable) ni `:` (el de la cadena de montura). */
export function renameMountIntent(
  state: SessionState,
  intent: RenameMountIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (state.world.mount.equipped === null) return refuse(state, "noMount");
  const { name } = intent;
  if (
    typeof name !== "string" ||
    name.length < 1 ||
    name.length > MOUNT_NAME_MAX ||
    /[|:]/.test(name)
  ) {
    return refuse(state, "invalid");
  }
  return send(state, out.mount.rename(name));
}

/** `Rc`: castrar la montura equipada. */
export function castrateMountIntent(
  state: SessionState,
  _intent: CastrateMountIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (state.world.mount.equipped === null) return refuse(state, "noMount");
  return send(state, out.mount.castrate());
}

/** `Rf`: liberar la montura equipada (la UI pide confirmación). */
export function freeMountIntent(
  state: SessionState,
  _intent: FreeMountIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (state.world.mount.equipped === null) return refuse(state, "noMount");
  return send(state, out.mount.free());
}

/**
 * Pide la descripción de una montura conocida (equipada, establo o cercado): `Rd<id>|<tiempo>` para
 * las propias y `Rp<id>` para las del cercado. `id` es el de la montura (negativo).
 */
/**
 * Id de la montura (negativo, como el resto) de un certificado: el efecto 995 guarda `-id`
 * (`game/GameClient.java:3456`) y `describe` lo vuelve a poner en positivo en `Rd`
 * (`:9861-9868`). `null` si el objeto no es un certificado.
 */
export function certificateMountId(item: {
  effects: readonly { id: number; p1?: number }[];
}): number | null {
  const effect = item.effects.find((e) => e.id === 995);
  return typeof effect?.p1 === "number" && effect.p1 !== 0 ? -effect.p1 : null;
}

export function describeMountIntent(
  state: SessionState,
  intent: DescribeMountIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  const { id, time } = intent;
  if (!Number.isSafeInteger(id)) return refuse(state, "invalid");
  const world = state.world;
  if (world.park?.paddock.some((m) => m.id === id) === true) {
    return send(state, out.mount.describePark(id));
  }
  // H67 (sprint 47): también la montura de un certificado de la bolsa (efecto 995).
  const own =
    world.mount.equipped?.id === id ||
    world.park?.stable.some((m) => m.id === id) === true ||
    [...state.inventory.items.values()].some(
      (item) => certificateMountId(item) === id,
    );
  if (!own) return refuse(state, "notFound");
  const wait = time ?? 0;
  if (!Number.isSafeInteger(wait) || wait < 0) return refuse(state, "invalid");
  return send(state, out.mount.describe(id, wait));
}

function parkOpen(state: SessionState): boolean {
  return (
    state.exchange?.type === PARK_EXCHANGE_TYPE && state.world.park !== null
  );
}

/**
 * Movimientos del establo (`Er<c><id>`). Con `fromCertificate`, `id` es el guid del certificado
 * (decimal); en el resto es el id de la montura. Exige el `ECK16` abierto.
 */
export function moveStableMountIntent(
  state: SessionState,
  intent: MoveStableMountIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (!parkOpen(state)) return refuse(state, "unavailable");
  const { move, id } = intent;
  if (!Number.isSafeInteger(id)) return refuse(state, "invalid");
  const op = move;
  const park = state.world.park;
  const equipped = state.world.mount.equipped;
  const inStable = park?.stable.some((m) => m.id === id) === true;
  if (op === "toCertificate" || op === "equip") {
    if (!inStable) return refuse(state, "notFound");
    if (op === "equip" && equipped !== null) return refuse(state, "occupied");
  } else if (op === "unequip") {
    if (equipped === null || equipped.id !== id) {
      return refuse(state, "notFound");
    }
  }
  return send(state, out.mount.stableMove(op, id));
}

/** `Efp<id>` (establo -> cercado) o `Efg<id>` (cercado -> establo). */
export function moveParkMountIntent(
  state: SessionState,
  intent: MoveParkMountIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (!parkOpen(state)) return refuse(state, "unavailable");
  const { move, id } = intent;
  if (!Number.isSafeInteger(id)) return refuse(state, "invalid");
  const park = state.world.park;
  const list = move === "toPark" ? park?.stable : park?.paddock;
  if (list?.some((m) => m.id === id) !== true) return refuse(state, "notFound");
  return send(state, out.mount.parkMove(move, id));
}

/** `Rb`: comprar el cercado del diálogo `RD` abierto. */
export function buyParkIntent(
  state: SessionState,
  _intent: BuyParkIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (state.world.park?.saleDialog == null) return refuse(state, "unavailable");
  return send(state, out.mount.buyPark());
}

/** `Rs<precio>`: poner en venta el cercado del diálogo abierto (1 a 2 000 000 000). */
export function sellParkIntent(
  state: SessionState,
  intent: SellParkIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (state.world.park?.saleDialog == null) return refuse(state, "unavailable");
  const { price } = intent;
  if (!Number.isSafeInteger(price) || price < 1 || price > PARK_PRICE_MAX) {
    return refuse(state, "invalid");
  }
  return send(state, out.mount.sellPark(price));
}

/** `Rv`: cierra el diálogo de compra o venta. */
export function closeParkDialogIntent(
  state: SessionState,
  _intent: CloseParkDialogIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  const park = state.world.park;
  if (park === null || park.saleDialog === null) {
    return refuse(state, "unavailable");
  }
  return send(
    {
      ...state,
      world: { ...state.world, park: { ...park, saleDialog: null } },
    },
    out.mount.closePark(),
  );
}

/** Derecho de gremio «acondicionar los cercados» (`G_AMENCLOS`, `GameClient.java:9966`). */
const PARK_FITTING_RIGHT = 8192;

/**
 * `Ro<celda>` (`game/GameClient.java:9955-9988`): quitar un objeto de crianza del cercado del gremio
 * propio (`DofusBattlefield.as:2386-2394`, solo si `MountPark.isMine`). Hace falta el derecho
 * `AMENCLOS` y que en la celda haya un objeto con durabilidad (`GDO` con cinco campos).
 */
export function removeParkObjectIntent(
  state: SessionState,
  intent: RemoveParkObjectIntent,
  _now: number,
): IntentOutcome {
  const blocked = gate(state);
  if (blocked !== null) return blocked;
  if (!Number.isSafeInteger(intent.cell)) return refuse(state, "invalid");
  const guild = state.social.guild;
  if (guild === null) return refuse(state, "noGuild");
  const park = state.world.park;
  if (
    park === null ||
    park.mapId !== state.map?.id ||
    park.guild?.name !== guild.name
  ) {
    return refuse(state, "notFound");
  }
  if (guild.myRights !== 1 && (guild.myRights & PARK_FITTING_RIGHT) === 0) {
    return refuse(state, "noRights");
  }
  const obj = state.world.mapScene.groundObjects.get(intent.cell);
  if (obj?.durability === undefined) return refuse(state, "notFound");
  return send(state, out.mount.removeParkObject(intent.cell));
}
