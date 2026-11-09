import { HASH } from "../crypt";
import type { FamilyEntry } from "../entry";
import { fail, flag, int, rest, splitAtLeast, splitExact } from "../fields";

/**
 * Familia `fight` y `map.cellOverride` (sprint 17). T1 fija los tipos; T2 escribe los parsers y
 * llena `FIGHT_ENTRIES`. Formatos exactos: `sprints/sprint-17-combate-nucleo.md`, «Paquetes S→C
 * de pelea» y «Fin de pelea»; contrato: `docs/fight.md`. Fuentes relativas a `02-game/src/`.
 */

/**
 * `GJK<estado>|<cancelar>|<duelo>|<espectador>|<msColocación>|<tipo>`
 * (`common/SocketManager.java:484-495`). `state` 2 = colocación, 3 = en curso (reincorporación).
 */
export interface FightJoinPacket {
  kind: "fight.join";
  state: number;
  canCancel: boolean;
  duel: boolean;
  spectator: boolean;
  placementMs: number;
  fightType: number;
}

/**
 * `GP<celdasEquipo0>|<celdasEquipo1>|<miEquipo>`, celdas en códigos de 2 caracteres
 * (`codeToCell`, sprint 11; `SocketManager.java:497-508`).
 */
export interface FightPlacesPacket {
  kind: "fight.places";
  teams: readonly [readonly number[], readonly number[]];
  myTeam: number;
}

/** `GIC|<id>;<celda>;1[|...]` con `|` final opcional (`SocketManager.java:629-638,824-869`). */
export interface FightPositionsPacket {
  kind: "fight.positions";
  entries: readonly { id: number; cell: number }[];
}

/** `GICe`: colocación rechazada. */
export interface FightPositionErrorPacket {
  kind: "fight.positionError";
}

/** `GR<0|1><id>` (`SocketManager.java:721-738`). */
export interface FightReadyPacket {
  kind: "fight.ready";
  ready: boolean;
  id: number;
}

/** `GS` (`SocketManager.java:871-888`). */
export interface FightStartPacket {
  kind: "fight.start";
}

/** `GTL|<id>|<id>...`; entradas vacías ignoradas (`fight/Fight.java:7002-7009`). */
export interface FightTurnListPacket {
  kind: "fight.turnList";
  ids: readonly number[];
}

/**
 * `GTS<id>|<ms>[|<turnoTotal>][|1]` (`SocketManager.java:946-958`). `total` es `null` si falta
 * (reincorporación); `passive` = cuarto campo `1`.
 */
export interface FightTurnStartPacket {
  kind: "fight.turnStart";
  id: number;
  durationMs: number;
  total: number | null;
  passive: boolean;
}

/** `GTF<id>` (`SocketManager.java:1127-1139`). */
export interface FightTurnEndPacket {
  kind: "fight.turnEnd";
  id: number;
}

/** `GTR<id>` (`SocketManager.java:1142-1153`). No se contesta (decisión 5). */
export interface FightTurnReadyPacket {
  kind: "fight.turnReady";
  id: number;
}

/** Entrada de `GTM`: `<id>;1` (muerto) o `<id>;0;<pv>;<pa>;<pm>;<celda>;;<pvMax>`. */
export type FightTurnStatsEntry =
  | { id: number; dead: true }
  | {
      id: number;
      dead: false;
      hp: number;
      ap: number;
      mp: number;
      /** `null` si la celda es `-1` (invisible para este cliente). */
      cell: number | null;
      hpMax: number;
    };

/** `GTM|<entrada>|...`, lista completa (`SocketManager.java:906-930`; `Game.as:427-511`). */
export interface FightTurnStatsPacket {
  kind: "fight.turnStats";
  entries: readonly FightTurnStatsEntry[];
}

/** `GAS<id>` (`SocketManager.java:988-1000`). */
export interface FightActionsStartPacket {
  kind: "fight.actionsStart";
  id: number;
}

/** `GAF<n>|<id>` (`SocketManager.java:1102-1109`; `Fight.java:7115-7131`). No se acusa (decisión 4). */
export interface FightActionsEndPacket {
  kind: "fight.actionsEnd";
  n: number;
  id: number;
}

/**
 * `GIE<efecto>;<objetivo>;<v1>;<v2>;<v3>;<v4>;<turnos>;<hechizo>[;<lanzador>]`; `values` son
 * v1 a v4 como texto (pueden ir vacíos) (`SocketManager.java:1192-1235`).
 */
