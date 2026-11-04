/**
 * Lanzador escalonado (sprint 19, T5): `opener` del gestor (login con el secreto del perfil,
 * autoselección de servidor y personaje, `heroesEnable` tras `ASK`) y `connectTeam`. Nunca abre
 * conexiones fuera de la cola de `Transport.open` (C1): la sesión abre su propio enlace y la
 * cola antiflood espacia 750 ms los intentos. Nunca reintenta (I4). Firma congelada por T1
 * (`docs/heroes.md`).
 */

import type { Session } from "../session/createSession";
import type { SessionState } from "../state/types";
import type { SessionId } from "../transport";
import {
  CHARACTER_ID_RE,
  type HeroLauncher,
  type HeroLauncherDeps,
  type HeroSecret,
  type OpenerArgs,
} from "./types";

/** Una conexión abierta por el lanzador. */
interface Connection {
  readonly id: SessionId;
  readonly epoch: number;
  readonly session: Session;
  off: () => void;
  /** Rechaza el `opener` aún pendiente (cierre o `dispose` mientras esperaba). */
  cancel: () => void;
  /** `heroesEnable` ya pedido en esta conexión. */
  enableSent: boolean;
}

function parseSecret(raw: string): HeroSecret | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { v, account, password } = value as Record<string, unknown>;
    if (
      v !== 1 ||
      typeof account !== "string" ||
      typeof password !== "string"
    ) {
      return null;
    }
    return { v: 1, account, password };
  } catch {
    return null;
  }
}

/** Código de rechazo de una sesión que acabó mal, o `null` si no hay error. */
function failureCode(state: SessionState): string | null {
  const account = state.account;
  const error = account?.lastError ?? null;
  if (error !== null && !account?.needsNickname) {
    if (
      error.code === "encrypted" ||
      error.code === "ATE" ||
      error.code === "ipLimit"
    )
      return error.code;
    const ban = error.ban;
    return ban === undefined
      ? `AlE${error.code}`
      : `AlE${error.code}${ban.days}|${ban.hours}|${ban.minutes}`;
  }
  if (account?.serverError) return `AXE${account.serverError.code}`;
  if (account?.lastSelectError) return "ASE";
  if (state.phase === "closed") {
    const detail = state.link.detail;
    if (detail === "timeout") return "timeout";
    return detail === "error" ? "refused" : "closed";
  }
  return null;
}

