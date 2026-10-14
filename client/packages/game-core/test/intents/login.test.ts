import { describe, expect, it } from "vitest";

import { handleIntent, type LoginIntent } from "../../src/intents/index";
import { createInitialState } from "../../src/state/initial";
import type { SessionState } from "../../src/state/types";
import { charPickState, loginState, serverPickState } from "../helpers";

const idle = (): SessionState => createInitialState("h1");
const login = (over: Partial<LoginIntent> = {}): LoginIntent => ({
  type: "login",
  account: "dctest1",
  password: "dctest",
  ...over,
});

describe("login intent", () => {
  it("login: rejects a two-char password locally", () => {
    const state = idle();
    const out = handleIntent(state, login({ password: "ab" }), 0);
    expect(out.result).toEqual({ ok: false, reason: "invalid" });
    expect(out.state).toBe(state);
    expect(out.effects).toEqual([]);
  });

  it("login: rejects a password with a char code over 1023", () => {
    const state = idle();
    const bad = handleIntent(state, login({ password: "abЀ" }), 0);
    expect(bad.result).toEqual({ ok: false, reason: "invalid" });
    expect(bad.effects).toEqual([]);
    // 1023 todavía vale; 32 caracteres también, 33 no.
    expect(handleIntent(state, login({ password: "abϿ" }), 0).result).toEqual({
      ok: true,
    });
    expect(
      handleIntent(state, login({ password: "x".repeat(32) }), 0).result,
    ).toEqual({ ok: true });
    expect(
      handleIntent(state, login({ password: "x".repeat(33) }), 0).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("login: only from idle or closed", () => {
    for (const state of [loginState(), serverPickState(), charPickState()]) {
      const out = handleIntent(state, login(), 0);
      expect(out.result, state.phase).toEqual({ ok: false, reason: "phase" });
      expect(out.state).toBe(state);
      expect(out.effects).toEqual([]);
    }
    const closed: SessionState = { ...charPickState(), phase: "closed" };
    expect(handleIntent(closed, login(), 0).result).toEqual({ ok: true });
    expect(handleIntent(idle(), login(), 0).result).toEqual({ ok: true });
  });

  it("login: builds the initial state and opens the login link", () => {
    const out = handleIntent(
      idle(),
      login({ serverId: 2, characterId: 38, language: "fr" }),
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "openLogin" }]);
    expect(out.state.phase).toBe("login");
    expect(out.state.sessionId).toBe("h1");
    expect(out.state.link).toEqual({
      role: "login",
      status: "connecting",
      detail: null,
    });
    expect(out.state.account).toMatchObject({
      name: "dctest1",
      language: "fr",
      autoSelect: { serverId: 2, characterId: 38 },
      characters: null,
      lastError: null,
    });
    // Ni el estado ni los efectos contienen la contraseña.
    const secret = handleIntent(idle(), login({ password: "s3cretPW" }), 0);
    expect(JSON.stringify(secret)).not.toContain("s3cretPW");
  });

  it("login: restarts from closed with a clean state", () => {
    const closed: SessionState = { ...charPickState(), phase: "closed" };
    const out = handleIntent(closed, login(), 0);
    expect(out.state.character).toBeNull();
    expect(out.state.map).toBeNull();
    expect(out.state.account?.characters).toBeNull();
    expect(out.state.account?.language).toBe("es");
    expect(out.state.account?.autoSelect).toEqual({
      serverId: null,
      characterId: null,
    });
  });

  it("login: validates account, ids and language", () => {
    const state = idle();
    const invalid: Array<Partial<LoginIntent>> = [
      { account: "ab" },
      { account: "x".repeat(41) },
      { account: "con espacio" },
      { account: "ñandú" },
      { serverId: 0 },
      { serverId: 1.5 },
      { characterId: -3 },
      { characterId: Number.NaN },
      { language: "de" as never },
    ];
    for (const over of invalid) {
      expect(
        handleIntent(state, login(over), 0).result,
        JSON.stringify(over),
      ).toEqual({ ok: false, reason: "invalid" });
    }
    for (const account of ["abc", "A_b-c.d@e", "x".repeat(40)]) {
      expect(
        handleIntent(state, login({ account }), 0).result,
        account,
      ).toEqual({ ok: true });
    }
  });
});

describe("submitNickname intent", () => {
  const needs = (): SessionState => {
    const base = loginState();
    return {
      ...base,
      account: base.account && { ...base.account, needsNickname: true },
    };
  };

  it("submitNickname: sends the raw nickname when the login asked for it", () => {
    const state = needs();
    const out = handleIntent(
      state,
      { type: "submitNickname", nickname: "Dcuno" },
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "send", line: "Dcuno" }]);
    expect(out.state).toBe(state);
  });

  it("submitNickname: needs phase login with needsNickname", () => {
    for (const state of [loginState(), serverPickState(), idle()]) {
      const out = handleIntent(
        state,
        { type: "submitNickname", nickname: "Dcuno" },
        0,
      );
      expect(out.result).toEqual({ ok: false, reason: "phase" });
      expect(out.effects).toEqual([]);
    }
  });

  it("submitNickname: validates length and forbidden characters", () => {
    for (const nickname of [
      "ab",
      "x".repeat(41),
      "a|b",
      "a\nb",
      "a\rb",
      "a\0b",
    ]) {
      const out = handleIntent(
        needs(),
        { type: "submitNickname", nickname },
        0,
      );
      expect(out.result, JSON.stringify(nickname)).toEqual({
        ok: false,
        reason: "invalid",
      });
      expect(out.effects).toEqual([]);
    }
  });
});

describe("selectServer intent", () => {
  it("selectServer: rejects an offline server as unavailable", () => {
    const state = serverPickState();
    const out = handleIntent(state, { type: "selectServer", serverId: 1 }, 0);
    expect(out.result).toEqual({ ok: false, reason: "unavailable" });
    expect(out.state).toBe(state);
    expect(out.effects).toEqual([]);
  });

  it("selectServer: unknown servers and wrong phases are refused", () => {
    expect(
      handleIntent(serverPickState(), { type: "selectServer", serverId: 9 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "notFound" });
    expect(
      handleIntent(loginState(), { type: "selectServer", serverId: 2 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "phase" });
  });

  it("selectServer: records the choice and sends AX", () => {
    const base = serverPickState();
    const withError: SessionState = {
      ...base,
      account: base.account && {
        ...base.account,
        serverError: { code: "d", servers: [] },
      },
    };
    const out = handleIntent(
      withError,
      { type: "selectServer", serverId: 2 },
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "send", line: "AX2" }]);
    expect(out.state.account?.selectedServerId).toBe(2);
    expect(out.state.account?.serverError).toBeNull();
    expect(out.state.phase).toBe("serverPick");
  });
});

describe("disconnect intent", () => {
  it("disconnect: closes and marks closed", () => {
    const state: SessionState = {
      ...charPickState(),
      link: { role: "game", status: "open", detail: null },
    };
    const out = handleIntent(state, { type: "disconnect" }, 0);
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "closeLink" }]);
    expect(out.state.phase).toBe("closed");
    expect(out.state.link).toEqual({
      role: "game",
      status: "closed",
      detail: "local",
    });
    expect(out.state.account).toBe(state.account);
  });

  it("disconnect: refused from idle and closed", () => {
    for (const phase of ["idle", "closed"] as const) {
      const state: SessionState = { ...charPickState(), phase };
      const out = handleIntent(state, { type: "disconnect" }, 0);
      expect(out.result, phase).toEqual({ ok: false, reason: "phase" });
      expect(out.state).toBe(state);
      expect(out.effects).toEqual([]);
    }
  });
});
