/**
 * Descifrado y decodificación de `mapData` (contrato C5, sprint 11 T1).
 *
 * Fuentes: servidor `02-game/src/common/CryptManager.java:78-118` (celdas) y `:120-216` (cifrado
 * y clave); cliente `ank/battlefield/utils/Compressor.as:39-83`; `docs/research/01-protocolo.md`
 * §7.2-7.3 y `04-reglas-cliente.md` §2.4.
 */

import {
  HASH,
  MAP_TRIGGER_LAYEROBJECTS,
  MAP_UNWALKABLE_LAYEROBJECTS,
} from "./constants";

/** Dato de mapa inválido (alfabeto, longitud o hexadecimal). */
export class MapDataError extends Error {
  override readonly name = "MapDataError";
}

/** Una celda decodificada (10 caracteres de `mapData`). Campos de la tabla de P §7.3 / R §2.4. */
export interface CellData {
  /** Los 10 caracteres originales. */
  raw: string;
  /** 0 o 1: si 0 la celda no existe visualmente. */
  active: number;
  /** 0 o 1: 1 = no bloquea la visión. */
  lineOfSight: number;
  layerGroundRot: number;
  groundLevel: number;
  /** 0 no caminable; 1 solo como destino; 2..7 caminable con coste extra. */
  movement: number;
  layerGroundNum: number;
  groundSlope: number;
  layerGroundFlip: number;
  layerObject1Num: number;
  layerObject1Rot: number;
  layerObject1Flip: number;
  layerObject2Flip: number;
  layerObject2Interactive: number;
  layerObject2Num: number;
  /**
   * Caminable para el servidor: `movement != 0` y no uno de los dos patrones especiales
   * (`CryptManager.java:99-104`).
   */
  serverWalkable: boolean;
  isTrigger: boolean;
  isUnwalkableObject: boolean;
  /**
   * `(groundSlope == 1 ? 0 : 0.5) + (groundLevel - 7)` (`GameCase.java:81-89`, `MapHandler.as:893-899`).
   * Es la altura del Flash (dibujo, `spriteYOffset`); la de la LdV del servidor es `serverHeight`.
   */
  height: number;
  /**
   * Terreno moderno de la 1.8.102 (`modernTerrain.ts`, `GameCase.java:91-96`): `null` salvo en las
   * celdas de un mapa admitido por `ModernTerrainCells.admits`, donde lo rellena
   * `applyModernTerrain`. `modernHeight` = `floor * 27f / 860f`.
   */
  modernHeight: number | null;
  /** Caminable en pelea según el terreno moderno (`terrain.fight`), o `null`. */
  modernFightWalkable: boolean | null;
  /**
   * Caminable fuera de pelea según el terreno moderno (`terrain.roleplay`), o `null`. El servidor
   * lo usa al validar caminos fuera de pelea; el cliente todavía no (ver `docs/fight.md`, T3b).
   */
  modernRoleplayWalkable: boolean | null;
}

/** Altura que usa el servidor en la LdV (`GameCase.height`): la moderna si la hay. */
export function serverHeight(
  cell: Pick<CellData, "height" | "modernHeight">,
): number {
  return cell.modernHeight ?? cell.height;
}

/**
 * `movement` con que se razona en pelea (A*, alcanzables, `freeCell`, `walkable`). Sin terreno
 * moderno es `movement`. Con él, el servidor decide por `terrain.fight`
 * (`GameCase.isWalkable(..., inFight, ...)`, `GameCase.java:117-119`): no caminable → `0`;
 * caminable → `movement` si ya era 2..7 y, si no, `4` (coste normal del A* del Flash).
 */
export function fightMovement(
  cell: Pick<CellData, "movement" | "modernFightWalkable">,
): number {
  if (cell.modernFightWalkable === null) return cell.movement;
  if (!cell.modernFightWalkable) return 0;
  return cell.movement >= 2 ? cell.movement : 4;
}

/** Número de celdas de un mapa `w x h`: `w*h + (w-1)*(h-1)` (479 en 15x17). */
export function cellCountFor(w: number, h: number): number {
  return w * h + (w - 1) * (h - 1);
}

// ---------------------------------------------------------------------------------------------
// Descifrado (CryptManager.java:120-216)
// ---------------------------------------------------------------------------------------------

/**
 * Sustituye cada `%XX` por el carácter de código `0xXX` (latin1). No trata `+` y deja intacto un
 * `%` que no va seguido de dos dígitos hexadecimales. No usa `decodeURIComponent` (falla con
 * secuencias que no son UTF-8 válidas).
 */
function unescapeLatin1(s: string): string {
  return s.replace(/%([0-9a-fA-F]{2})/g, (_, h: string) =>
    String.fromCharCode(Number.parseInt(h, 16)),
  );
}

const HEX_PAIR = /^[0-9a-fA-F]{2}$/;

/** Pares hexadecimales a caracteres (`CryptManager.java:197-206`); un trailing impar se ignora. */
function hexToChars(hex: string): string {
  let out = "";
  for (let i = 0; i + 2 <= hex.length; i += 2) {
    const pair = hex.slice(i, i + 2);
    if (!HEX_PAIR.test(pair)) {
      throw new MapDataError(
        `par hexadecimal inválido «${pair}» en la posición ${i}`,
      );
    }
    out += String.fromCharCode(Number.parseInt(pair, 16));
  }
  return out;
}

