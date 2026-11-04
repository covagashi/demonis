/**
 * Selectores de las pantallas previas al juego (sprint 15 T5, ampliación de C4): servidores,
 * personajes y error de login ya preparados para pintar. Puros, sin DOM ni textos finales: el
 * error devuelve una clave i18n y sus parámetros; los textos son de `@dc/ui`.
 */

import type { LangData } from "../lang/types";
import type { SessionState } from "../state/types";

export type ServerStatus = "offline" | "online" | "starting";

export interface ServerListItem {
  id: number;
  name: string;
  state: ServerStatus;
  canEnter: boolean;
  /** Personajes de la cuenta en ese servidor (`AxK`). */
  characters: number;
}

export interface CharacterListItem {
  id: number;
  name: string;
  level: number;
  gfx: number;
  /** `null` = sin color (`-1` en el protocolo). */
  colors: readonly [number | null, number | null, number | null];
  /** Plantillas en orden arma, sombrero, capa, mascota, escudo; `0` = vacío. */
  accessories: readonly number[];
  merchant: boolean;
  serverId: number;
  dead: boolean;
}

export interface LoginErrorView {
  code: string;
  i18nKey: string;
  params: Readonly<Record<string, string | number>>;
}

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

/** `servers` → `SR[id].n` (ejemplo real: `SR["2"].n = "Demonis"`). */
function serverName(lang: LangData, id: number): string {
  const name = rec(rec(rec(lang.servers)?.SR)?.[String(id)])?.n;
  return typeof name === "string" && name !== "" ? name : `Servidor ${id}`;
}

// 0 apagado, 1 en línea, 2 arrancando (`login/object/Server.java:40-45`; el 2 es INFERIDO de 1.29).
function serverStatus(state: number): ServerStatus {
  if (state === 1) return "online";
  if (state === 2) return "starting";
  return "offline";
}

/** Ordenada por «tiene personajes» (primero) y luego por nombre. */
export function selectServerList(
  state: SessionState,
  lang: LangData,
): ServerListItem[] {
  const account = state.account;
  if (account === null) return [];
  const counts = new Map(
    account.serverCharacters.map((s) => [s.id, s.characters]),
  );
  return account.servers
    .map((s) => ({
      id: s.id,
      name: serverName(lang, s.id),
      state: serverStatus(s.state),
      canEnter: s.canLog,
      characters: counts.get(s.id) ?? 0,
    }))
    .sort((a, b) => {
      const mine = Number(b.characters > 0) - Number(a.characters > 0);
      return mine !== 0 ? mine : a.name.localeCompare(b.name);
    });
}

const noColor = (n: number): number | null => (n < 0 ? null : n);

/** Lista de `ALK` con los colores como número (o `null`) y los accesorios en número. */
export function selectCharacterList(state: SessionState): CharacterListItem[] {
  return (state.account?.characters ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    level: c.level,
    gfx: c.gfx,
    colors: [noColor(c.colors[0]), noColor(c.colors[1]), noColor(c.colors[2])],
    accessories: c.accessories.map((hex) => {
      const n = Number.parseInt(hex, 16);
      return Number.isNaN(n) ? 0 : n;
    }),
    merchant: c.merchant,
    serverId: c.serverId,
    dead: c.dead,
  }));
}

// AccountQueue.java:46,72,93,97,104,115,122; Version.java:16; ChooseNickName.java:19,31,37
const LOGIN_ERROR_KEYS: Readonly<Record<string, string>> = {
  f: "login.error.badCredentials",
  v: "login.error.badVersion",
  b: "login.error.banned",
  k: "login.error.bannedTemp",
  d: "login.error.justDisconnected",
  r: "login.error.nicknameRequired",
  s: "login.error.nicknameTaken",
  // ATEi del game (server/game/src/game/filter/AccountsPerIp.kt)
  ipLimit: "login.error.ipLimit",
};

/** El último error de login, o `null`. Un código desconocido da «Error de conexión (<código>)». */
export function selectLoginError(state: SessionState): LoginErrorView | null {
  const error = state.account?.lastError;
  if (error === undefined || error === null) return null;
  const i18nKey = LOGIN_ERROR_KEYS[error.code];
  if (i18nKey === undefined) {
    return {
      code: error.code,
      i18nKey: "login.error.connection",
      params: { code: error.code },
    };
  }
  if (error.code === "v") {
    return { code: "v", i18nKey, params: { version: error.version ?? "" } };
  }
  if (error.code === "k" && error.ban !== undefined) {
    return {
      code: "k",
      i18nKey,
      params: {
        days: error.ban.days,
        hours: error.ban.hours,
        minutes: error.ban.minutes,
      },
    };
  }
  return { code: error.code, i18nKey, params: {} };
}
