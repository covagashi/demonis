/**
 * Proxy grabador del oraculo (sprint 01 T1.2). Listeners login y game; reenvio
 * transparente salvo la reescritura de AYK hacia el listener de game
 * (AS2 Account.as:739-805 conecta al ip:puerto del AYK; el original se graba).
 */
import net from "node:net";
import type { FixtureRecord } from "@dc/protocol";
import { Correlator } from "./correlate";
import type { Recorder } from "./recorder";
import { createClientSplitter, createServerSplitter } from "./splitters";

export interface Endpoint {
  host: string;
  port: number;
}

export type Channel = "login" | "game";

export interface ProxyOptions {
  loginListen?: Endpoint;
  loginTarget?: Endpoint;
  gameListen?: Endpoint;
  gameTarget?: Endpoint;
  recorder: Recorder;
  correlator?: Correlator;
  now?: () => number;
  identifyTimeoutMs?: number;
  onConnection?: (channel: Channel, s: string, remote: string) => void;
  onError?: (message: string) => void;
}

export interface OracleProxy {
  loginEndpoint(): Endpoint;
  gameEndpoint(): Endpoint;
  stats(): {
    perSession: Map<string, { in: number; out: number }>;
    connections: number;
    policyOnly: number;
  };
  close(): Promise<void>;
}

export const DEFAULTS = {
  loginListen: { host: "127.0.0.1", port: 11135 },
  loginTarget: { host: "127.0.0.1", port: 1135 },
  gameListen: { host: "127.0.0.1", port: 25555 },
  gameTarget: { host: "127.0.0.1", port: 15555 },
} satisfies Record<string, Endpoint>;

export function parseHostPort(text: string): Endpoint {
  const idx = text.lastIndexOf(":");
  if (idx === -1) throw new Error(`endpoint invalido (falta puerto): ${text}`);
  return {
    host: text.slice(0, idx),
    port: Number.parseInt(text.slice(idx + 1), 10),
  };
}

interface ConnState {
  ch: Channel;
  remote: string;
  s: string | null;
  pending: FixtureRecord[];
  outLines: string[];
  pendingTickets: string[];
  pendingSwitches: string[];
  firstInSeen: boolean;
  closed: boolean;
  timer: NodeJS.Timeout;
}

