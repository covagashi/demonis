import type { FamilyEntry } from "../entry";
import { fail, hex, int, rest } from "../fields";

/**
 * Familia `hud` (sprint 16, T3): peso del inventario, regeneración de vida, barra de hechizos y
 * barra de objetos. Fuentes relativas a `02-game/src/`.
 */

/** `Ow<usados>|<máximo>` (`common/SocketManager.java:305-308`). */
export interface InventoryPodsPacket {
  kind: "inventory.pods";
  used: number;
  max: number;
}

/**
 * `ILS<ms>`: +1 PV cada `<ms>` ms desde ahora (`client/Player.java:1722-1730,1820-1826,2426-2427,
 * 4537`).
 */
export interface StatsRegenStartPacket {
  kind: "stats.regenStart";
  msPerHp: number;
}

/**
 * `ILF<n>`: `0` para la regeneración (entrar en pelea, `Player.java:1722-1730,2426`); `n > 0`
 * informa de los PV recuperados (`Player.java:3163-3174`).
 */
export interface StatsRegenStopPacket {
  kind: "stats.regenStop";
  restored: number;
}

/** Un hechizo de `SL`; `position` es `null` si va `_` (sin posición en la barra). */
export interface SpellListEntry {
  id: number;
  level: number;
  position: number | null;
}

/** `SL<id>~<nivel>~<posHex>;...` (`client/Player.java:2258-2285`, `common/SocketManager.java:2940-2942`). */
export interface SpellListPacket {
  kind: "spell.list";
  spells: SpellListEntry[];
}

/** `SM<id>|<posición decimal>` (`game/GameClient.java:10082-10099`). */
export interface SpellMovedPacket {
  kind: "spell.moved";
  spellId: number;
  position: number;
}

/** `SR<posición decimal>` (`game/GameClient.java:10101-10120`). */
export interface SpellRemovedPacket {
  kind: "spell.removed";
  position: number;
}

/** `SUK<id>~<nivel>`: subida o bajada de hechizo aceptada (`common/SocketManager.java:1169-1173`). */
export interface SpellUpgradeOkPacket {
  kind: "spell.upgradeOk";
  spellId: number;
  level: number;
}

/**
 * `SF+` / `SF-`: abre o cierra la ventana de olvidar un hechizo (Dopeul, pergamino u orden MJ;
 * `common/SocketManager.java:2338-2341`, `other/Dopeul.java:98`).
 */
export interface SpellForgetPacket {
  kind: "spell.forget";
  open: boolean;
}

/** `SUE`: subida o bajada rechazada (`common/SocketManager.java:1162-1166`). */
export interface SpellUpgradeErrorPacket {
  kind: "spell.upgradeError";
}

/**
 * `SB<efecto>;<hechizo>;<valor>`: boost de hechizo por equipo (`common/SocketManager.java:1048-1051`;
 * `client/Player.java:4006-4011`, el valor 0 lo quita).
 */
export interface SpellBoostPacket {
  kind: "spell.boost";
  effectId: number;
  spellId: number;
  value: number;
}

export type ItemShortcut =
  | { kind: "item"; templateId: number; effects: string }
  | { kind: "quickSet"; index: number };

/**
 * `OrA<pos>;<plantilla>;<efectos>` o `OrA<pos>;<-n>;QS` (`game/GameClient.java:8603-8634,8660`;
 * lista inicial en `client/Player.java:223-244,2614-2620`).
 */
export interface ItemShortcutAddedPacket {
  kind: "item.shortcutAdded";
  position: number;
  shortcut: ItemShortcut;
}

/** `OrR<pos>` (`game/GameClient.java:8646,8657-8666`). */
export interface ItemShortcutRemovedPacket {
  kind: "item.shortcutRemoved";
  position: number;
}

