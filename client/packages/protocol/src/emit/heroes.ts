/**
 * Emisores del equipo Héroes (`YHT`, `YHQ`; sprint 20, T3). Fuentes relativas a `02-game/src/`.
 * El servidor ignora estas líneas si la conexión no mandó antes `YHQE1`
 * (`game/GameClient.java:411-413`).
 */
const UUID_RE = /^[0-9a-f-]{36}$/;
/** Línea máxima que acepta el servidor (`feature/heroes/HeroTeamProtocol.java:20`). */
const LINE_MAX = 2048;

export interface HeroesOut {
  /** `YHT|<uuid>|read` (`HeroTeamProtocol.java:33-36`). */
  teamRead(uuid: string): string;
  /** `YHT|<uuid>|quests|<token>|<página>` (`HeroTeamProtocol.java:24`). */
  teamQuests(uuid: string, token: string, page: number): string;
  /** `YHT|<uuid>|sets` (`HeroTeamProtocol.java:25`). */
  teamSets(uuid: string): string;
  /** `YHT|<uuid>|consumables` (`HeroTeamProtocol.java:26`). */
  teamConsumables(uuid: string): string;
  /**
   * `YHT|<uuid>|<acción>|<seq>|<args>`; cada argumento con `encodeURIComponent`, que el servidor
   * decodifica con `URLDecoder` (`HeroTeamProtocol.java:27`). Lanza `RangeError` si la línea
   * pasa de 2048 caracteres (el servidor la ignoraría sin responder).
   */
  teamAction(
    uuid: string,
    action: string,
    seq: number,
    args: readonly string[],
  ): string;
  /** `YHQ|<idPersonajeOrigen>|<ticket>` (`feature/heroes/HeroQuestSync.java:61-62`). */
  questReplay(characterId: string, ticket: string): string;
}

function checkUuid(uuid: string): void {
  if (!UUID_RE.test(uuid)) {
    throw new RangeError(`YHT.uuid: ${JSON.stringify(uuid)} no es un uuid`);
  }
}

function checkLine(line: string): string {
  if (line.length > LINE_MAX) {
    throw new RangeError(
      `YHT: linea de ${line.length} caracteres (maximo ${LINE_MAX})`,
    );
  }
  return line;
}

function teamRead(uuid: string): string {
  checkUuid(uuid);
  return `YHT|${uuid}|read`;
}

function teamQuests(uuid: string, token: string, page: number): string {
  checkUuid(uuid);
  // El servidor no decodifica el token (`HeroTeamJournal.java:37`): es un uuid o vacío.
  if (token !== "" && !UUID_RE.test(token)) {
    throw new RangeError(`YHT.quests.token: ${JSON.stringify(token)} invalido`);
  }
  if (!Number.isSafeInteger(page) || page < 0) {
    throw new RangeError(`YHT.quests.page: ${page} invalida`);
  }
  return `YHT|${uuid}|quests|${token}|${page}`;
}

function teamSets(uuid: string): string {
  checkUuid(uuid);
  return `YHT|${uuid}|sets`;
}

function teamConsumables(uuid: string): string {
  checkUuid(uuid);
  return `YHT|${uuid}|consumables`;
}

function teamAction(
  uuid: string,
  action: string,
  seq: number,
  args: readonly string[],
): string {
  checkUuid(uuid);
  if (!/^[a-z-]+$/.test(action)) {
    throw new RangeError(`YHT.action: ${JSON.stringify(action)} invalida`);
  }
  if (!Number.isSafeInteger(seq) || seq < 1) {
    throw new RangeError(`YHT.seq: ${seq} invalida`);
  }
  const tail = args.map((arg) => `|${encodeURIComponent(arg)}`).join("");
  return checkLine(`YHT|${uuid}|${action}|${seq}${tail}`);
}

function questReplay(characterId: string, ticket: string): string {
  if (!/^[0-9]{1,10}$/.test(characterId)) {
    throw new RangeError(
      `YHQ.characterId: ${JSON.stringify(characterId)} invalido`,
    );
  }
  if (!UUID_RE.test(ticket)) {
    throw new RangeError(`YHQ.ticket: ${JSON.stringify(ticket)} invalido`);
  }
  return `YHQ|${characterId}|${ticket}`;
}

export const heroes: HeroesOut = Object.freeze({
  teamRead,
  teamQuests,
  teamSets,
  teamConsumables,
  teamAction,
  questReplay,
});
