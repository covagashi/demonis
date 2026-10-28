import type { FamilyEntry } from "../entry";
import { fail, int, rest } from "../fields";

/**
 * Paquetes de entrada al juego que no tenían parser (sprint 32 T4.1, huecos H01 a H03 de
 * `docs/parity/review.md`): `eL`, `ZS` y `al`. Los manda `Player.java:2444-2449` justo después de
 * `ASK`. Fuentes relativas a `02-game/src/`.
 */

/**
 * `eL<máscara>|0`: gestos conocidos (`client/Player.java:903-907`, `getCompiledEmote`). El
 * servidor suma `2 << (id - 2)` por gesto, es decir el bit `id - 1`, en un `int` de Java con
 * signo (el gesto 32 desborda): `mask` conserva el valor tal cual llega y `emotes` los ids
 * 1 a 32 de los bits encendidos, ordenados.
 */
export interface CharEmotesPacket {
  kind: "char.emotes";
  mask: number;
  emotes: number[];
}

/** `ZS<alineación>`: alineación del personaje (`common/SocketManager.java:281-285`). */
export interface CharAlignmentPacket {
  kind: "char.alignment";
  alignment: number;
}

export interface SubareaAlignment {
  subareaId: number;
  alignment: number;
}

/**
 * `al|<subárea>;<alineación>|...`: estado de las subáreas conquistables
 * (`common/SocketManager.java:293-297`, `game/world/World.java:1168-1180`). Va con la conquista,
 * excluida del cliente: se parsea y el núcleo lo ignora.
 */
export interface ConquestSubareasPacket {
  kind: "conquest.subareas";
  subareas: SubareaAlignment[];
}

export type WorldEntryPacket =
  | CharEmotesPacket
  | CharAlignmentPacket
  | ConquestSubareasPacket;

// common/SocketManager.java:2275-2277; client/Player.java:903-907
function parseEmotes(line: string): CharEmotesPacket {
  const parts = rest(line, "eL").split("|");
  if (parts.length !== 2) fail("eL: se esperaban 2 campos");
  const mask = int(parts[0], "eL.mask");
  if (mask < -(2 ** 31) || mask > 2 ** 31 - 1) fail("eL.mask: fuera de int32");
  const emotes: number[] = [];
  for (let bit = 0; bit < 32; bit++) {
    if (((mask >>> bit) & 1) === 1) emotes.push(bit + 1);
  }
  return { kind: "char.emotes", mask, emotes };
}

// common/SocketManager.java:281-285
function parseAlignment(line: string): CharAlignmentPacket {
  return {
    kind: "char.alignment",
    alignment: int(rest(line, "ZS"), "ZS.alignment"),
  };
}

// common/SocketManager.java:293-297; game/world/World.java:1168-1180
function parseSubareas(line: string): ConquestSubareasPacket {
  const body = rest(line, "al");
  if (!body.startsWith("|")) fail("al: se esperaba `|` tras el prefijo");
  const subareas: SubareaAlignment[] = [];
  for (const raw of body.slice(1).split("|")) {
    if (raw === "") continue;
    const f = raw.split(";");
    if (f.length !== 2) fail("al: cada entrada es <subárea>;<alineación>");
    subareas.push({
      subareaId: int(f[0], "al.subarea"),
      alignment: int(f[1], "al.alignment"),
    });
  }
  return { kind: "conquest.subareas", subareas };
}

/** Entradas de la familia (`eL`, `ZS`, `al`). */
export const WORLD_ENTRY_ENTRIES: readonly FamilyEntry<WorldEntryPacket>[] = [
  {
    prefix: "eL",
    kind: "char.emotes",
    source: "common/SocketManager.java:2275-2277; client/Player.java:903-907",
    parse: parseEmotes,
  },
  {
    prefix: "ZS",
    kind: "char.alignment",
    source: "common/SocketManager.java:281-285; client/Player.java:2444",
    parse: parseAlignment,
  },
  {
    prefix: "al",
    kind: "conquest.subareas",
    source:
      "common/SocketManager.java:293-297; game/world/World.java:1168-1180",
    parse: parseSubareas,
  },
];