export interface FightEffectPacket {
  kind: "fight.effect";
  effectId: number;
  targetId: number;
  values: readonly [string, string, string, string];
  turns: number;
  spellId: number;
  casterId: number | null;
}

/**
 * `Gd<tipo>;<conObjetivo 1|0>;<idObjetivo o vacío>;<xp%>;0;<drop%>;0;` (`fight/Challenge.java:104-114`).
 * `targetId` es `null` si el campo va vacío.
 */
export interface FightChallengePacket {
  kind: "fight.challenge";
  type: number;
  targetId: number | null;
  xpBonus: number;
  dropBonus: number;
}

/**
 * `GdOK<tipo>` / `GdKO<tipo>[;<culpable>;<turno>]` (`Challenge.java:70-101`). `culprit` va
 * decodificado de `%XX` (el servidor lo codifica con `URLEncoder`); `null` si falta.
 */
export interface FightChallengeResultPacket {
  kind: "fight.challengeResult";
  type: number;
  success: boolean;
  culprit: string | null;
  failedTurn: number | null;
}

/**
 * `GDZ<+|-><celda>;<tamaño>;<color>[|<+|-><celda>;<tamaño>;<color>...]`: trampa o glifo visible.
 * Los glifos de zona mandan una entrada por celda separadas por `|` (`fight/traps/Glyph.java:90-135`;
 * `Trap.java:80-100`; `SocketManager.java:1354-1366`).
 */
export interface FightZonePacket {
  kind: "fight.zone";
  entries: readonly {
    add: boolean;
    cell: number;
    size: number;
    color: number;
  }[];
}

/** Botín de una línea de `GE`: `<plantilla>~<cantidad>[~<rareza>]` (`Fight.java:6380-6415`). */
export interface FightDrop {
  templateId: number;
  quantity: number;
  rarity: number | null;
}

/** Línea de `GE` con `tipo 0` (desafío, PvM, PvT). Campos vacíos = 0. */
export interface FightResultXpLine {
  kind: "xp";
  /** 2 ganador, 0 perdedor, 5 recaudador. */
  result: 0 | 2 | 5;
  id: number;
  /** Nombre del personaje, o id de plantilla del monstruo en texto. */
  name: string;
  level: number;
  /** Campo 4 (Demonis manda 0; el Flash lo lee como gfx). */
  bonus: number;
  dead: boolean;
  xpMin: number;
  xp: number;
  xpMax: number;
  xpWon: number;
  xpGuild: number;
  xpMount: number;
  drops: readonly FightDrop[];
  kamas: number;
}

/** Línea de `GE` con `tipo 1` (agresión, conquista), índices del Flash (`GameIn.as:1040-1060`). */
export interface FightResultHonorLine {
  kind: "honor";
  result: 0 | 2 | 5;
  id: number;
  name: string;
  level: number;
  bonus: number;
  dead: boolean;
  honorMin: number;
  honor: number;
  honorMax: number;
  honorWon: number;
  grade: number;
  dishonor: number;
  dishonorWon: number;
  /** Campo 13; Demonis lo deja vacío: `null`. */
  alignment: number | null;
  drops: readonly FightDrop[];
  kamas: number;
  xpMin: number;
  xp: number;
  xpMax: number;
  xpWon: number;
}

/** Línea de cofre `6;<drops>;<kamas>`. */
export interface FightResultChestLine {
  kind: "chest";
  drops: readonly FightDrop[];
  kamas: number;
}

export type FightResultLine =
  | FightResultXpLine
  | FightResultHonorLine
  | FightResultChestLine;

/** Contenido de `GE` (ver «Fin de pelea» del sprint 17). */
export interface FightResult {
  durationMs: number;
  /** `;<estrellas>` del primer campo; `null` si no viene. */
  stars: number | null;
  initiatorId: number;
  type: 0 | 1;
  lines: readonly FightResultLine[];
}

/**
 * `GE<duraciónMs>[;<estrellas>]|<idIniciador>|<tipo>|<línea>|...`; el `|` final no da línea
 * (`Fight.java:5275-5289,6559-6572,6639-6647,6702-6704`).
 */
export interface FightEndPacket extends FightResult {
  kind: "fight.end";
}

/** `GV`: salir de la vista de pelea sin `GE` (`SocketManager.java:970-974`). */
export interface FightLeavePacket {
  kind: "fight.leave";
}

