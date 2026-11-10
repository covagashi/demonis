/**
 * Libro de artesanos y modo público (sprint 48, H39). Fuentes relativas a `02-game/src/`:
 *
 * - `ECK14|<oficio>;<oficio>...` abre el libro (skill 170, `area/map/GameCase.java:1290-1294`); `EV`
 *   lo cierra. `EJF<oficio>` pide las filas y el servidor contesta un `EJ+` por artesano conectado
 *   con ese oficio (`game/GameClient.java:5887-5923`); el cliente vacía la lista antes de pedir otro
 *   oficio (AS2 `CrafterList.as`, `itemSelected`).
 * - `EW+`/`EW-` solos dicen si el modo público propio está activo (`:5925-5957`). Los `Ej±<oficio>`
 *   que lo acompañan (uno por oficio, 33 en Demonis) no cambian nada más: el Flash escribe una línea
 *   de chat por cada uno (`onCrafterReference`); aquí se resume en una sola (`docs/decisions.md`).
 *
 * Las filas guardan solo lo que enseña la ficha del Flash (`CrafterCard.as`).
 */

import type { PacketOf, ServerPacket } from "@dc/protocol";

import { pushInfoChatLine } from "../chat/reducer";
import type { SessionState } from "./types";

export interface CrafterEntry {
  playerId: number;
  name: string;
  jobId: number;
  level: number;
  mapId: number;
  inWorkshop: boolean;
  breed: number;
  sex: number;
  colors: readonly [number, number, number];
  accessories: string;
  notFree: boolean;
  freeIfFailed: boolean;
  resourcesNeeded: boolean;
  /** Casillas mínimas como las enseña el Flash: 2 si el servidor manda 0 o 1 (`JobOptions.as`). */
  minSlots: number;
}

export interface CrafterBookState {
  /** Oficios del desplegable (`ECK14`), en el orden del servidor. */
  jobs: readonly number[];
  /** Oficio pedido con `EJF`; `null` antes del primero. */
  jobId: number | null;
  crafters: readonly CrafterEntry[];
}

export interface CraftersSystemsState {
  crafterBook: CrafterBookState | null;
  /** Modo público propio (`EW+`/`EW-`); el servidor lo olvida al reconectar (`Player.java:484`). */
  publicMode: boolean;
}

export function createCraftersSystemsState(): CraftersSystemsState {
  return { crafterBook: null, publicMode: false };
}

/** Plantilla de los oficios de `ECK14`: lista de enteros separados por `;`. */
function parseBookJobs(data: string | null): number[] {
  const jobs: number[] = [];
  for (const piece of (data ?? "").split(";")) {
    const id = Number(piece);
    if (piece !== "" && Number.isSafeInteger(id)) jobs.push(id);
  }
  return jobs;
}

function withBook(
  state: SessionState,
  crafterBook: CrafterBookState | null,
): SessionState {
  return { ...state, world: { ...state.world, crafterBook } };
}

function reduceCrafter(
  state: SessionState,
  book: CrafterBookState,
  packet: PacketOf<"job.crafter">,
): SessionState {
  // Filas de otro oficio (respuesta tardía a un `EJF` anterior): fuera.
  if (book.jobId !== null && packet.jobId !== book.jobId) return state;
  const rest = book.crafters.filter((c) => c.playerId !== packet.playerId);
  if (packet.op === "remove") {
    return rest.length === book.crafters.length
      ? state
      : withBook(state, { ...book, crafters: rest });
  }
  const entry: CrafterEntry = {
    playerId: packet.playerId,
    name: packet.name,
    jobId: packet.jobId,
    level: packet.level,
    mapId: packet.mapId,
    inWorkshop: packet.inWorkshop,
    breed: packet.breed,
    sex: packet.sex,
    colors: packet.colors,
    accessories: packet.accessories,
    notFree: packet.notFree,
    freeIfFailed: packet.freeIfFailed,
    resourcesNeeded: packet.resourcesNeeded,
    minSlots: packet.publicSlots <= 1 ? 2 : packet.publicSlots,
  };
  const index = book.crafters.findIndex((c) => c.playerId === packet.playerId);
  const crafters =
    index === -1
      ? [...book.crafters, entry]
      : book.crafters.map((c, i) => (i === index ? entry : c));
  return withBook(state, { ...book, crafters });
}

/** Marca el oficio pedido y vacía la lista (lo llama la intención `findCrafters`). */
export function startCrafterSearch(
  state: SessionState,
  jobId: number,
): SessionState {
  const book = state.world.crafterBook;
  if (book === null) return state;
  return withBook(state, { ...book, jobId, crafters: [] });
}

export function reduceCrafters(
  state: SessionState,
  packet: ServerPacket,
  now: number,
): SessionState {
  switch (packet.kind) {
    case "exchange.create":
      if (packet.type === 14) {
        return withBook(state, {
          jobs: parseBookJobs(packet.data),
          jobId: null,
          crafters: [],
        });
      }
      return state.world.crafterBook === null ? state : withBook(state, null);
    case "exchange.leave":
      return state.world.crafterBook === null ? state : withBook(state, null);
    case "job.crafter": {
      const book = state.world.crafterBook;
      return book === null ? state : reduceCrafter(state, book, packet);
    }
    case "job.publicMode": {
      if (packet.enabled === state.world.publicMode) return state;
      const next = {
        ...state,
        world: { ...state.world, publicMode: packet.enabled },
      };
      return pushInfoChatLine(
        next,
        packet.enabled
          ? "Modo público activado: tus oficios aparecen en el libro de artesanos."
          : "Modo público desactivado: tus oficios ya no aparecen en el libro de artesanos.",
        now,
      );
    }
    case "char.selected":
      return state.world.publicMode || state.world.crafterBook !== null
        ? {
            ...state,
            world: { ...state.world, ...createCraftersSystemsState() },
          }
        : state;
    default:
      return state;
  }
}
