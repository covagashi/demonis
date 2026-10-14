import { describe, expect, expectTypeOf, it } from "vitest";

import * as core from "../src/index";
import {
  CONNECT_SPACING_MS,
  CONNECT_TIMEOUT_MS,
  type Endpoint,
  endpointKey,
  isTransportOpenErrorCode,
  isValidEndpoint,
  isValidLine,
  isValidSessionId,
  type LinkClosedDetail,
  type LinkStatus,
  MAX_LINE_LENGTH,
  MAX_SESSIONS,
  SESSION_ID_RE,
  type SessionId,
  TRANSPORT_OPEN_ERROR_CODES,
  type Transport,
  TransportOpenError,
  type TransportOpenErrorCode,
} from "../src/transport";

describe("transport contract", () => {
  it("transport contract: constants and validators are exported", () => {
    // Constantes de la ampliación de C1 (sprint 03).
    expect(CONNECT_SPACING_MS).toBe(750);
    expect(CONNECT_TIMEOUT_MS).toBe(10_000);
    expect(MAX_SESSIONS).toBe(8);
    expect(MAX_LINE_LENGTH).toBe(8192);
    expect(SESSION_ID_RE.source).toBe("^h[1-8]$");
    expect([...TRANSPORT_OPEN_ERROR_CODES]).toEqual([
      "invalid",
      "busy",
      "limit",
      "forbidden",
      "refused",
      "timeout",
      "closed",
    ]);
    expect(Object.isFrozen(TRANSPORT_OPEN_ERROR_CODES)).toBe(true);

    // Todo sale también por el índice del paquete.
    for (const key of [
      "CONNECT_SPACING_MS",
      "CONNECT_TIMEOUT_MS",
      "MAX_SESSIONS",
      "MAX_LINE_LENGTH",
      "SESSION_ID_RE",
      "TRANSPORT_OPEN_ERROR_CODES",
      "TransportOpenError",
      "isTransportOpenErrorCode",
      "isValidSessionId",
      "isValidEndpoint",
      "isValidLine",
      "endpointKey",
      "systemClock",
      "createFakeClock",
      "createConnectQueue",
      "createConnectQueueRegistry",
      "sharedConnectQueues",
      "createReplayTransport",
    ]) {
      expect(core, key).toHaveProperty(key);
    }

    // C1 literal.
    expectTypeOf<SessionId>().toEqualTypeOf<string>();
    expectTypeOf<Endpoint>().toEqualTypeOf<{
      host: string;
      port: number;
      role: "login" | "game";
    }>();
    expectTypeOf<LinkStatus>().toEqualTypeOf<
      "connecting" | "open" | "closed" | "error"
    >();
    expectTypeOf<Transport["open"]>().toEqualTypeOf<
      (sessionId: SessionId, endpoint: Endpoint) => Promise<void>
    >();
    expectTypeOf<Transport["send"]>().toEqualTypeOf<
      (sessionId: SessionId, line: string) => void
    >();
    expectTypeOf<Transport["close"]>().toEqualTypeOf<
      (sessionId: SessionId) => void
    >();
    expectTypeOf<Transport["onLine"]>().toEqualTypeOf<
      (cb: (sessionId: SessionId, line: string) => void) => () => void
    >();
    expectTypeOf<Transport["onStatus"]>().toEqualTypeOf<
      (
        cb: (sessionId: SessionId, status: LinkStatus, detail?: string) => void,
      ) => () => void
    >();
    expectTypeOf<TransportOpenErrorCode>().toEqualTypeOf<
      | "invalid"
      | "busy"
      | "limit"
      | "forbidden"
      | "refused"
      | "timeout"
      | "closed"
    >();
    expectTypeOf<LinkClosedDetail>().toEqualTypeOf<
      "remote" | "local" | "cancelled" | "error"
    >();
    expectTypeOf(isValidEndpoint).guards.toEqualTypeOf<Endpoint>();
    expectTypeOf(isValidLine).guards.toEqualTypeOf<string>();
  });

  it("TransportOpenError keeps the code as message", () => {
    const err = new TransportOpenError("busy");
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe("busy");
    expect(err.message).toBe("busy");
    expect(err.name).toBe("TransportOpenError");
    expectTypeOf(err.code).toEqualTypeOf<TransportOpenErrorCode>();
    expect(isTransportOpenErrorCode(err.message)).toBe(true);
    expect(isTransportOpenErrorCode("nope")).toBe(false);
    expect(isTransportOpenErrorCode(3)).toBe(false);
  });

  it("isValidSessionId accepts h1 to h8 only", () => {
    for (let i = 1; i <= 8; i++) expect(isValidSessionId(`h${i}`)).toBe(true);
    for (const bad of ["h0", "h9", "H1", "h10", "h1 ", "", 1, null]) {
      expect(isValidSessionId(bad), String(bad)).toBe(false);
    }
  });

  it("isValidEndpoint checks host, port and role", () => {
    const ok: Endpoint = { host: "127.0.0.1", port: 1135, role: "login" };
    expect(isValidEndpoint(ok)).toBe(true);
    expect(isValidEndpoint({ ...ok, role: "game", port: 65535 })).toBe(true);
    expect(isValidEndpoint({ ...ok, host: "a".repeat(255) })).toBe(true);
    expect(isValidEndpoint({ ...ok, extra: 1 })).toBe(true);
    for (const bad of [
      null,
      "127.0.0.1:1135",
      [],
      { ...ok, host: "" },
      { ...ok, host: "a".repeat(256) },
      { ...ok, host: "local host" },
      { ...ok, host: "localhost\n" },
      { ...ok, host: "a\u0000b" },
      { ...ok, port: 0 },
      { ...ok, port: 65536 },
      { ...ok, port: 1.5 },
      { ...ok, port: "1135" },
      { ...ok, role: "chat" },
      { host: ok.host, port: ok.port },
    ]) {
      expect(isValidEndpoint(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it("isValidLine checks type, length and null char", () => {
    expect(isValidLine("Af")).toBe(true);
    expect(isValidLine("admin\n#1NIOMPWQTRZ")).toBe(true);
    expect(isValidLine("x".repeat(MAX_LINE_LENGTH))).toBe(true);
    expect(isValidLine("x".repeat(MAX_LINE_LENGTH + 1))).toBe(false);
    expect(isValidLine("")).toBe(false);
    expect(isValidLine("A\0f")).toBe(false);
    expect(isValidLine(42)).toBe(false);
    expect(isValidLine(undefined)).toBe(false);
  });

  it("endpointKey lowercases the host", () => {
    expect(endpointKey({ host: "LocalHost", port: 1135 })).toBe(
      "localhost:1135",
    );
    const game: Endpoint = { host: "127.0.0.1", port: 15555, role: "game" };
    expect(endpointKey(game)).toBe("127.0.0.1:15555");
  });
});