/** `FC` de Demonis; solo se registra (`Fight.java:1378-1390`; `game/GameClient.java:7511`). */
export interface FightClosedNoticePacket {
  kind: "fight.closedNotice";
}

/**
 * `GDC<celda>[;<datos10>;][|<celda>[;<datos10>;]...]`: redibujo de celdas (trampas y glifos).
 * `data` es `null` sin datos (vuelve el aspecto original) (`SocketManager.java:1393-1400`;
 * `Glyph.java:90-135`).
 */
export interface MapCellOverridePacket {
  kind: "map.cellOverride";
  entries: readonly { cell: number; data: string | null }[];
}

/** Opción de pelea de `Go`: `A` bloquear, `S` espectadores, `P` solo grupo, `H` pedir ayuda. */
export type FightOptionKind = "lock" | "spectators" | "partyOnly" | "help";

/**
 * `Go<+|-><A|S|P|H><id>`: cambio de una opción de la pelea, a todo el mapa; `id` es quien la lanzó
 * (jefe del equipo). En `S`, `+` = espectadores admitidos (`fight/Fight.java:2895-2950`,
 * `common/SocketManager.java:713-719`).
 */
export interface FightOptionPacket {
  kind: "fight.option";
  option: FightOptionKind;
  on: boolean;
  leaderId: number;
}

/** Bando de una pelea de `fL`: tipo (`0` jugadores, `1` monstruos, `3` recaudador), alineación y tamaño. */
export interface FightListTeam {
  type: number;
  alignment: number | null;
  count: number;
}

/** Pelea de la lista del mapa (`Fight.java:7038-7097` `parseFightInfos`). */
export interface FightListEntry {
  id: number;
  /** Inicio en ms (con el desfase de zona del servidor); `null` si aún no empezó (`-1`). */
  startedAt: number | null;
  teams: readonly [FightListTeam, FightListTeam];
}

/** `fL<pelea>|<pelea>...`: peleas del mapa, respuesta a `fL` (`common/SocketManager.java:1281-1291`). */
export interface FightListPacket {
  kind: "fight.list";
  fights: readonly FightListEntry[];
}

/** `fD<id>|<nombre>~<nivel>;...|<nombre>~<nivel>;...`: luchadores de una pelea (`SocketManager.java:1756-1766`). */
export interface FightDetailsPacket {
  kind: "fight.details";
  id: number;
  teams: readonly [
    readonly { name: string; level: number }[],
    readonly { name: string; level: number }[],
  ];
}

export type FightPacket =
  | FightOptionPacket
  | FightListPacket
  | FightDetailsPacket
  | FightJoinPacket
  | FightPlacesPacket
  | FightPositionsPacket
  | FightPositionErrorPacket
  | FightReadyPacket
  | FightStartPacket
  | FightTurnListPacket
  | FightTurnStartPacket
  | FightTurnEndPacket
  | FightTurnReadyPacket
  | FightTurnStatsPacket
  | FightActionsStartPacket
  | FightActionsEndPacket
  | FightEffectPacket
  | FightChallengePacket
  | FightChallengeResultPacket
  | FightZonePacket
  | FightEndPacket
  | FightLeavePacket
  | FightClosedNoticePacket
  | MapCellOverridePacket;

// ---------------------------------------------------------------------------------------------
// Parsers (sprint 17, T2). Fuentes relativas a `02-game/src/`; líneas verificadas contra 1.8.102.
// ---------------------------------------------------------------------------------------------

/** Entero decimal que admite campo vacío (= 0), como los campos opcionales de `GE` y `Gd`. */
function intOrZero(text: string | undefined, what: string): number {
  return text === undefined || text === "" ? 0 : int(text, what);
}

function optInt(text: string | undefined, what: string): number | null {
  return text === undefined || text === "" ? null : int(text, what);
}

/** Código de celda de 2 caracteres (`codeToCell`, `Compressor.as:196`); lanza si no es válido. */
function cellFromCode(code: string, what: string): number {
  const hi = HASH.indexOf(code.charAt(0));
  const lo = HASH.indexOf(code.charAt(1));
  if (code.length !== 2 || hi < 0 || lo < 0) {
    fail(`${what}: codigo de celda invalido ${JSON.stringify(code)}`);
  }
  return ((hi & 0x0f) << 6) | lo;
}

