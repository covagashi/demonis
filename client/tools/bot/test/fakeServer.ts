/**
 * Demonis falso a nivel de `Transport` (sin red), con estado: cuentas, personajes, `AlEd`,
 * creación de personajes y comandos admin con los textos reales de `CommandAdmin.java`. Responde
 * de forma síncrona, así que los tests son deterministas. Para el Demonis falso por TCP real
 * véase `fakeDemonis.test.ts`; este sirve para los flujos del sprint 04 (`enterWorld`, `admin`,
 * `resetCharacter`, `setup`).
 */

import type { Endpoint, LinkStatus, SessionId, Transport } from "@dc/game-core";
import { decryptPassword } from "@dc/protocol";

export const KEY = "abcdefghijklmnopqrstuvwxyzabcdef";
export const HOME = { mapId: 10298, cellId: 314 };

export interface FakeCharacter {
  id: number;
  name: string;
  dead?: boolean;
  mapId?: number;
}

export interface FakeAccount {
  password: string;
  characters: FakeCharacter[];
  /** Cuenta MJ (`AlK1`). */
  gm?: boolean;
}

export interface FakeServerOptions {
  accounts: Record<string, FakeAccount>;
  /** Cuentas cuyo primer login recibe `AlEd` y cierre (personaje aún conectado). */
  alreadyConnectedOnce?: string[];
  /** Veces que cada cuenta recibe `AlEd` antes de entrar. */
  alreadyConnected?: Record<string, number>;
  /** Entradas de `AH` (por defecto el servidor 1 fuera de línea y el 2 en línea). */
  servers?: string;
  /** `false`: el game no tiene el grupo MJ cacheado y no contesta a `BA...`. */
  gmActiveInGame?: boolean;
  /** `false`: `ENERGIE` no contesta (excepción silenciosa del servidor). */
  energyReplies?: boolean;
  /** Primer id de personaje nuevo. */
  nextCharId?: number;
}

interface Link {
  sessionId: SessionId;
  role: Endpoint["role"];
  accountName: string | null;
  character: FakeCharacter | null;
  /** `YSS1` recibido: sin él el game 1.8.102 ignora `GC` (`GameClient.java:396-404,6378-6382`). */
  soulStone: boolean;
}

export interface FakeServer extends Transport {
  /** Todo lo que el cliente envió, por sesión y canal (una entrada por línea, `\n` partido). */
  readonly received: Array<{
    sessionId: SessionId;
    role: Endpoint["role"];
    line: string;
  }>;
  readonly accounts: Record<string, FakeAccount>;
  /** Personajes en el mundo: nombre en minúsculas -> sesión. */
  readonly online: ReadonlyMap<string, SessionId>;
  /** Cambia el comportamiento del grupo MJ en el game (tras un "reinicio"). */
  setGmActive(active: boolean): void;
  /** Número de logins aceptados hasta el momento. */
  readonly logins: number;
}

const alk = (chars: readonly FakeCharacter[]): string =>
  `ALK86400000|${chars.length}${chars
    .map((c) => `|${c.id};${c.name};1;80;-1;-1;-1;,,,,;0;2;${c.dead ? 1 : 0}`)
    .join("")}`;

