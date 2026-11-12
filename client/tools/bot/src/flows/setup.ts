/**
 * `bot setup`: prepara los personajes de las cuentas de test `dctest1`..`dctest9` y comprueba
 * que `Dcuno` es MJ también en el game (que cachea el grupo al arrancar). Todo lo que toca
 * Docker o la base de datos entra por `SetupDeps`, así el flujo se prueba con un Demonis falso.
 */

import type { SessionState } from "@dc/game-core";

import type { BotHarness } from "../harness";
import { type BotSession, createBotSession } from "../session";
import { admin } from "./admin";
import { defaultPassword, enterWorld } from "./enterWorld";

export type RestartMode = "auto" | "never" | "always";

/** Personajes de las cuentas de test (clase 8, sexo 0, colores `-1,-1,-1`). */
export const TEST_CHARACTERS: ReadonlyArray<{ account: string; name: string }> =
  Object.freeze([
    { account: "dctest1", name: "Dcuno" },
    { account: "dctest2", name: "Dcdos" },
    { account: "dctest3", name: "Dctres" },
    { account: "dctest4", name: "Dccuatro" },
    { account: "dctest5", name: "Dccinco" },
    { account: "dctest6", name: "Dcseis" },
    { account: "dctest7", name: "Dcsiete" },
    { account: "dctest8", name: "Dcocho" },
    { account: "dctest9", name: "Dcnueve" },
  ]);

export interface SetupDeps {
  /** Un único arnés para las 9 cuentas (comparten la cola antiflood). */
  harness: BotHarness;
  /** Aplica `tools/bot/sql/test-accounts.sql`; lanza si falla. */
  applySql(): Promise<void>;
  /**
   * `docker restart demonis-game`, espera a `Server is ready ! Waiting for connection..`, y a
   * que el login vuelva a ver el servidor 2 en línea. Lanza si no lo consigue.
   */
  restartGame(): Promise<void>;
  out(line: string): void;
  err(line: string): void;
  /** Contraseña de una cuenta; por defecto `DC_TEST_PASSWORD` o `dctest`. */
  password?: (account: string) => string;
}

export interface SetupRow {
  account: string;
  name: string;
  id: number;
  /** `AlK` del login (1 = MJ). */
  alk: number;
  /** `true`/`false` solo para `dctest1` (comprobado en el game); `null` para el resto. */
  gmInGame: boolean | null;
}

const SERVER_ONLINE = 1;

/** Login hasta la lista de personajes; crea el personaje si la cuenta no tiene ninguno. */
async function prepareAccount(
  bs: BotSession,
  account: string,
  name: string,
  password: string,
): Promise<{ id: number; name: string; alk: number }> {
  const login = bs.do({ type: "login", account, password });
  if (!login.ok)
    throw new Error(`setup: login de ${account} rechazado (${login.reason})`);
  let created = false;
  for (;;) {
    const state = await bs.waitForState(
      (s) =>
        s.phase === "closed" ||
        s.phase === "charPick" ||
        s.phase === "entering" ||
        s.phase === "world" ||
        (s.phase === "serverPick" &&
          s.account?.selectedServerId === null &&
          (s.account?.servers.length ?? 0) > 0),
      { timeoutMs: 30_000 },
    );
    if (state.phase === "closed") {
      throw new Error(
        `setup: ${account} se cerró (lastError=${JSON.stringify(state.account?.lastError ?? null)})`,
      );
    }
    if (state.phase === "serverPick") {
      const online = (state.account?.servers ?? []).filter(
        (s) => s.state === SERVER_ONLINE,
      );
      const only = online[0];
      if (online.length !== 1 || only === undefined) {
        throw new Error("ambiguousServer");
      }
      bs.do({ type: "selectServer", serverId: only.id });
      continue;
    }
    if (state.phase !== "charPick") {
      // `entering`/`world`: personaje aún en pelea (el game contestó ASK directo).
      const done = await bs.waitForState((s) => s.character !== null, {
        timeoutMs: 30_000,
      });
      const character = done.character as NonNullable<
        SessionState["character"]
      >;
      return {
        id: character.id,
        name: character.name,
        alk: done.account?.isGm ? 1 : 0,
      };
    }
    const characters = state.account?.characters ?? [];
    const first = characters[0];
    if (first !== undefined) {
      return {
        id: first.id,
        name: first.name,
        alk: state.account?.isGm ? 1 : 0,
      };
    }
    if (created)
      throw new Error(
        `setup: ${account} sigue sin personajes tras crear ${name}`,
      );
    created = true;
    const result = bs.do({
      type: "createCharacter",
      name,
      classId: 8,
      sex: 0,
      colors: [-1, -1, -1],
    });
    if (!result.ok) {
      throw new Error(`setup: crear ${name} rechazado (${result.reason})`);
    }
    const after = await bs.waitForState(
      (s) =>
        s.phase === "closed" ||
        (s.account?.characters?.length ?? 0) > 0 ||
        s.account?.lastCreateError != null,
      { timeoutMs: 30_000 },
    );
    if (after.account?.lastCreateError != null) {
      throw new Error(
        `setup: no se pudo crear ${name} en ${account} (AAE${after.account.lastCreateError})`,
      );
    }
  }
}