function cellsFromCodes(text: string, what: string): number[] {
  if (text.length % 2 !== 0) fail(`${what}: longitud impar (${text.length})`);
  const cells: number[] = [];
  for (let i = 0; i < text.length; i += 2) {
    cells.push(cellFromCode(text.slice(i, i + 2), what));
  }
  return cells;
}

// common/SocketManager.java:484-495 (a todo el combate), :743-747 (a un jugador)
function parseJoin(line: string): FightJoinPacket {
  const [state, cancel, duel, spec, ms, type] = splitExact(
    rest(line, "GJK"),
    "|",
    6,
    "GJK",
  );
  return {
    kind: "fight.join",
    state: int(state, "GJK.state"),
    canCancel: flag(cancel, "GJK.cancel"),
    duel: flag(duel, "GJK.duel"),
    spectator: flag(spec, "GJK.spectator"),
    placementMs: int(ms, "GJK.placementMs"),
    fightType: int(type, "GJK.fightType"),
  };
}

// common/SocketManager.java:497-508 (a todo el combate), :749-755 (a un jugador)
function parsePlaces(line: string): FightPlacesPacket {
  const [t0, t1, team] = splitExact(rest(line, "GP"), "|", 3, "GP");
  return {
    kind: "fight.places",
    teams: [cellsFromCodes(t0, "GP.team0"), cellsFromCodes(t1, "GP.team1")],
    myTeam: int(team, "GP.myTeam"),
  };
}

// common/SocketManager.java:629-638 (una posición), :824-869 (lista, termina en `|`)
function parsePositions(line: string): FightPositionsPacket {
  const body = rest(line, "GIC");
  const entries: { id: number; cell: number }[] = [];
  if (body === "") return { kind: "fight.positions", entries };
  if (!body.startsWith("|")) fail("GIC: se esperaba '|' tras el prefijo");
  for (const part of body.slice(1).split("|")) {
    if (part === "") continue;
    const [id, cell] = splitAtLeast(part, ";", 2, "GIC.entry");
    entries.push({ id: int(id, "GIC.id"), cell: int(cell, "GIC.cell") });
  }
  return { kind: "fight.positions", entries };
}

// common/SocketManager.java:629-638,824-869 (colocación rechazada; el Flash suena error)
function parsePositionError(line: string): FightPositionErrorPacket {
  if (rest(line, "GICe") !== "") fail("GICe: sobran datos");
  return { kind: "fight.positionError" };
}

// common/SocketManager.java:721-738
function parseReady(line: string): FightReadyPacket {
  const body = rest(line, "GR");
  return {
    kind: "fight.ready",
    ready: flag(body.charAt(0), "GR.ready"),
    id: int(body.slice(1), "GR.id"),
  };
}

// common/SocketManager.java:871-888
function parseStart(line: string): FightStartPacket {
  if (rest(line, "GS") !== "") fail("GS: sobran datos");
  return { kind: "fight.start" };
}

// fight/Fight.java:7029-7036 (`getGTL`, termina en NUL); common/SocketManager.java:890-905
function parseTurnList(line: string): FightTurnListPacket {
  const body = rest(line, "GTL").replaceAll("\0", "");
  const ids: number[] = [];
  for (const part of body.split("|")) {
    if (part !== "") ids.push(int(part, "GTL.id"));
  }
  return { kind: "fight.turnList", ids };
}

// common/SocketManager.java:949-958 (con turno total), :963-967 (sin él)
function parseTurnStart(line: string): FightTurnStartPacket {
  const parts = rest(line, "GTS").split("|");
  if (parts.length < 2 || parts.length > 4) {
    fail(`GTS: se esperaban 2 a 4 campos, llegaron ${parts.length}`);
  }
  return {
    kind: "fight.turnStart",
    id: int(parts[0], "GTS.id"),
    durationMs: int(parts[1], "GTS.durationMs"),
    total: optInt(parts[2], "GTS.total"),
    passive: parts[3] === "1",
  };
}

// common/SocketManager.java:1127-1139
function parseTurnEnd(line: string): FightTurnEndPacket {
  return { kind: "fight.turnEnd", id: int(rest(line, "GTF"), "GTF.id") };
}

// common/SocketManager.java:1142-1153
function parseTurnReady(line: string): FightTurnReadyPacket {
  return { kind: "fight.turnReady", id: int(rest(line, "GTR"), "GTR.id") };
}

