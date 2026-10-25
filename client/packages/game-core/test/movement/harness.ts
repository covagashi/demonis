/**
 * Arnés de los tests de movimiento (sprint 14, T3): una sesión real sobre un transporte falso y
 * un reloj simulado, ya dentro del mapa 10000 con el personaje 38 en una celda dada.
 */

import { createFakeClock, type FakeClock } from "../../src/clock";
import { EMPTY_LANG } from "../../src/lang/types";
import { cellToCode } from "../../src/rules";
import { createSession, type Session } from "../../src/session/createSession";
import { KEY, LOGIN_OK, TICKET_AND_LIST } from "../helpers";
import { loadMapFixture, plainOf } from "../rules/mapFixtures";
import {
  createFakeTransport,
  type FakeTransport,
} from "../session/fakeTransport";

export const OWN_ID = 38;

/** Alta `GM` de un jugador (formato de `Player.java:2618-2688`; campos 0..21). */
export function playerGm(id: number, cell: number, dir = 1): string {
  const fields = [
    String(cell),
    String(dir),
    "0",
    String(id),
    `Pj${id}`,
    "8",
    "80^100",
    "0",
    "0,0,0,12346",
    "ff8800",
    "-1",
    "3a2b1c",
    "1f4,8a1,,,",
    "0",
    "",
    "",
    "",
    "",
    "0",
    "",
    "0",
    "",
  ];
  return `GM|+${fields.join(";")}`;
}

/** Alta `GM` de un PNJ (templateId 192 del lang). */
export function npcGm(id: number, cell: number): string {
  return `GM|+${cell};3;0;${id};192;-4;61^100;1;-1;-1;-1;5fa,2bf,309,0,0;-1;0`;
}

/** `GA<gaId>;1;<actor>;a<origen><bloques>`. */
export function gaMove(
  gaId: number,
  actor: number,
  origin: number,
  blocks: string,
): string {
  return `GA${gaId};1;${actor};a${cellToCode(origin)}${blocks}`;
}

export interface World {
  id: string;
  fake: FakeTransport;
  session: Session;
  clock: FakeClock;
  emit(line: string): void;
  sent(): string[];
}

/** Entra al mundo (mapa 10000 por defecto) con el personaje 38 en `ownCell` mirando a `1`. */
export function enterWorld(
  opts: {
    id?: string;
    clock?: FakeClock;
    ownCell?: number;
    mapId?: number;
    /** Personaje de la sesión (38 por defecto); los héroes del sprint 17 usan otro. */
    characterId?: number;
    /** Generador del `requestId` de `gladiaAction` (sprint 29 T6). */
    gladiaRequestId?: () => string;
  } = {},
): World {
  const id = opts.id ?? "h1";
  const charId = opts.characterId ?? OWN_ID;
  const clock = opts.clock ?? createFakeClock(1000);
  const fake = createFakeTransport();
  const session = createSession({
    id,
    transport: fake,
    lang: EMPTY_LANG,
    clock,
    ...(opts.gladiaRequestId === undefined
      ? {}
      : { gladiaRequestId: opts.gladiaRequestId }),
  });
  const emit = (line: string): void => fake.emitLine(id, line);
  session.do({
    type: "login",
    account: "dctest1",
    password: "s3cretPW",
    serverId: 2,
    characterId: charId,
  });
  emit(`HC${KEY}`);
  for (const line of [...LOGIN_OK.slice(1), ...TICKET_AND_LIST]) {
    emit(line.replace("38;Dcuno", `${charId};Dcuno`));
  }
  const mapId = opts.mapId ?? 10000;
  const fx = loadMapFixture(mapId);
  for (const line of [
    `ASK|${charId}|Dcuno|1|8|0|80|-1|-1|-1|`,
    "GCK|1|Dcuno",
    "AR6bk",
    `GDM|${mapId}|${fx.date}|${fx.keyHex}`,
    `GDM|${mapId}|${fx.date}||${fx.width}|${fx.height}|341|128|0|1|1|${plainOf(mapId)}|1`,
    "GDK",
    playerGm(charId, opts.ownCell ?? 28),
  ]) {
    emit(line);
  }
  const world: World = {
    id,
    fake,
    session,
    clock,
    emit,
    sent: () => fake.linesOf(id),
  };
  // Lo enviado durante la entrada no importa a los tests.
  fake.sent.length = 0;
  return world;
}
