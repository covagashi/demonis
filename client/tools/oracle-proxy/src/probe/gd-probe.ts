/**
 * Sonda en vivo del paquete GD (sprint 01 T7). Se conecta a Demonis, entra con
 * una cuenta de test, pide GD tras cada GDM y compara el mapa servido por red
 * con la fila de `demonis_game.maps` descifrada en local.
 * Fuentes: secuencia en docs/research/01-protocolo.md 2.1/3.1; descifrado en
 * common/CryptManager.java:120-156,197-216 (identico al AS2); GDM largo en
 * common/SocketManager.java:338-349.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import { dirname } from "node:path";
import type { FixtureRecord } from "@dc/protocol";
import type { Endpoint } from "../proxy";
import { createRecorder } from "../recorder";
import { createServerSplitter } from "../splitters";

export const HASH =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

/**
 * Cifrado de la contrasena del login (#1). Inverso exacto de
 * 01-login/.../login/packet/Password.java:26-59; AS2 ank/utils/Crypt.as:7-25.
 */
export function cryptPassword(pass: string, key: string): string {
  let out = "#1";
  for (let i = 0; i < pass.length; i++) {
    const c = pass.charCodeAt(i);
    const k = key.charCodeAt(i) % 64;
    out +=
      HASH.charAt((Math.floor(c / 16) + k) % 64) +
      HASH.charAt(((c % 16) + k) % 64);
  }
  return out;
}

/** unescape estilo AS2/Java URLDecoder sobre datos de mapa: %XX -> latin1. */
function unescapeLatin1(s: string): string {
  return s.replace(/%([0-9A-Fa-f]{2})/g, (_m, h: string) =>
    String.fromCharCode(Number.parseInt(h, 16)),
  );
}

/** CryptManager.java:197-216 / Aks.as prepareKey. */
export function prepareKey(keyHex: string): string {
  let s = "";
  for (let i = 0; i + 1 < keyHex.length; i += 2) {
    s += String.fromCharCode(Number.parseInt(keyHex.slice(i, i + 2), 16));
  }
  return unescapeLatin1(s);
}

/** CryptManager.java:120-131 / Aks.as checksum. */
export function checksum(s: string): string {
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += s.charCodeAt(i) % 16;
  return "0123456789ABCDEF".charAt(sum % 16);
}

/** CryptManager.java:137-156 / Aks.as decypherData. */
export function decypher(dataHex: string, key: string): string {
  const c = Number.parseInt(checksum(key), 16) * 2;
  let out = "";
  for (let i = 0; i + 1 < dataHex.length; i += 2) {
    const idx = (i / 2 + c) % key.length;
    out += String.fromCharCode(
      Number.parseInt(dataHex.slice(i, i + 2), 16) ^ key.charCodeAt(idx),
    );
  }
  return unescapeLatin1(out);
}

/** mapData de la BD: hex cifrado si hay clave, texto de celdas tal cual si no. */
export function decryptMapData(dataHex: string, keyHex: string): string {
  if (keyHex === "") return dataHex;
  return decypher(dataHex, prepareKey(keyHex));
}

export interface DbMapRow {
  mapId: number;
  date: string;
  width: number;
  heigth: number;
  bgID: number;
  musicID: number;
  ambianceID: number;
  outDoor: number;
  capabilities: number;
  key: string;
  mapData: string;
}

/** JSON con las filas de `maps` (array o objeto indexado por id). */
export function loadDbRows(path: string): Map<number, DbMapRow> {
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  const rows = (
    Array.isArray(raw) ? raw : Object.values(raw as object)
  ) as DbMapRow[];
  const map = new Map<number, DbMapRow>();
  for (const r of rows) map.set(r.mapId, r);
  return map;
}

export interface GdFields {
  mapId: number;
  date: string;
  width: number;
  height: number;
  bgID: number;
  musicID: number;
  ambianceID: number;
  outDoor: number;
  capabilities: number;
  mapData: string;
}

const num = (parts: string[], i: number): number => {
  const v = parts[i];
  if (v === undefined || Number.isNaN(Number(v)))
    throw new Error(`campo ${i} no numerico en GDM`);
  return Number(v);
};