async function disconnect(bs: BotSession): Promise<void> {
  bs.do({ type: "disconnect" });
  bs.dispose();
}

/** `Dcuno` entra, ejecuta `WHO` y devuelve si el game le contesta (grupo MJ activo). */
async function checkGm(
  h: BotHarness,
  password: string,
): Promise<{ gm: boolean; alk: number }> {
  const bs = createBotSession(h, "h1");
  try {
    await enterWorld(bs, { account: "dctest1", password, character: "Dcuno" });
    const alk = bs.state.account?.isGm ? 1 : 0;
    const texts = await admin(bs, "WHO");
    return { gm: texts.length > 0, alk };
  } finally {
    await disconnect(bs);
  }
}

export function formatSetupTable(rows: readonly SetupRow[]): string[] {
  const yesNo = (v: boolean | null): string =>
    v === null ? "-" : v ? "sí" : "no";
  const lines = [
    "cuenta | personaje | id | AlK | MJ en game",
    ...rows.map(
      (r) =>
        `${r.account} | ${r.name} | ${r.id} | ${r.alk} | ${yesNo(r.gmInGame)}`,
    ),
  ];
  return lines;
}

/** Devuelve el código de salida (0 = `OK setup`; 1 = MJ pendiente; lanza ante otros fallos). */
export async function runSetup(
  mode: RestartMode,
  deps: SetupDeps,
): Promise<number> {
  const password = deps.password ?? ((account) => defaultPassword(account));

  // 1. Cuentas y personajes desconectados.
  await deps.applySql();

  // 2. Un personaje por cuenta, en serie.
  const rows: SetupRow[] = [];
  for (const { account, name } of TEST_CHARACTERS) {
    const bs = createBotSession(deps.harness, "h1");
    try {
      const info = await prepareAccount(bs, account, name, password(account));
      rows.push({
        account,
        name: info.name,
        id: info.id,
        alk: info.alk,
        gmInGame: null,
      });
    } finally {
      await disconnect(bs);
    }
  }

  // 3. `Dcuno` recién creado todavía no tiene `groupe = 1`.
  await deps.applySql();

  // 4. MJ en el game. El game cachea el grupo al arrancar: puede hacer falta reiniciarlo.
  const first = rows[0] as SetupRow;
  const pw = password("dctest1");
  let check: { gm: boolean; alk: number };
  if (mode === "always") {
    await deps.restartGame();
    check = await checkGm(deps.harness, pw);
  } else {
    check = await checkGm(deps.harness, pw);
    if (!check.gm && mode === "auto") {
      await deps.restartGame();
      check = await checkGm(deps.harness, pw);
    }
  }
  first.alk = check.alk;
  first.gmInGame = check.gm;

  for (const line of formatSetupTable(rows)) deps.out(line);
  if (!check.gm) {
    deps.err(
      mode === "never"
        ? "MJ PENDIENTE: reinicia demonis-game"
        : "MJ PENDIENTE: demonis-game no contesta a los comandos admin tras reiniciar",
    );
    return 1;
  }
  deps.out("OK setup");
  return 0;
}