export type HudPacket =
  | InventoryPodsPacket
  | StatsRegenStartPacket
  | StatsRegenStopPacket
  | SpellListPacket
  | SpellMovedPacket
  | SpellRemovedPacket
  | SpellUpgradeOkPacket
  | SpellUpgradeErrorPacket
  | SpellForgetPacket
  | SpellBoostPacket
  | ItemShortcutAddedPacket
  | ItemShortcutRemovedPacket;

// common/SocketManager.java:305-308
function parsePods(line: string): InventoryPodsPacket {
  const parts = rest(line, "Ow").split("|");
  if (parts.length !== 2)
    fail(`Ow: se esperaban 2 campos, llegaron ${parts.length}`);
  return {
    kind: "inventory.pods",
    used: int(parts[0], "Ow.used"),
    max: int(parts[1], "Ow.max"),
  };
}

// client/Player.java:1722-1730,1820-1826
function parseRegenStart(line: string): StatsRegenStartPacket {
  return {
    kind: "stats.regenStart",
    msPerHp: int(rest(line, "ILS"), "ILS.ms"),
  };
}

// client/Player.java:1722-1730,3163-3174
function parseRegenStop(line: string): StatsRegenStopPacket {
  return {
    kind: "stats.regenStop",
    restored: int(rest(line, "ILF"), "ILF.restored"),
  };
}

// client/Player.java:2258-2285 (`parseSpellList` y `_hashedPositionToHex`: `_` si no hay posición)
function parseSpellList(line: string): SpellListPacket {
  const spells = rest(line, "SL")
    .split(";")
    .filter((entry) => entry !== "")
    .map((entry, i): SpellListEntry => {
      const parts = entry.split("~");
      if (parts.length !== 3)
        fail(`SL[${i}]: se esperaban 3 campos, llegaron ${parts.length}`);
      const position = parts[2];
      return {
        id: int(parts[0], `SL[${i}].id`),
        level: int(parts[1], `SL[${i}].level`),
        position: position === "_" ? null : hex(position, `SL[${i}].position`),
      };
    });
  return { kind: "spell.list", spells };
}

// game/GameClient.java:10082-10099
function parseSpellMoved(line: string): SpellMovedPacket {
  const parts = rest(line, "SM").split("|");
  if (parts.length !== 2)
    fail(`SM: se esperaban 2 campos, llegaron ${parts.length}`);
  return {
    kind: "spell.moved",
    spellId: int(parts[0], "SM.spellId"),
    position: int(parts[1], "SM.position"),
  };
}

// game/GameClient.java:10101-10120
function parseSpellRemoved(line: string): SpellRemovedPacket {
  return {
    kind: "spell.removed",
    position: int(rest(line, "SR"), "SR.position"),
  };
}

// common/SocketManager.java:1169-1173
function parseSpellUpgradeOk(line: string): SpellUpgradeOkPacket {
  const parts = rest(line, "SUK").split("~");
  if (parts.length !== 2)
    fail(`SUK: se esperaban 2 campos, llegaron ${parts.length}`);
  return {
    kind: "spell.upgradeOk",
    spellId: int(parts[0], "SUK.spellId"),
    level: int(parts[1], "SUK.level"),
  };
}

// common/SocketManager.java:2338-2341
function parseSpellForget(line: string): SpellForgetPacket {
  const sign = rest(line, "SF");
  if (sign !== "+" && sign !== "-") fail("SF: se esperaba + o -");
  return { kind: "spell.forget", open: sign === "+" };
}

// common/SocketManager.java:1162-1166
function parseSpellUpgradeError(line: string): SpellUpgradeErrorPacket {
  rest(line, "SUE");
  return { kind: "spell.upgradeError" };
}

// common/SocketManager.java:1048-1051
function parseSpellBoost(line: string): SpellBoostPacket {
  const parts = rest(line, "SB").split(";");
  if (parts.length !== 3)
    fail(`SB: se esperaban 3 campos, llegaron ${parts.length}`);
  return {
    kind: "spell.boost",
    effectId: int(parts[0], "SB.effectId"),
    spellId: int(parts[1], "SB.spellId"),
    value: int(parts[2], "SB.value"),
  };
}