// common/SocketManager.java:906-930 (a todo el combate), :932-960 (a un jugador)
function parseTurnStats(line: string): FightTurnStatsPacket {
  const body = rest(line, "GTM");
  const entries: FightTurnStatsEntry[] = [];
  if (body === "") return { kind: "fight.turnStats", entries };
  if (!body.startsWith("|")) fail("GTM: se esperaba '|' tras el prefijo");
  for (const part of body.slice(1).split("|")) {
    if (part === "") continue;
    const f = part.split(";");
    const id = int(f[0], "GTM.id");
    if (f[1] === "1") {
      entries.push({ id, dead: true });
      continue;
    }
    if (f[1] !== "0") fail("GTM: se esperaba 0 o 1 en el campo de muerte");
    if (f.length < 8)
      fail(`GTM: la entrada tiene ${f.length} campos, minimo 8`);
    const cell = int(f[5], "GTM.cell");
    entries.push({
      id,
      dead: false,
      hp: int(f[2], "GTM.hp"),
      ap: int(f[3], "GTM.ap"),
      mp: int(f[4], "GTM.mp"),
      cell: cell === -1 ? null : cell,
      hpMax: int(f[7], "GTM.hpMax"),
    });
  }
  return { kind: "fight.turnStats", entries };
}

// common/SocketManager.java:988-1000
function parseActionsStart(line: string): FightActionsStartPacket {
  return { kind: "fight.actionsStart", id: int(rest(line, "GAS"), "GAS.id") };
}

// common/SocketManager.java:1102-1109; fight/Fight.java:7115-7131
function parseActionsEnd(line: string): FightActionsEndPacket {
  const [n, id] = splitExact(rest(line, "GAF"), "|", 2, "GAF");
  return {
    kind: "fight.actionsEnd",
    n: int(n, "GAF.n"),
    id: int(id, "GAF.id"),
  };
}

// common/SocketManager.java:1192-1235 (tres variantes; la del lanzador lleva 9 campos)
function parseEffect(line: string): FightEffectPacket {
  const f = rest(line, "GIE").split(";");
  if (f.length < 8) {
    fail(`GIE: se esperaban al menos 8 campos, llegaron ${f.length}`);
  }
  return {
    kind: "fight.effect",
    effectId: int(f[0], "GIE.effectId"),
    targetId: int(f[1], "GIE.targetId"),
    values: [f[2] ?? "", f[3] ?? "", f[4] ?? "", f[5] ?? ""],
    turns: int(f[6], "GIE.turns"),
    spellId: int(f[7], "GIE.spellId"),
    casterId: optInt(f[8], "GIE.casterId"),
  };
}

// fight/Challenge.java:104-114 (`parseToPacket`); common/SocketManager.java:2624-2643
function parseChallenge(line: string): FightChallengePacket {
  const f = rest(line, "Gd").split(";");
  if (f.length < 6) {
    fail(`Gd: se esperaban al menos 6 campos, llegaron ${f.length}`);
  }
  return {
    kind: "fight.challenge",
    type: int(f[0], "Gd.type"),
    targetId: optInt(f[2], "Gd.targetId"),
    xpBonus: intOrZero(f[3], "Gd.xpBonus"),
    dropBonus: intOrZero(f[5], "Gd.dropBonus"),
  };
}