export function createFakeServer(opts: FakeServerOptions): FakeServer {
  const lineCbs: Array<(s: SessionId, line: string) => void> = [];
  const statusCbs: Array<
    (s: SessionId, status: LinkStatus, detail?: string) => void
  > = [];
  const links = new Map<SessionId, Link>();
  const online = new Map<string, SessionId>();
  const received: FakeServer["received"] = [];
  const denials = new Map<string, number>(
    Object.entries(opts.alreadyConnected ?? {}),
  );
  for (const name of opts.alreadyConnectedOnce ?? []) denials.set(name, 1);
  let gmActive = opts.gmActiveInGame ?? true;
  const energyReplies = opts.energyReplies ?? true;
  let nextCharId = opts.nextCharId ?? 100;
  let logins = 0;
  const names = Object.keys(opts.accounts);
  const guidOf = (name: string): number => names.indexOf(name) + 1;

  const emitLine = (sid: SessionId, line: string): void => {
    for (const cb of [...lineCbs]) cb(sid, line);
  };
  const emitStatus = (
    sid: SessionId,
    status: LinkStatus,
    detail?: string,
  ): void => {
    for (const cb of [...statusCbs]) cb(sid, status, detail);
  };
  const bat = (sid: SessionId, text: string): void =>
    emitLine(sid, `BAT0|0||${text}`);

  function dropLink(sid: SessionId, detail: string): void {
    const link = links.get(sid);
    if (link === undefined) return;
    links.delete(sid);
    if (link.character !== null)
      online.delete(link.character.name.toLowerCase());
    emitStatus(sid, "closed", detail);
  }

  function findChar(name: string): FakeCharacter | undefined {
    for (const account of Object.values(opts.accounts)) {
      const found = account.characters.find(
        (c) => c.name.toLowerCase() === name.toLowerCase(),
      );
      if (found !== undefined) return found;
    }
    return undefined;
  }

  function adminCommand(sid: SessionId, command: string): void {
    if (!gmActive) return; // sin grupo MJ cacheado el servidor no contesta
    const [verb = "", ...args] = command.split(" ");
    const name = args.at(-1) ?? "";
    switch (verb.toUpperCase()) {
      case "WHO": {
        bat(sid, "<u>Liste des joueurs en ligne :</u>");
        for (const [player] of online) bat(sid, player);
        return;
      }
      case "KICKFIGHT":
        bat(sid, "Le personnage n'a pas ete trouve ou il n'est pas en combat.");
        return;
      case "RES":
        bat(sid, `Vous avez ramene e la vie ${name}.`);
        return;
      case "ENERGIE":
        if (energyReplies) {
          bat(sid, `Vous avez fixe l'energie de ${name} e 10000.`);
        }
        return;
      case "LIFE":
        bat(
          sid,
          `Vous avez fixe le pourcentage de vitalite de ${name} e ${args[0] ?? "100"}%.`,
        );
        return;
      case "TP": {
        const [map = "", , ...rest] = args;
        const target = rest.join(" ") || name;
        bat(sid, `Le joueur ${target} a ete teleporte.`);
        const character = findChar(target);
        const mapId = Number(map);
        const targetSession = online.get(target.toLowerCase());
        if (
          character !== undefined &&
          targetSession !== undefined &&
          (character.mapId ?? HOME.mapId) !== mapId
        ) {
          character.mapId = mapId;
          emitLine(targetSession, `GDM|${mapId}|0802221745|3a045c1f`);
        } else if (character !== undefined) {
          character.mapId = mapId;
        }
        return;
      }
      default:
        bat(sid, "Commande invalide !");
    }
  }

  function onLoginLine(link: Link, line: string): void {
    const sid = link.sessionId;
    if (line.startsWith("1.43.7")) return;
    if (line === "Af") return;
    if (line.startsWith("#1")) {
      const name = link.accountName ?? "";
      const account = opts.accounts[name];
      let ok = false;
      try {
        ok =
          account !== undefined &&
          decryptPassword(line, KEY) === account.password;
      } catch {
        ok = false;
      }
      if (!ok || account === undefined) {
        emitLine(sid, "AlEf");
        dropLink(sid, "remote");
        return;
      }
      const denied = denials.get(name) ?? 0;
      if (denied > 0) {
        denials.set(name, denied - 1);
        emitLine(sid, "AlEd");
        dropLink(sid, "remote");
        return;
      }
      logins++;
      emitLine(sid, "Af0|0|0|1|-1");
      emitLine(sid, `Ad${name}`);
      emitLine(sid, "Ac0");
      emitLine(sid, `AH${opts.servers ?? "1;0;110;1|2;1;110;1"}`);
      emitLine(sid, `AlK${account.gm ? 1 : 0}`);
      emitLine(sid, "AQDOFUS?");
      return;
    }
    if (line === "Ax") {
      const account = opts.accounts[link.accountName ?? ""];
      emitLine(sid, `AxK86400000|2,${account?.characters.length ?? 0}`);
      return;
    }
    if (line === "AX2") {
      emitLine(sid, `AYK127.0.0.1:15555;${guidOf(link.accountName ?? "")}`);
      dropLink(sid, "remote");
      return;
    }
    link.accountName = line; // el nombre de cuenta, primera de las dos líneas de las credenciales
  }

  function onGameLine(link: Link, line: string): void {
    const sid = link.sessionId;
    const account = opts.accounts[link.accountName ?? ""];
    if (line.startsWith("AT")) {
      const guid = Number(line.slice(2));
      link.accountName = names[guid - 1] ?? null;
      emitLine(sid, link.accountName === null ? "ATE" : "ATK0");
    } else if (line === "AV") {
      emitLine(sid, "AV0");
    } else if (line === "AL" && account !== undefined) {
      emitLine(sid, alk(account.characters));
    } else if (line.startsWith("AA") && account !== undefined) {
      const [name = "", ,] = line.slice(2).split("|");
      if (findChar(name) !== undefined) {
        emitLine(sid, "AAEa");
      } else if (account.characters.length >= 5) {
        emitLine(sid, "AAEf");
      } else {
        account.characters.push({ id: nextCharId++, name });
        emitLine(sid, "AAK");
        emitLine(sid, alk(account.characters));
      }
    } else if (line.startsWith("AS") && account !== undefined) {
      const id = Number(line.slice(2));
      const character = account.characters.find((c) => c.id === id);
      if (character === undefined) {
        emitLine(sid, "ASE");
        return;
      }
      link.character = character;
      online.set(character.name.toLowerCase(), sid);
      emitLine(sid, `ASK|${character.id}|${character.name}|1|8|0|80|-1|-1|-1|`);
    } else if (line === "YSS1") {
      link.soulStone = true;
    } else if (line === "GC1" && link.character !== null && link.soulStone) {
      emitLine(sid, `GCK|1|${link.character.name}`);
      emitLine(
        sid,
        `GDM|${link.character.mapId ?? HOME.mapId}|0802221745|3a045c1f`,
      );
    } else if (line === "GD" && link.character !== null) {
      emitLine(
        sid,
        `GDM|${link.character.mapId ?? HOME.mapId}|0802221745||15|17|0|0|0|0|0|${"HhGaeaaaaa".repeat(479)}|1`,
      );
    } else if (line === "GI") {
      emitLine(sid, "GDK");
    } else if (line.startsWith("BA")) {
      adminCommand(sid, line.slice(2));
    }
  }

  return {
    received,
    accounts: opts.accounts,
    online,
    get logins() {
      return logins;
    },
    setGmActive(active) {
      gmActive = active;
    },
    async open(sessionId, endpoint) {
      links.set(sessionId, {
        sessionId,
        role: endpoint.role,
        accountName: null,
        character: null,
        soulStone: false,
      });
      emitStatus(sessionId, "connecting");
      emitStatus(sessionId, "open");
      emitLine(sessionId, endpoint.role === "login" ? `HC${KEY}` : "HG");
    },
    send(sessionId, text) {
      const link = links.get(sessionId);
      if (link === undefined) return;
      for (const line of text.split("\n")) {
        if (line === "") continue;
        received.push({ sessionId, role: link.role, line });
        if (links.get(sessionId) !== link) return;
        if (link.role === "login") onLoginLine(link, line);
        else onGameLine(link, line);
      }
    },
    close(sessionId) {
      dropLink(sessionId, "local");
    },
    onLine(cb) {
      lineCbs.push(cb);
      return () => {
        lineCbs.splice(lineCbs.indexOf(cb), 1);
      };
    },
    onStatus(cb) {
      statusCbs.push(cb);
      return () => {
        statusCbs.splice(statusCbs.indexOf(cb), 1);
      };
    },
  };
}