export function createHeroLauncher(deps: HeroLauncherDeps): HeroLauncher {
  const { manager, sessions, secrets, roster } = deps;
  const connections = new Map<SessionId, Connection>();
  let disposed = false;

  const dropConnection = (conn: Connection): void => {
    conn.cancel();
    conn.off();
    if (connections.get(conn.id) === conn) connections.delete(conn.id);
  };

  const sendEnable = (conn: Connection, state: SessionState): void => {
    if (conn.enableSent || !manager.enabled || state.character === null) return;
    if (state.phase !== "entering" && state.phase !== "world") return;
    conn.enableSent = true;
    conn.session.do({ type: "heroesEnable" });
  };

  /** Cuenta ya conectada (o conectándose) en otra sesión del gestor. */
  const accountInUse = (id: SessionId, account: string): boolean => {
    const wanted = account.toLowerCase();
    return manager.snapshot().sessions.some((row) => {
      if (row.id === id || row.status === "disconnected") return false;
      const other = connections.get(row.id)?.session ?? sessions.get(row.id);
      return other?.getState().account?.name.toLowerCase() === wanted;
    });
  };

  const opener = async (args: OpenerArgs): Promise<void> => {
    const { id, epoch, profileKey } = args;
    if (disposed) throw new Error("closed");
    const raw = await secrets.get(profileKey);
    const secret = raw === undefined ? null : parseSecret(raw);
    if (disposed) throw new Error("closed");

    // Trampa `AlEd`: el login expulsa al personaje ya conectado, así que no se intenta.
    if (secret !== null && accountInUse(id, secret.account)) {
      throw new Error("AlEd");
    }

    const previous = connections.get(id);
    if (previous !== undefined) dropConnection(previous);
    if (sessions.get(id) !== undefined) sessions.release(id);
    const session = sessions.create(id, epoch);
    const conn: Connection = {
      id,
      epoch,
      session,
      off: () => {},
      cancel: () => {},
      enableSent: false,
    };
    connections.set(id, conn);

    const slot = roster().slots.find((s) => s.profileKey === profileKey);
    const wantedCharacter =
      args.expectedCharacter ??
      (slot?.characterId !== undefined && CHARACTER_ID_RE.test(slot.characterId)
        ? slot.characterId
        : null);

    if (secret !== null) {
      const result = session.do({
        type: "login",
        account: secret.account,
        password: secret.password,
        ...(deps.language === undefined ? {} : { language: deps.language() }),
        ...(slot?.serverId === undefined ? {} : { serverId: slot.serverId }),
        ...(wantedCharacter === null
          ? {}
          : { characterId: Number(wantedCharacter) }),
      });
      if (!result.ok) {
        dropConnection(conn);
        sessions.release(id);
        throw new Error("invalid");
      }
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      let serverTried = false;
      let characterTried = false;
      const succeed = (): void => {
        settled = true;
        resolve();
      };
      const fail = (code: string): void => {
        settled = true;
        dropConnection(conn);
        if (sessions.get(id) === session) sessions.release(id);
        reject(new Error(code));
      };
      conn.cancel = () => {
        if (settled) return;
        settled = true;
        reject(new Error("closed"));
      };

      const step = (state: SessionState): void => {
        if (disposed) return;
        sendEnable(conn, state);
        if (settled) {
          if (state.phase === "closed") dropConnection(conn);
          return;
        }
        const code = failureCode(state);
        if (code !== null) {
          fail(code);
          return;
        }
        const account = state.account;
        switch (state.phase) {
          case "world":
            succeed();
            return;
          case "idle":
            // Sin secreto: la sesión se queda en la pantalla de login esperando al usuario.
            if (secret === null) succeed();
            return;
          case "login":
            // Cuenta nueva sin apodo: la decide el usuario.
            if (account?.needsNickname) succeed();
            return;
          case "serverPick": {
            if (account === null || account.selectedServerId !== null) return;
            if (serverTried) return;
            serverTried = true;
            const online = new Set(
              account.servers.filter((s) => s.state === 1).map((s) => s.id),
            );
            const withCharacters = account.serverCharacters.filter(
              (s) => s.characters > 0 && online.has(s.id),
            );
            const only =
              withCharacters.length === 1 ? withCharacters[0] : undefined;
            if (only === undefined) {
              succeed();
              return;
            }
            const result = session.do({
              type: "selectServer",
              serverId: only.id,
            });
            if (!result.ok) succeed();
            return;
          }
          case "charPick": {
            if (account === null || characterTried) return;
            characterTried = true;
            const alive = (account.characters ?? []).filter((c) => !c.dead);
            const expected =
              wantedCharacter === null
                ? undefined
                : alive.find((c) => String(c.id) === wantedCharacter);
            const chosen =
              expected ?? (alive.length === 1 ? alive[0] : undefined);
            if (chosen === undefined) {
              succeed();
              return;
            }
            const result = session.do({
              type: "selectCharacter",
              characterId: chosen.id,
            });
            if (!result.ok) succeed();
            return;
          }
          default:
            return;
        }
      };

      conn.off = session.subscribe(step);
      step(session.getState());
    });
  };

  const closer = async (id: SessionId, epoch: number): Promise<void> => {
    const conn = connections.get(id);
    // Una conexión más nueva de la misma fila no se toca (`opener` caducado del gestor).
    if (conn !== undefined && conn.epoch > epoch) return;
    if (conn !== undefined) dropConnection(conn);
    if (sessions.get(id) !== undefined) sessions.release(id);
  };

  return {
    opener,
    closer,
    async connectTeam(profileKeys, expectedCharacters) {
      const rows = manager.snapshot().sessions;
      let first = true;
      const pending: Promise<void>[] = [];
      for (const key of profileKeys) {
        const row = rows.find((r) => r.profileKey === key);
        if (row === undefined || row.status !== "disconnected") continue;
        const expected = expectedCharacters?.get(key);
        pending.push(
          manager.connect(row.id, {
            ...(first ? {} : { background: true }),
            ...(expected === undefined ? {} : { expectedCharacter: expected }),
          }),
        );
        first = false;
      }
      await Promise.all(pending);
    },
    enableAll() {
      for (const conn of connections.values()) {
        sendEnable(conn, conn.session.getState());
      }
    },
    dispose() {
      disposed = true;
      for (const conn of [...connections.values()]) dropConnection(conn);
    },
  };
}