function decodeCulprit(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function challengeResult(
  line: string,
  prefix: "GdOK" | "GdKO",
): FightChallengeResultPacket {
  const f = rest(line, prefix).split(";");
  const culprit = f[1];
  return {
    kind: "fight.challengeResult",
    type: int(f[0], `${prefix}.type`),
    success: prefix === "GdOK",
    culprit: culprit === undefined ? null : decodeCulprit(culprit),
    failedTurn: optInt(f[2], `${prefix}.turn`),
  };
}

// fight/Challenge.java:70-77 (`getPacketEndFight`, `challengeWin`); SocketManager.java:2624-2643
function parseChallengeOk(line: string): FightChallengeResultPacket {
  return challengeResult(line, "GdOK");
}

// fight/Challenge.java:80-101 (`challengeLoose`, `failurePacket`); SocketManager.java:2624-2643
function parseChallengeKo(line: string): FightChallengeResultPacket {
  return challengeResult(line, "GdKO");
}

// common/SocketManager.java:1354-1366; fight/traps/Trap.java:86-101; fight/traps/Glyph.java:90-135
function parseZone(line: string): FightZonePacket {
  const body = rest(line, "GDZ");
  const entries: {
    add: boolean;
    cell: number;
    size: number;
    color: number;
  }[] = [];
  for (const part of body.split("|")) {
    if (part === "") continue;
    const sign = part.charAt(0);
    if (sign !== "+" && sign !== "-") {
      fail(`GDZ: signo invalido en ${JSON.stringify(part)}`);
    }
    const [cell, size, color] = splitExact(part.slice(1), ";", 3, "GDZ.entry");
    entries.push({
      add: sign === "+",
      cell: int(cell, "GDZ.cell"),
      size: int(size, "GDZ.size"),
      color: int(color, "GDZ.color"),
    });
  }
  if (entries.length === 0) fail("GDZ: sin entradas");
  return { kind: "fight.zone", entries };
}

// common/SocketManager.java:1393-1400; fight/traps/Trap.java:88-101; fight/traps/Glyph.java:93-133
function parseCellOverride(line: string): MapCellOverridePacket {
  const body = rest(line, "GDC");
  const entries: { cell: number; data: string | null }[] = [];
  for (const part of body.split("|")) {
    if (part === "") continue;
    const f = part.split(";");
    const data = f[1];
    entries.push({
      cell: int(f[0], "GDC.cell"),
      data: data === undefined || data === "" ? null : data,
    });
  }
  if (entries.length === 0) fail("GDC: sin entradas");
  return { kind: "map.cellOverride", entries };
}

/**
 * `<plantilla>~<cantidad>[~<rareza>],...` (`Fight.java:6398,6438`). Las entradas sin `~` (el `0`
 * de relleno de las líneas de honor, `Fight.java:6649`) se ignoran.
 */
function parseDrops(text: string | undefined): FightDrop[] {
  const drops: FightDrop[] = [];
  if (text === undefined || text === "") return drops;
  for (const entry of text.split(",")) {
    if (!entry.includes("~")) continue;
    const [template, quantity, rarity] = entry.split("~");
    drops.push({
      templateId: int(template, "GE.drop.template"),
      quantity: int(quantity, "GE.drop.quantity"),
      rarity: optInt(rarity, "GE.drop.rarity"),
    });
  }
  return drops;
}

function resultCode(text: string | undefined): 0 | 2 | 5 | 6 {
  const n = int(text, "GE.result");
  if (n === 0 || n === 2 || n === 5 || n === 6) return n;
  return fail(`GE.result: valor inesperado ${n}`);
}

// fight/Fight.java:6587-6597 (ganador), :6604-6623 (honor), :6704-6706 (perdedor), :6834-6840 (recaudador)
function parseResultLine(raw: string, type: 0 | 1): FightResultLine | null {
  const f = raw.split(";");
  // La agresión deja una línea `;;0;0;0;0;0` suelta tras la del jugador (`Fight.java:6649`).
  if (f[0] === "") return null;
  const result = resultCode(f[0]);
  const n = (i: number, what: string): number => intOrZero(f[i], `GE.${what}`);
  if (result === 6) {
    return { kind: "chest", drops: parseDrops(f[1]), kamas: n(2, "kamas") };
  }
  const common = {
    result,
    id: n(1, "id"),
    name: f[2] ?? "",
    level: n(3, "level"),
    bonus: n(4, "bonus"),
    dead: f[5] === "1",
  };
  if (type === 0) {
    return {
      kind: "xp",
      ...common,
      xpMin: n(6, "xpMin"),
      xp: n(7, "xp"),
      xpMax: n(8, "xpMax"),
      xpWon: n(9, "xpWon"),
      xpGuild: n(10, "xpGuild"),
      xpMount: n(11, "xpMount"),
      drops: parseDrops(f[12]),
      kamas: n(13, "kamas"),
    };
  }
  return {
    kind: "honor",
    ...common,
    honorMin: n(6, "honorMin"),
    honor: n(7, "honor"),
    honorMax: n(8, "honorMax"),
    honorWon: n(9, "honorWon"),
    grade: n(10, "grade"),
    dishonor: n(11, "dishonor"),
    dishonorWon: n(12, "dishonorWon"),
    alignment: optInt(f[13], "GE.alignment"),
    drops: parseDrops(f[14]),
    kamas: n(15, "kamas"),
    xpMin: n(16, "xpMin"),
    xp: n(17, "xp"),
    xpMax: n(18, "xpMax"),
    xpWon: n(19, "xpWon"),
  };
}

// fight/Fight.java:5282-5297 (cabecera de `getGE`), :5306-5340, :6562-6706, :6834-6840
function parseEnd(line: string): FightEndPacket {
  const parts = rest(line, "GE").split("|");
  if (parts.length < 3) {
    fail(`GE: se esperaban al menos 3 campos, llegaron ${parts.length}`);
  }
  const [duration, stars] = (parts[0] ?? "").split(";");
  const type = int(parts[2], "GE.type");
  if (type !== 0 && type !== 1) fail(`GE.type: valor inesperado ${type}`);
  const lines: FightResultLine[] = [];
  for (const raw of parts.slice(3)) {
    if (raw === "") continue;
    const parsed = parseResultLine(raw, type);
    if (parsed !== null) lines.push(parsed);
  }
  return {
    kind: "fight.end",
    durationMs: int(duration, "GE.durationMs"),
    stars: optInt(stars, "GE.stars"),
    initiatorId: int(parts[1], "GE.initiatorId"),
    type,
    lines,
  };
}

// common/SocketManager.java:970-974
function parseLeave(line: string): FightLeavePacket {
  if (rest(line, "GV") !== "") fail("GV: sobran datos");
  return { kind: "fight.leave" };
}

// fight/Fight.java:1384,1390 (al arrancar); game/GameClient.java:7511 (al expulsado)
function parseClosedNotice(line: string): FightClosedNoticePacket {
  if (rest(line, "FC") !== "") fail("FC: sobran datos");
  return { kind: "fight.closedNotice" };
}

/** Entradas de la familia. Los prefijos más largos (`GICe`, `GdOK`, `GdKO`) ganan a `GIC` y `Gd`. */
const OPTION_LETTERS: Readonly<Record<string, FightOptionKind>> = {
  A: "lock",
  S: "spectators",
  P: "partyOnly",
  H: "help",
};

// common/SocketManager.java:713-719; fight/Fight.java:2895-2950
function parseFightOption(line: string): FightOptionPacket {
  const body = rest(line, "Go");
  const sign = body[0];
  const option = OPTION_LETTERS[body[1] ?? ""];
  if ((sign !== "+" && sign !== "-") || option === undefined) {
    fail("Go: se esperaba <+|-><A|S|P|H><id>");
  }
  return {
    kind: "fight.option",
    option,
    on: sign === "+",
    leaderId: int(body.slice(2), "Go.leaderId"),
  };
}

// fight/Fight.java:7038-7097: `<tipo>,[<alineación>,]<tamaño>`
function parseListTeam(text: string): FightListTeam {
  const parts = text.split(",");
  if (parts.length < 2 || parts.length > 3) fail("fL: bando mal formado");
  return {
    type: int(parts[0], "fL.team.type"),
    alignment: parts.length === 3 ? int(parts[1], "fL.team.alignment") : null,
    count: int(parts[parts.length - 1], "fL.team.count"),
  };
}

// common/SocketManager.java:1281-1291
function parseFightList(line: string): FightListPacket {
  const body = rest(line, "fL");
  if (body === "") return { kind: "fight.list", fights: [] };
  const fights = body.split("|").map((entry): FightListEntry => {
    const f = entry.split(";");
    if (f.length < 4) fail("fL: pelea mal formada");
    const start = int(f[1], "fL.start");
    return {
      id: int(f[0], "fL.id"),
      startedAt: start === -1 ? null : start,
      teams: [parseListTeam(f[2] ?? ""), parseListTeam(f[3] ?? "")],
    };
  });
  return { kind: "fight.list", fights };
}

// common/SocketManager.java:1756-1766
function parseFightDetails(line: string): FightDetailsPacket {
  const [id, a = "", b = ""] = rest(line, "fD").split("|");
  const team = (text: string) =>
    text
      .split(";")
      .filter((x) => x !== "")
      .map((x) => {
        const cut = x.lastIndexOf("~");
        if (cut <= 0) fail("fD: luchador mal formado");
        return {
          name: x.slice(0, cut),
          level: int(x.slice(cut + 1), "fD.level"),
        };
      });
  return {
    kind: "fight.details",
    id: int(id, "fD.id"),
    teams: [team(a), team(b)],
  };
}

export const FIGHT_ENTRIES: readonly FamilyEntry<FightPacket>[] = [
  {
    prefix: "fL",
    kind: "fight.list",
    source: "common/SocketManager.java:1281-1291; fight/Fight.java:7038-7097",
    parse: parseFightList,
  },
  {
    prefix: "fD",
    kind: "fight.details",
    source: "common/SocketManager.java:1756-1766",
    parse: parseFightDetails,
  },
  {
    prefix: "Go",
    kind: "fight.option",
    source: "common/SocketManager.java:713-719; fight/Fight.java:2895-2950",
    parse: parseFightOption,
  },
  {
    prefix: "GJK",
    kind: "fight.join",
    source: "common/SocketManager.java:484-495,743-747",
    parse: parseJoin,
  },
  {
    prefix: "GP",
    kind: "fight.places",
    source: "common/SocketManager.java:497-508,749-755",
    parse: parsePlaces,
  },
  {
    prefix: "GIC",
    kind: "fight.positions",
    source: "common/SocketManager.java:629-638,824-869",
    parse: parsePositions,
  },
  {
    prefix: "GICe",
    kind: "fight.positionError",
    source: "common/SocketManager.java:629-638,824-869",
    parse: parsePositionError,
  },
  {
    prefix: "GR",
    kind: "fight.ready",
    source: "common/SocketManager.java:721-738",
    parse: parseReady,
  },
  {
    prefix: "GS",
    kind: "fight.start",
    source: "common/SocketManager.java:871-888",
    parse: parseStart,
  },
  {
    prefix: "GTL",
    kind: "fight.turnList",
    source: "fight/Fight.java:7029-7036; common/SocketManager.java:890-905",
    parse: parseTurnList,
  },
  {
    prefix: "GTS",
    kind: "fight.turnStart",
    source: "common/SocketManager.java:949-958,963-967",
    parse: parseTurnStart,
  },
  {
    prefix: "GTF",
    kind: "fight.turnEnd",
    source: "common/SocketManager.java:1127-1139",
    parse: parseTurnEnd,
  },
  {
    prefix: "GTR",
    kind: "fight.turnReady",
    source: "common/SocketManager.java:1142-1153",
    parse: parseTurnReady,
  },
  {
    prefix: "GTM",
    kind: "fight.turnStats",
    source: "common/SocketManager.java:906-930,932-960",
    parse: parseTurnStats,
  },
  {
    prefix: "GAS",
    kind: "fight.actionsStart",
    source: "common/SocketManager.java:988-1000",
    parse: parseActionsStart,
  },
  {
    prefix: "GAF",
    kind: "fight.actionsEnd",
    source: "common/SocketManager.java:1102-1109; fight/Fight.java:7115-7131",
    parse: parseActionsEnd,
  },
  {
    prefix: "GIE",
    kind: "fight.effect",
    source: "common/SocketManager.java:1192-1235",
    parse: parseEffect,
  },
  {
    prefix: "Gd",
    kind: "fight.challenge",
    source: "fight/Challenge.java:104-114; common/SocketManager.java:2624-2643",
    parse: parseChallenge,
  },
  {
    prefix: "GdOK",
    kind: "fight.challengeResult",
    source: "fight/Challenge.java:70-77; common/SocketManager.java:2624-2643",
    parse: parseChallengeOk,
  },
  {
    prefix: "GdKO",
    kind: "fight.challengeResult",
    source: "fight/Challenge.java:80-101; common/SocketManager.java:2624-2643",
    parse: parseChallengeKo,
  },
  {
    prefix: "GDZ",
    kind: "fight.zone",
    source:
      "common/SocketManager.java:1354-1366; fight/traps/Trap.java:86-101; fight/traps/Glyph.java:90-135",
    parse: parseZone,
  },
  {
    prefix: "GDC",
    kind: "map.cellOverride",
    source:
      "common/SocketManager.java:1393-1400; fight/traps/Trap.java:88-101; fight/traps/Glyph.java:93-133",
    parse: parseCellOverride,
  },
  {
    prefix: "GE",
    kind: "fight.end",
    source: "fight/Fight.java:5282-5297,5331-5365,6587-6731,6859-6865",
    parse: parseEnd,
  },
  {
    prefix: "GV",
    kind: "fight.leave",
    source: "common/SocketManager.java:970-974",
    parse: parseLeave,
  },
  {
    prefix: "FC",
    kind: "fight.closedNotice",
    source: "fight/Fight.java:1384,1390; game/GameClient.java:7511",
    parse: parseClosedNotice,
  },
];