const str = (parts: string[], i: number): string => {
  const v = parts[i];
  if (v === undefined) throw new Error(`campo ${i} ausente en GDM`);
  return v;
};

/** GDM corto: `GDM|<id>|<fecha>|<claveHex>` (SocketManager.java:332-336). */
export function parseGdmShort(
  line: string,
): { mapId: number; date: string; key: string } | null {
  if (!line.startsWith("GDM|")) return null;
  const p = line.split("|");
  if (p.length !== 4) return null;
  return { mapId: num(p, 1), date: str(p, 2), key: str(p, 3) };
}

/** GDM largo (respuesta a GD): `GDM|id|date||w|h|bg|mus|amb|out|cap|mapData|1`. */
export function parseGdmLong(line: string): GdFields | null {
  if (!line.startsWith("GDM|")) return null;
  const p = line.split("|");
  if (p.length !== 13 || p[3] !== "") return null;
  return {
    mapId: num(p, 1),
    date: str(p, 2),
    width: num(p, 4),
    height: num(p, 5),
    bgID: num(p, 6),
    musicID: num(p, 7),
    ambianceID: num(p, 8),
    outDoor: num(p, 9),
    capabilities: num(p, 10),
    mapData: str(p, 11),
  };
}

export interface MapReport {
  mapId: number;
  gdFields: Omit<GdFields, "mapData">;
  dbFields: Omit<DbMapRow, "mapData" | "key"> | null;
  cellsEqual: boolean | null;
  fieldMismatches: string[];
  firstDiffIndex: number;
  lengthGd: number;
  lengthExpected: number;
}

export function compareMap(gd: GdFields, db: DbMapRow | undefined): MapReport {
  const { mapData: gdData, ...gdFields } = gd;
  const lengthExpected =
    (gd.width * gd.height + (gd.width - 1) * (gd.height - 1)) * 10;
  const base: MapReport = {
    mapId: gd.mapId,
    gdFields,
    dbFields: null,
    cellsEqual: null,
    fieldMismatches: [],
    firstDiffIndex: -1,
    lengthGd: gdData.length,
    lengthExpected,
  };
  if (db === undefined) return base;
  const { mapData: _dbData, key: _dbKey, ...dbFields } = db;
  base.dbFields = dbFields;
  const checks: [string, number | string, number | string][] = [
    ["date", gd.date, db.date],
    ["width", gd.width, db.width],
    ["heigth", gd.height, db.heigth],
    ["bgID", gd.bgID, db.bgID],
    ["musicID", gd.musicID, db.musicID],
    ["ambianceID", gd.ambianceID, db.ambianceID],
    ["outDoor", gd.outDoor, db.outDoor],
    ["capabilities", gd.capabilities, db.capabilities],
  ];
  for (const [field, a, b] of checks) {
    if (a !== b) base.fieldMismatches.push(`${field}: gd=${a} bd=${b}`);
  }
  const expected = decryptMapData(db.mapData, db.key);
  let firstDiff = -1;
  const n = Math.min(gdData.length, expected.length);
  for (let i = 0; i < n; i++) {
    if (gdData.charAt(i) !== expected.charAt(i)) {
      firstDiff = i;
      break;
    }
  }
  if (firstDiff === -1 && gdData.length !== expected.length) firstDiff = n;
  base.firstDiffIndex = firstDiff;
  base.cellsEqual = base.fieldMismatches.length === 0 && firstDiff === -1;
  return base;
}

/** Conexion de la sonda: recorta por \0 (splitter del proxy) y graba cada linea. */
class ProbeConn {
  private sock = new net.Socket();
  private split = createServerSplitter();
  private queue: string[] = [];
  private resolver: (() => void) | null = null;
  private failed: Error | null = null;

  constructor(
    private ch: "login" | "game",
    private rec: ReturnType<typeof createRecorder>,
    private t0: () => number,
  ) {}