/** `prepareKey`: clave hexadecimal a texto y `unescape` (`CryptManager.java:197-206`). */
function prepareKey(keyHex: string): string {
  return unescapeLatin1(hexToChars(keyHex));
}

/** Suma de `código % 16` módulo 16 (`CryptManager.java:120-134`): un dígito hex 0..15. */
function keyChecksum(key: string): number {
  let sum = 0;
  for (let i = 0; i < key.length; i++) sum += key.charCodeAt(i) % 16;
  return sum % 16;
}

/**
 * Descifra el `mapData` de la BD (`CryptManager.java:136-156`): XOR de cada byte hexadecimal con
 * `clave[(i + checksum*2) % largo]` y `unescape` final. Con clave vacía devuelve el dato tal cual.
 * Lanza `MapDataError` si la clave o el dato tienen pares no hexadecimales (el servidor, en ese
 * caso, deja el dato cifrado: `GameMap.java:157-161`).
 */
export function decryptMapData(hex: string, keyHex: string): string {
  if (keyHex === "") return hex;
  const key = prepareKey(keyHex);
  if (key.length === 0) return hex;
  const c = keyChecksum(key) * 2;
  let out = "";
  for (let i = 0; i + 2 <= hex.length; i += 2) {
    const pair = hex.slice(i, i + 2);
    if (!HEX_PAIR.test(pair)) {
      throw new MapDataError(
        `par hexadecimal inválido «${pair}» en la posición ${i}`,
      );
    }
    const k = key.charCodeAt((i / 2 + c) % key.length);
    out += String.fromCharCode(Number.parseInt(pair, 16) ^ k);
  }
  return unescapeLatin1(out);
}

// ---------------------------------------------------------------------------------------------
// Decodificación de celdas (CryptManager.java:78-118)
// ---------------------------------------------------------------------------------------------

const HASH_INDEX: ReadonlyMap<string, number> = new Map(
  [...HASH].map((ch, i) => [ch, i] as const),
);

/** Parches de celda que el servidor trata como no caminables (`CryptManager.java:99-104`). */
const SERVER_BLOCKED_RAW: ReadonlySet<string> = new Set([
  "bhGaeaaaaa",
  "Hhaaeaaaaa",
]);

/**
 * Decodifica 10 caracteres de `HASH`. Lanza `MapDataError` si la longitud no es 10 o algún
 * carácter no está en `HASH`.
 */
export function decodeCell(chars10: string): CellData {
  if (chars10.length !== 10) {
    throw new MapDataError(
      `una celda tiene 10 caracteres, llegaron ${chars10.length}`,
    );
  }
  const b: number[] = [];
  for (const ch of chars10) {
    const v = HASH_INDEX.get(ch);
    if (v === undefined)
      throw new MapDataError(`carácter «${ch}» fuera de HASH`);
    b.push(v);
  }
  const [b0, b1, b2, b3, b4, b5, b6, b7, b8, b9] = b as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const movement = (b2 & 0x38) >> 3;
  const groundLevel = b1 & 0x0f;
  const groundSlope = (b4 & 0x3c) >> 2;
  const layerObject1Num = ((b0 & 4) << 11) + ((b4 & 1) << 12) + (b5 << 6) + b6;
  const layerObject2Num = ((b0 & 2) << 12) + ((b7 & 1) << 12) + (b8 << 6) + b9;
  return {
    raw: chars10,
    active: (b0 & 0x20) >> 5,
    lineOfSight: b0 & 1,
    layerGroundRot: (b1 & 0x30) >> 4,
    groundLevel,
    movement,
    layerGroundNum: ((b0 & 0x18) << 6) + ((b2 & 7) << 6) + b3,
    groundSlope,
    layerGroundFlip: (b4 & 2) >> 1,
    layerObject1Num,
    layerObject1Rot: (b7 & 0x30) >> 4,
    layerObject1Flip: (b7 & 8) >> 3,
    layerObject2Flip: (b7 & 4) >> 2,
    layerObject2Interactive: (b7 & 2) >> 1,
    layerObject2Num,
    serverWalkable: movement !== 0 && !SERVER_BLOCKED_RAW.has(chars10),
    isTrigger:
      MAP_TRIGGER_LAYEROBJECTS.includes(layerObject1Num) ||
      MAP_TRIGGER_LAYEROBJECTS.includes(layerObject2Num),
    isUnwalkableObject:
      MAP_UNWALKABLE_LAYEROBJECTS.includes(layerObject1Num) ||
      MAP_UNWALKABLE_LAYEROBJECTS.includes(layerObject2Num),
    height: (groundSlope === 1 ? 0 : 0.5) + (groundLevel - 7),
    modernHeight: null,
    modernFightWalkable: null,
    modernRoleplayWalkable: null,
  };
}

/**
 * Decodifica el `mapData` descifrado. Exige longitud múltiplo de 10 y solo caracteres de
 * `HASH`; si no, lanza `MapDataError`. No exige un número de celdas concreto: lo comprueba
 * quien llama (`buildMapState`, mapas irregulares).
 */
export function decodeMapData(plain: string): CellData[] {
  if (plain.length % 10 !== 0) {
    throw new MapDataError(
      `la longitud del mapData (${plain.length}) no es múltiplo de 10`,
    );
  }
  const cells: CellData[] = [];
  for (let i = 0; i < plain.length; i += 10) {
    cells.push(decodeCell(plain.slice(i, i + 10)));
  }
  return cells;
}
