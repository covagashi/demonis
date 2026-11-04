import type { FamilyEntry } from "../entry";
import { fail, int, nonEmpty, rest } from "../fields";

/**
 * Familia `account`: datos de cuenta que llegan del login (`Ad`, `Ac`, `AQ`) y del game
 * (`ATK`, `ATE`, `AV`). Formatos exactos: sprints/sprint-02-protocolo-base.md, tablas de T4 y T5.
 */

/** `Ad<apodo>`, texto libre (`01-login/.../login/packet/AccountQueue.java:131`). */
export interface AccountNicknamePacket {
  kind: "account.nickname";
  nickname: string;
}

/** `Ac<n>` (`01-login/.../login/packet/AccountQueue.java:132`). */
export interface AccountCommunityPacket {
  kind: "account.community";
  id: number;
}

/** `AQ<texto>`, texto libre tal cual, puede llevar `+` (`01-login/.../login/packet/AccountQueue.java:137`). */
export interface AccountSecretQuestionPacket {
  kind: "account.secretQuestion";
  question: string;
}

/**
 * `ATK<cifrado>`: Demonis manda `ATK0`; con cifrado, `ATK1<clave32hex>`
 * (`02-game/src/game/GameClient.java:2168-2174`). `encrypted` = primer carácter distinto de
 * `0`; `key` = el resto tras ese carácter, solo si `encrypted` (si no, se omite).
 */
export interface AccountTicketAcceptedPacket {
  kind: "account.ticketAccepted";
  encrypted: boolean;
  key?: string;
}

/**
 * `ATE` (`02-game/src/common/SocketManager.java:124-127`): ticket desconocido. `ATEi` es de Pippop
 * (4-nov-2026, `server/game/src/game/filter/AccountsPerIp.kt`): la IP ya tiene el máximo de cuentas
 * conectadas a la vez; `reason` = `"ipLimit"`.
 */
export interface AccountTicketRejectedPacket {
  kind: "account.ticketRejected";
  reason?: "ipLimit";
}

/** `AV<n>` (`02-game/src/common/SocketManager.java:145-148`). */
export interface AccountRegionalVersionPacket {
  kind: "account.regionalVersion";
  version: number;
}

/**
 * `AR<restricciones en base 36>`: `AR6bk` = 8192 (0x2000, puede moverse en las 8 direcciones) y
 * `AR3K` = 128. El servidor escribe las letras en mayúscula o minúscula
 * (`02-game/src/common/SocketManager.java:299-303`, `client/Player.java:1754-1760, 2391, 2427`).
 */
export interface AccountRestrictionsPacket {
  kind: "account.restrictions";
  value: number;
}

/**
 * `APK<nombre>`: respuesta a `AP` con un nombre aleatorio de `NameGenerator`
 * (`02-game/src/game/GameClient.java:1875-1881`).
 */
export interface AccountRandomNamePacket {
  kind: "account.randomName";
  name: string;
}

export type AccountPacket =
  | AccountNicknamePacket
  | AccountRandomNamePacket
  | AccountCommunityPacket
  | AccountSecretQuestionPacket
  | AccountTicketAcceptedPacket
  | AccountTicketRejectedPacket
  | AccountRegionalVersionPacket
  | AccountRestrictionsPacket;

// login/packet/AccountQueue.java:131
function parseNickname(line: string): AccountNicknamePacket {
  return { kind: "account.nickname", nickname: rest(line, "Ad") };
}

// login/packet/AccountQueue.java:132
function parseCommunity(line: string): AccountCommunityPacket {
  return { kind: "account.community", id: int(rest(line, "Ac"), "Ac.id") };
}

// game/GameClient.java:1875-1881
function parseRandomName(line: string): AccountRandomNamePacket {
  return {
    kind: "account.randomName",
    name: nonEmpty(rest(line, "APK"), "APK.name"),
  };
}

// login/packet/AccountQueue.java:137
function parseSecretQuestion(line: string): AccountSecretQuestionPacket {
  return { kind: "account.secretQuestion", question: rest(line, "AQ") };
}

// game/GameClient.java:2168-2174
function parseTicketAccepted(line: string): AccountTicketAcceptedPacket {
  const body = rest(line, "ATK");
  const mode = nonEmpty(body.charAt(0), "ATK.mode");
  if (mode === "0") return { kind: "account.ticketAccepted", encrypted: false };
  const key = body.slice(1);
  return key === ""
    ? { kind: "account.ticketAccepted", encrypted: true }
    : { kind: "account.ticketAccepted", encrypted: true, key };
}

// common/SocketManager.java:124-127; ATEi: server/game/src/game/filter/AccountsPerIp.kt
function parseTicketRejected(line: string): AccountTicketRejectedPacket {
  const body = rest(line, "ATE");
  if (body === "") return { kind: "account.ticketRejected" };
  if (body === "i")
    return { kind: "account.ticketRejected", reason: "ipLimit" };
  return fail(`ATE: motivo desconocido "${body.slice(0, 10)}"`);
}

// common/SocketManager.java:145-148
function parseRegionalVersion(line: string): AccountRegionalVersionPacket {
  return {
    kind: "account.regionalVersion",
    version: int(rest(line, "AV"), "AV.version"),
  };
}

// common/SocketManager.java:299 (`AR6bk`); client/Player.java:1754-1760, 2391, 2427
function parseRestrictions(line: string): AccountRestrictionsPacket {
  const body = rest(line, "AR");
  if (!/^[0-9a-zA-Z]+$/.test(body)) {
    return fail(`AR.value: se esperaba base 36, llego "${body.slice(0, 40)}"`);
  }
  const value = Number.parseInt(body, 36);
  if (!Number.isSafeInteger(value)) fail("AR.value: fuera de rango");
  return { kind: "account.restrictions", value };
}

/** Entradas de la familia (`Ad`, `Ac`, `AQ`, `APK`, `ATK`, `ATE`, `AV`, `AR`). */
export const ACCOUNT_ENTRIES: readonly FamilyEntry<AccountPacket>[] = [
  {
    prefix: "Ad",
    kind: "account.nickname",
    source: "login/packet/AccountQueue.java:131",
    parse: parseNickname,
  },
  {
    prefix: "Ac",
    kind: "account.community",
    source: "login/packet/AccountQueue.java:132",
    parse: parseCommunity,
  },
  {
    prefix: "AQ",
    kind: "account.secretQuestion",
    source: "login/packet/AccountQueue.java:137",
    parse: parseSecretQuestion,
  },
  {
    prefix: "APK",
    kind: "account.randomName",
    source: "game/GameClient.java:1875-1881",
    parse: parseRandomName,
  },
  {
    prefix: "ATK",
    kind: "account.ticketAccepted",
    source: "game/GameClient.java:2168-2174",
    parse: parseTicketAccepted,
  },
  {
    prefix: "ATE",
    kind: "account.ticketRejected",
    source: "common/SocketManager.java:124-127",
    parse: parseTicketRejected,
  },
  {
    prefix: "AV",
    kind: "account.regionalVersion",
    source: "common/SocketManager.java:145-148",
    parse: parseRegionalVersion,
  },
  {
    prefix: "AR",
    kind: "account.restrictions",
    source: "common/SocketManager.java:299-303; client/Player.java:1754-1760",
    parse: parseRestrictions,
  },
];