// game/GameClient.java:8609-8634 (`OrA<pos>;<-n>;QS` y `OrA<pos>;<plantilla>;<efectos>`)
function parseShortcutAdded(line: string): ItemShortcutAddedPacket {
  const [posText, refText, ...more] = rest(line, "OrA").split(";");
  const position = int(posText, "OrA.position");
  if (refText === undefined) fail("OrA: falta la referencia");
  if (more.length === 1 && more[0] === "QS") {
    const ref = int(refText, "OrA.quickSet");
    if (ref < -10 || ref > -1) fail(`OrA.quickSet: fuera de -10..-1: ${ref}`);
    return {
      kind: "item.shortcutAdded",
      position,
      shortcut: { kind: "quickSet", index: -ref },
    };
  }
  return {
    kind: "item.shortcutAdded",
    position,
    shortcut: {
      kind: "item",
      templateId: int(refText, "OrA.templateId"),
      effects: more.join(";"),
    },
  };
}

// game/GameClient.java:8646,8657-8666
function parseShortcutRemoved(line: string): ItemShortcutRemovedPacket {
  return {
    kind: "item.shortcutRemoved",
    position: int(rest(line, "OrR"), "OrR.position"),
  };
}

/** Entradas de la familia (`Ow`, `ILS`, `ILF`, `SL`, `SM`, `SR`, `OrA`, `OrR`). */
export const HUD_ENTRIES: readonly FamilyEntry<HudPacket>[] = [
  {
    prefix: "Ow",
    kind: "inventory.pods",
    source: "common/SocketManager.java:305-308",
    parse: parsePods,
  },
  {
    prefix: "ILS",
    kind: "stats.regenStart",
    source: "client/Player.java:1722-1730,1820-1826,2426-2427,4542",
    parse: parseRegenStart,
  },
  {
    prefix: "ILF",
    kind: "stats.regenStop",
    source: "client/Player.java:1722-1730,3163-3174",
    parse: parseRegenStop,
  },
  {
    prefix: "SL",
    kind: "spell.list",
    source: "client/Player.java:2258-2285; common/SocketManager.java:2940-2942",
    parse: parseSpellList,
  },
  {
    prefix: "SM",
    kind: "spell.moved",
    source: "game/GameClient.java:10082-10099",
    parse: parseSpellMoved,
  },
  {
    prefix: "SR",
    kind: "spell.removed",
    source: "game/GameClient.java:10101-10120",
    parse: parseSpellRemoved,
  },
  {
    prefix: "SUK",
    kind: "spell.upgradeOk",
    source:
      "common/SocketManager.java:1169-1173; game/GameClient.java:10035-10067",
    parse: parseSpellUpgradeOk,
  },
  {
    prefix: "SF",
    kind: "spell.forget",
    source: "common/SocketManager.java:2338-2341; other/Dopeul.java:98",
    parse: parseSpellForget,
  },
  {
    prefix: "SUE",
    kind: "spell.upgradeError",
    source:
      "common/SocketManager.java:1162-1166; game/GameClient.java:10035-10067",
    parse: parseSpellUpgradeError,
  },
  {
    prefix: "SB",
    kind: "spell.boost",
    source: "common/SocketManager.java:1048-1051; client/Player.java:4006-4011",
    parse: parseSpellBoost,
  },
  {
    prefix: "OrA",
    kind: "item.shortcutAdded",
    source: "game/GameClient.java:8603-8634; client/Player.java:223-244",
    parse: parseShortcutAdded,
  },
  {
    prefix: "OrR",
    kind: "item.shortcutRemoved",
    source: "game/GameClient.java:8646,8657-8666",
    parse: parseShortcutRemoved,
  },
];
