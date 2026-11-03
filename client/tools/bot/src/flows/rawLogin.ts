/**
 * Login de referencia, paso a paso y sin `game-core`: recorre la secuencia de
 * docs/research/01-protocolo.md §2.1 y §3.1 hasta la lista de personajes, con `waitForPacket`.
 * Es el flujo contra el que el sprint 04 compara las líneas que envía la sesión.
 *
 * Login: `HC<clave>` -> `1.43.7e|es`, `<cuenta>\n#1<cifrado>`, `Af` -> `Af.., Ad.., Ac0, AH..,
 * AlK<0|1>, AQ..` (o `AlE<c>` y cierre) -> `Ax` -> `AxK..` -> `AX<id>` -> `AYK<ip>:<puerto>;<ticket>`
 * (o `AXE<c>`) -> cierre. Game: `HG` -> `AT<ticket>` -> `ATK0` (o `ATE`) -> `AV`, `Ages`, `AL`
 * -> `AV0` y `ALK..` (o `ASK|..` directo si un personaje sigue en pelea,
 * `02-game/src/game/GameClient.java:2103-2115`).
 */

import type { Endpoint, SessionId } from "@dc/game-core";
import {
  type CharacterListEntry,
  type LoginServerEntry,
  out,
  type PacketOf,
} from "@dc/protocol";

import type { BotHarness } from "../harness";
import { waitForPacket } from "../waitFor";

export interface RawLoginOptions {
  account: string;
  password: string;
  /** Por defecto, el único servidor de `AH` con `state = 1`. */
  serverId?: number;
  /** Destino del login; por defecto `127.0.0.1:1135`. */
  login?: { host: string; port: number };
  /** Plazo de cada espera en ms (10 000 por defecto). */
  timeoutMs?: number;
}

export interface RawLoginResult {
  isGm: boolean;
  servers: LoginServerEntry[];
  serverId: number;
  ticket: string;
  game: { host: string; port: number };
  characters: CharacterListEntry[];
  /** `true` si el game contestó `ASK` directo (personaje aún en pelea). */
  rejoin: boolean;
}

/** Fallo del servidor durante el login; `code` es el que imprime la CLI (`ERROR <code>`). */
export class RawLoginError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = "RawLoginError";
    this.code = code;
  }
}

export const DEFAULT_LOGIN: Readonly<{ host: string; port: number }> =
  Object.freeze({ host: "127.0.0.1", port: 1135 });

/** `state` de `AH` para un servidor en línea (`01-login/.../login/object/Server.java:40-45`). */
const SERVER_ONLINE = 1;

export async function rawLogin(
  h: BotHarness,
  sessionId: SessionId,
  opts: RawLoginOptions,
): Promise<RawLoginResult> {
  const { transport, log } = h;
  const wait =
    opts.timeoutMs === undefined ? {} : { timeoutMs: opts.timeoutMs };
  const loginTarget = opts.login ?? DEFAULT_LOGIN;
  const loginEndpoint: Endpoint = {
    host: loginTarget.host,
    port: loginTarget.port,
    role: "login",
  };

  // 1. Login: abrir y esperar `HC<clave>`.
  let mark = log.mark();
  await transport.open(sessionId, loginEndpoint);
  const hello = (await waitForPacket(log, sessionId, "login.hello", {
    ...wait,
    since: mark,
  })) as PacketOf<"login.hello">;

  // 2. Versión, credenciales (dos líneas en una) y `Af`.
  mark = log.mark();
  transport.send(sessionId, out.login.version());
  transport.send(
    sessionId,
    out.login.credentials(opts.account, opts.password, hello.key),
  );
  transport.send(sessionId, out.login.queuePosition());
  const verdict = await waitForPacket(
    log,
    sessionId,
    (p) => p.kind === "login.ok" || p.kind === "login.error",
    { ...wait, since: mark },
  );
  if (verdict.kind === "login.error") throw new RawLoginError(verdict.code);
  const isGm = (verdict as PacketOf<"login.ok">).isGm;

  // `AH` va antes de `AlK`, pero no se da por hecho: se busca desde `mark`.
  const serversPacket = (await waitForPacket(log, sessionId, "login.servers", {
    ...wait,
    since: mark,
  })) as PacketOf<"login.servers">;
  const servers = serversPacket.servers;

  // 3. Servidor: el pedido, o el único en línea.
  let serverId = opts.serverId;
  if (serverId === undefined) {
    const online = servers.filter((s) => s.state === SERVER_ONLINE);
    const only = online[0];
    if (online.length !== 1 || only === undefined) {
      throw new RawLoginError("ambiguousServer");
    }
    serverId = only.id;
  }

  mark = log.mark();
  transport.send(sessionId, out.login.serverList());
  await waitForPacket(log, sessionId, "login.serverCharacters", {
    ...wait,
    since: mark,
  });
  mark = log.mark();
  transport.send(sessionId, out.login.selectServer(serverId));
  const selected = await waitForPacket(
    log,
    sessionId,
    (p) => p.kind === "login.gameServer" || p.kind === "login.serverError",
    { ...wait, since: mark },
  );
  if (selected.kind === "login.serverError") {
    throw new RawLoginError(`AXE${selected.code}`);
  }
  const { host, port, ticket } = selected as PacketOf<"login.gameServer">;

  // El servidor cierra el login tras `AYK`; cerrar nosotros deja la sesión libre (S1) y es
  // idempotente si ya cerró.
  transport.close(sessionId);

  // 4. Game: `HG`, `AT<ticket>` y `ATK0`.
  const accountId = Number(ticket);
  if (!Number.isSafeInteger(accountId) || accountId < 0) {
    throw new RawLoginError("badTicket");
  }
  mark = log.mark();
  await transport.open(sessionId, { host, port, role: "game" });
  await waitForPacket(log, sessionId, "game.hello", { ...wait, since: mark });
  mark = log.mark();
  transport.send(sessionId, out.game.ticket(accountId));
  const accepted = await waitForPacket(
    log,
    sessionId,
    (p) =>
      p.kind === "account.ticketAccepted" ||
      p.kind === "account.ticketRejected",
    { ...wait, since: mark },
  );
  if (accepted.kind === "account.ticketRejected")
    throw new RawLoginError("ATE");

  // 5. `AV`, `Ages`, `AL` y la lista (o `ASK` directo si hay pelea en curso).
  mark = log.mark();
  transport.send(sessionId, out.game.regionalVersion());
  transport.send(sessionId, out.game.language("es"));
  transport.send(sessionId, out.game.characterList());
  const list = await waitForPacket(
    log,
    sessionId,
    (p) => p.kind === "char.list" || p.kind === "char.selected",
    { ...wait, since: mark },
  );

  return {
    isGm,
    servers,
    serverId,
    ticket,
    game: { host, port },
    characters: list.kind === "char.list" ? list.characters : [],
    rejoin: list.kind === "char.selected",
  };
}