  connect(ep: Endpoint): Promise<void> {
    return new Promise((resolve, reject) => {
      this.sock.once("error", reject);
      this.sock.connect(ep.port, ep.host, () => resolve());
      this.sock.on("data", (chunk: Buffer) => {
        for (const msg of this.split.push(chunk)) {
          const line = msg.toString("utf8");
          if (line.startsWith("<?xml")) continue; // politica Flash: no se graba
          const rec: FixtureRecord = {
            t: this.t0(),
            dir: "in",
            s: "h1",
            ch: this.ch,
            line,
          };
          this.rec.write(rec);
          this.queue.push(line);
          this.resolver?.();
        }
      });
      this.sock.on("error", (err) => {
        this.failed = err;
        this.resolver?.();
      });
      this.sock.on("close", () => this.resolver?.());
    });
  }

  send(line: string): void {
    const rec: FixtureRecord = {
      t: this.t0(),
      dir: "out",
      s: "h1",
      ch: this.ch,
      line,
    };
    this.rec.write(rec);
    this.sock.write(`${line}\n\0`, "utf8");
  }

  /** Espera la primera linea que case con `pred`; descarta las demas. */
  async wait(
    pred: (line: string) => boolean,
    timeoutMs: number,
    what: string,
  ): Promise<string> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      if (this.failed) throw this.failed;
      const idx = this.queue.findIndex(pred);
      if (idx !== -1) {
        const line = this.queue[idx];
        this.queue.splice(0, idx + 1);
        return line as string;
      }
      const remain = deadline - Date.now();
      if (remain <= 0) throw new Error(`timeout esperando ${what}`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, Math.min(remain, 250));
        timer.unref();
        this.resolver = () => {
          clearTimeout(timer);
          this.resolver = null;
          resolve();
        };
      });
    }
  }

  close(): void {
    this.sock.destroy();
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface ProbeOptions {
  login: Endpoint;
  account: string;
  pass: string;
  charName: string;
  maps: number[];
  dbRows: Map<number, DbMapRow>;
  recordPath: string;
  reportPath: string;
  timeoutMs?: number;
  connectSpacingMs?: number;
  log?: (msg: string) => void;
}

function firstCharId(alk: string): string | null {
  // ALK<msAbono>|<n>|<id>;<nombre>;... (SocketManager.java:150-162)
  const p = alk.slice(3).split("|");
  const n = p[1];
  const first = p[2];
  if (n === undefined || first === undefined || n === "0") return null;
  const id = first.split(";")[0];
  return id === undefined || id === "" ? null : id;
}

export async function runGdProbe(opts: ProbeOptions): Promise<MapReport[]> {
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const spacing = opts.connectSpacingMs ?? 750; // antiflood C1
  const log = opts.log ?? ((m: string) => console.log(m));
  const t0 = Date.now();
  const now = () => Date.now() - t0;
  mkdirSync(dirname(opts.recordPath), { recursive: true });
  mkdirSync(dirname(opts.reportPath), { recursive: true });
  const rec = createRecorder(opts.recordPath, [opts.pass, opts.account]);
  const report: MapReport[] = [];
  try {
    // --- Login (docs/research/01-protocolo.md 2.1) ---
    const login = new ProbeConn("login", rec, now);
    await login.connect(opts.login);
    const hc = await login.wait((l) => l.startsWith("HC"), timeoutMs, "HC");
    const key = hc.slice(2);
    login.send("1.43.7e|es");
    login.send(opts.account);
    login.send(cryptPassword(opts.pass, key));
    login.send("Af");
    const alkLogin = await login.wait(
      (l) => l.startsWith("AlK") || l.startsWith("AlE"),
      timeoutMs,
      "AlK",
    );
    if (alkLogin.startsWith("AlE"))
      throw new Error(`login rechazado: ${alkLogin}`);
    login.send("Ax");
    await login.wait((l) => l.startsWith("AxK"), timeoutMs, "AxK");
    login.send("AX2");
    const ayk = await login.wait((l) => l.startsWith("AYK"), timeoutMs, "AYK");
    const semi = ayk.indexOf(";");
    const ticket = ayk.slice(semi + 1);
    const m = /^AYK(.+):(\d+);/.exec(ayk);
    if (!m || m[1] === undefined || m[2] === undefined) {
      throw new Error(`AYK irreconocible: ${ayk}`);
    }
    const gameEp: Endpoint = { host: m[1], port: Number(m[2]) };
    login.close();
    await sleep(spacing);

    // --- Game (docs/research/01-protocolo.md 3.1) ---
    const game = new ProbeConn("game", rec, now);
    await game.connect(gameEp);
    await game.wait((l) => l === "HG", timeoutMs, "HG");
    game.send(`AT${ticket}`);
    const atk = await game.wait(
      (l) => l.startsWith("ATK") || l.startsWith("ATE"),
      timeoutMs,
      "ATK",
    );
    if (atk.startsWith("ATE")) throw new Error(`ticket rechazado: ${atk}`);
    if (atk !== "ATK0") throw new Error("servidor con cifrado no soportado");
    game.send("AV");
    game.send("Ages");
    game.send("AL");
    let alk = await game.wait((l) => l.startsWith("ALK"), timeoutMs, "ALK");
    let charId = firstCharId(alk);
    if (charId === null) {
      game.send(`AA${opts.charName}|8|0|-1|-1|-1`);
      await game.wait(
        (l) => l.startsWith("AAK") || l.startsWith("AAE"),
        timeoutMs,
        "AAK",
      );
      alk = await game.wait(
        (l) => l.startsWith("ALK"),
        timeoutMs,
        "ALK tras crear",
      );
      charId = firstCharId(alk);
      if (charId === null) throw new Error(`sin personaje tras AA: ${alk}`);
    }
    game.send(`AS${charId}`);
    await game.wait((l) => l.startsWith("ASK"), timeoutMs, "ASK");
    // Sin `YSS1` el game 1.8.102 ignora el `GC` (02-game/src/game/GameClient.java:401-409,6395-6399).
    game.send("YSS1");
    game.send("GC1");

    const probeCurrentMap = async (short: {
      mapId: number;
      date: string;
      key: string;
    }) => {
      game.send("GI");
      await game.wait((l) => l.startsWith("GDK"), timeoutMs, "GDK");
      game.send("GD");
      const long = await game.wait(
        (l) => parseGdmLong(l) !== null,
        timeoutMs,
        "GDM largo",
      );
      const gd = parseGdmLong(long);
      if (gd === null)
        throw new Error(`GDM largo irreconocible: ${long.slice(0, 80)}`);
      const row = compareMap(gd, opts.dbRows.get(gd.mapId));
      report.push(row);
      log(
        `GD ${row.mapId}: cellsEqual=${row.cellsEqual === null ? "sin-fila-bd" : row.cellsEqual}` +
          ` (lengthGd=${row.lengthGd} lengthExpected=${row.lengthExpected}` +
          `${row.firstDiffIndex >= 0 ? ` firstDiffIndex=${row.firstDiffIndex}` : ""})`,
      );
      for (const mm of row.fieldMismatches) log(`  campo distinto: ${mm}`);
      return short;
    };

    const firstShort = await game.wait(
      (l) => parseGdmShort(l) !== null,
      timeoutMs,
      "GDM corto",
    );
    const short = parseGdmShort(firstShort);
    if (short === null) throw new Error("GDM corto irreconocible");
    await probeCurrentMap(short);

    // --- Mapas extra por consola admin (T7.2) ---
    if (opts.maps.length > 0) {
      game.send("BAWHO");
      try {
        await game.wait((l) => l.startsWith("BAT"), 3_000, "BAT (check MJ)");
      } catch {
        throw new Error(
          `la cuenta ${opts.account} no es MJ en el game; --maps necesita consola admin`,
        );
      }
      for (const mapId of opts.maps) {
        game.send(`BATP ${mapId} -1`);
        const s = await game.wait(
          (l) => parseGdmShort(l) !== null && parseGdmShort(l)?.mapId === mapId,
          timeoutMs,
          `GDM de ${mapId}`,
        );
        const sm = parseGdmShort(s);
        if (sm === null) throw new Error("GDM corto irreconocible");
        await probeCurrentMap(sm);
      }
    }
    game.close();
  } finally {
    await rec.close();
    writeFileSync(
      opts.reportPath,
      `${JSON.stringify(report, null, 2)}\n`,
      "utf8",
    );
  }
  return report;
}
