import { cryptPassword } from "../crypt";
import { wireInt } from "./numbers";

/**
 * Emisores hacia el servidor de login. Fuentes (lado servidor que consume la línea) relativas
 * a `01-login/src/org/starloco/locos/`. Tabla exacta: sprints/sprint-02-protocolo-base.md, T4.
 */
export interface LoginOut {
  /**
   * `<v>|<lang>`, por ejemplo `1.43.7e|es`. Por defecto `v = "1.43.7e"`, `lang = "es"`.
   * El servidor corta en `|` y acepta `1.43.7` y `1.43.7e` (`login/packet/Version.java:11-20`;
   * `login/packet/PacketHandler.java:37-48`).
   */
  version(v?: string, lang?: string): string;
  /**
   * `<user>\n#1<cifrado>` con `cryptPassword(pass, key)`. El `\n` interno es a propósito: el
   * login parte el mensaje en dos paquetes (`login/LoginHandler.java:38-41`;
   * `login/packet/PacketHandler.java:50-79`; AS2 `dofus/aks/Account.as:58`).
   */
  credentials(user: string, pass: string, key: string): string;
  /** `Af` (`login/packet/PacketHandler.java:92-94`). */
  queuePosition(): string;
  /** `Ax` (`login/packet/PacketHandler.java:100-102`). */
  serverList(): string;
  /** `AX<id>` (`login/packet/PacketHandler.java:96-98`). */
  selectServer(id: number): string;
  /**
   * Apodo en bruto, sin prefijo: tras `AlEr` el login espera el apodo como un mensaje más
   * (`login/packet/ChooseNickName.java:10-45`; AS2 `Account.as:71-74`). `RangeError` si está
   * vacío o contiene `|`, salto de línea o NUL (ampliación de C3, sprint 04).
   */
  nickname(nickname: string): string;
  /**
   * `#S\n<ticket>`: vuelta al login tras `HS<ticket>` del game, sin contraseña. Igual que las
   * credenciales, el `\n` parte el mensaje en `#S` y el ticket (`login/packet/PacketHandler.java:27-35`,
   * flujo «switch ticket»). `RangeError` con un ticket que no sea `SW` más alfanuméricos y `_`.
   */
  switchTicket(ticket: string): string;
}

// login/packet/Version.java:11-20; login/packet/PacketHandler.java:37-48
function version(v = "1.43.7e", lang = "es"): string {
  return `${v}|${lang}`;
}

// login/packet/PacketHandler.java:50-79; login/LoginHandler.java:38-41
function credentials(user: string, pass: string, key: string): string {
  return `${user}\n${cryptPassword(pass, key)}`;
}

// login/packet/PacketHandler.java:92-94
function queuePosition(): string {
  return "Af";
}

// login/packet/PacketHandler.java:100-102
function serverList(): string {
  return "Ax";
}

// login/packet/PacketHandler.java:96-98
function selectServer(id: number): string {
  return `AX${wireInt(id, "AX.id")}`;
}

// login/packet/ChooseNickName.java:10-45; AS2 Account.as:71-74
function nickname(value: string): string {
  for (const forbidden of ["|", "\n", "\r", "\0"]) {
    if (value.includes(forbidden)) {
      throw new RangeError("nickname: contiene un caracter prohibido");
    }
  }
  if (value === "") throw new RangeError("nickname: vacio");
  return value;
}

// login/packet/PacketHandler.java:27-35 (flujo «switch ticket» de 1.43.7)
function switchTicket(ticket: string): string {
  if (!/^SW[0-9A-Za-z_]+$/u.test(ticket)) {
    throw new RangeError("switchTicket: ticket no válido");
  }
  return `#S\n${ticket}`;
}

export const login: LoginOut = Object.freeze({
  version,
  credentials,
  queuePosition,
  serverList,
  selectServer,
  nickname,
  switchTicket,
});