export function startProxy(opts: ProxyOptions): Promise<OracleProxy> {
  const recorder = opts.recorder;
  const correlator = opts.correlator ?? new Correlator();
  const now = opts.now ?? (() => Date.now() - recorder.startTime);
  const identifyTimeoutMs = opts.identifyTimeoutMs ?? 10_000;
  const perSession = new Map<string, { in: number; out: number }>();
  let connections = 0;
  let policyOnly = 0;
  const sockets = new Set<net.Socket>();

  let loginListen = opts.loginListen ?? DEFAULTS.loginListen;
  const loginTarget = opts.loginTarget ?? DEFAULTS.loginTarget;
  const gameListen = opts.gameListen ?? DEFAULTS.gameListen;
  const gameTarget = opts.gameTarget ?? DEFAULTS.gameTarget;

  const loginServer = net.createServer();
  const gameServer = net.createServer();

  const emit = (st: ConnState, dir: "in" | "out", line: string) => {
    if (st.closed) return;
    const rec: FixtureRecord = {
      t: now(),
      dir,
      s: st.s ?? "?",
      ch: st.ch,
      line,
    };
    if (st.s === null) {
      st.pending.push(rec);
      return;
    }
    rec.s = st.s;
    recorder.write(rec);
    const stt = perSession.get(st.s) ?? { in: 0, out: 0 };
    stt[dir] += 1;
    perSession.set(st.s, stt);
  };

  const identify = (st: ConnState, s: string) => {
    if (st.s !== null || st.closed) return;
    st.s = s;
    clearTimeout(st.timer);
    for (const ticket of st.pendingTickets)
      correlator.registerTicket(ticket, s);
    st.pendingTickets = [];
    for (const ticket of st.pendingSwitches)
      correlator.registerSwitch(ticket, s);
    st.pendingSwitches = [];
    for (const rec of st.pending) {
      rec.s = s;
      recorder.write(rec);
      const stt = perSession.get(s) ?? { in: 0, out: 0 };
      stt[rec.dir] += 1;
      perSession.set(s, stt);
    }
    st.pending = [];
    opts.onConnection?.(st.ch, s, st.remote);
  };

  const onOutLine = (st: ConnState, line: string) => {
    st.outLines.push(line);
    if (st.s === null) {
      if (st.ch === "login") {
        // #S + ticket de cambio entre las 3 primeras lineas C->S (PacketHandler.java:24-34)
        const n = st.outLines.length;
        if (n >= 2 && st.outLines[n - 2] === "#S" && n - 2 <= 2) {
          const s = correlator.takeSwitch(line) ?? correlator.nextHero();
          emit(st, "out", line);
          identify(st, s);
          return;
        }
        if (n >= 3) {
          emit(st, "out", line);
          identify(st, correlator.nextHero());
          return;
        }
      } else if (line.startsWith("AT")) {
        // AT<ticket>: primer paquete del cliente en el game (GameClient.java:2132-2168)
        const s =
          correlator.takeTicket(line.slice(2)) ?? correlator.nextGuest();
        emit(st, "out", line);
        identify(st, s);
        return;
      }
    }
    emit(st, "out", line);
  };

  const onInMessage = (st: ConnState, msg: Buffer) => {
    if (!st.firstInSeen) {
      st.firstInSeen = true;
      // Politica XML de Flash: transporte, no protocolo. Nunca se graba.
      if (msg.subarray(0, 5).toString("latin1") === "<?xml") return;
    }
    const line = msg.toString("utf8");
    if (st.ch === "login" && line.startsWith("AYK")) {
      // AYK<ip>:<puerto>;<ticket> (ServerSelected.java:77). Se graba el original.
      const semi = line.indexOf(";");
      if (semi !== -1) {
        const ticket = line.slice(semi + 1);
        if (st.s === null) st.pendingTickets.push(ticket);
        else correlator.registerTicket(ticket, st.s);
      }
      emit(st, "in", line);
      return;
    }
    if (st.ch === "game" && line.startsWith("HS")) {
      // HS<ticketDeCambio> (GameClient.java:567-586)
      const ticket = line.slice(2);
      if (st.s === null) st.pendingSwitches.push(ticket);
      else correlator.registerSwitch(ticket, st.s);
    }
    emit(st, "in", line);
  };

  const handleConn = (client: net.Socket, target: Endpoint, ch: Channel) => {
    connections += 1;
    sockets.add(client);
    const remote = `${client.remoteAddress ?? "?"}:${client.remotePort ?? "?"}`;
    const upstream = net.createConnection({
      host: target.host,
      port: target.port,
    });
    sockets.add(upstream);
    const clientSplit = createClientSplitter();
    const serverSplit = createServerSplitter();
    const st: ConnState = {
      ch,
      remote,
      s: null,
      pending: [],
      outLines: [],
      pendingTickets: [],
      pendingSwitches: [],
      firstInSeen: false,
      closed: false,
      timer: setTimeout(() => {
        identify(
          st,
          ch === "login" ? correlator.nextHero() : correlator.nextGuest(),
        );
      }, identifyTimeoutMs),
    };
    st.timer.unref();

    client.on("data", (chunk: Buffer) => {
      if (upstream.writable) upstream.write(chunk);
      for (const line of clientSplit.push(chunk)) onOutLine(st, line);
    });
    upstream.on("data", (chunk: Buffer) => {
      for (const msg of serverSplit.push(chunk)) {
        const line = msg.toString("utf8");
        let outMsg: Buffer = msg;
        if (ch === "login" && line.startsWith("AYK") && line.includes(";")) {
          const ge = gameEndpoint();
          outMsg = Buffer.from(
            `AYK${ge.host}:${ge.port}${line.slice(line.indexOf(";"))}`,
            "utf8",
          );
        }
        client.write(Buffer.concat([outMsg, Buffer.from([0])]));
        onInMessage(st, msg);
      }
    });

    const close = (from: net.Socket, to: net.Socket) => {
      if (st.closed) return;
      st.closed = true;
      clearTimeout(st.timer);
      if (
        st.outLines.length === 0 ||
        (st.outLines.length === 1 &&
          st.outLines[0] === "<policy-file-request/>")
      ) {
        policyOnly += 1;
      }
      st.pending = [];
      from.destroy();
      to.destroy();
      sockets.delete(client);
      sockets.delete(upstream);
    };
    client.on("close", () => close(client, upstream));
    upstream.on("close", () => close(upstream, client));
    client.on("error", (err) => {
      opts.onError?.(`${ch} cliente ${remote}: ${err.message}`);
      close(client, upstream);
    });
    upstream.on("error", (err) => {
      opts.onError?.(
        `${ch} destino ${target.host}:${target.port}: ${err.message}`,
      );
      close(upstream, client);
    });
  };

  let gameBound: Endpoint = gameListen;
  const gameEndpoint = () => gameBound;

  loginServer.on("connection", (sock) =>
    handleConn(sock, loginTarget, "login"),
  );
  gameServer.on("connection", (sock) => handleConn(sock, gameTarget, "game"));

  const listen = (srv: net.Server, ep: Endpoint) =>
    new Promise<void>((resolve, reject) => {
      srv.once("error", reject);
      srv.listen(ep.port, ep.host, () => resolve());
    });

  return Promise.all([
    listen(loginServer, loginListen),
    listen(gameServer, gameListen),
  ]).then(() => {
    const loginAddr = loginServer.address();
    const gameAddr = gameServer.address();
    if (typeof loginAddr === "object" && loginAddr) {
      loginListen = { host: loginListen.host, port: loginAddr.port };
    }
    if (typeof gameAddr === "object" && gameAddr) {
      gameBound = { host: gameListen.host, port: gameAddr.port };
    }
    return {
      loginEndpoint: () => ({ host: loginListen.host, port: loginListen.port }),
      gameEndpoint: () => gameBound,
      stats: () => ({ perSession, connections, policyOnly }),
      close: () =>
        new Promise<void>((resolve) => {
          for (const s of sockets) s.destroy();
          let pending = 2;
          const done = () => {
            pending -= 1;
            if (pending === 0) resolve();
          };
          loginServer.close(done);
          gameServer.close(done);
        }),
    };
  });
}
