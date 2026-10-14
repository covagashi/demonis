import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { reduceLink } from "../../src/session/link";
import type { LinkEvent, SessionState } from "../../src/state/types";
import {
  deepFreeze,
  feed,
  LOGIN_OK,
  loginState,
  TICKET_AND_LIST,
} from "../helpers";

const ev = (over: Partial<LinkEvent>): LinkEvent => ({
  role: "login",
  status: "closed",
  expected: false,
  ...over,
});

describe("reduceLink", () => {
  it("reduceLink: closed after AYK on login is expected and keeps the phase", () => {
    const afterAyk = feed(reduce, loginState(), [
      ...LOGIN_OK,
      TICKET_AND_LIST[0],
    ]);
    const state = reduceLink(
      deepFreeze(afterAyk),
      ev({ detail: "remote", expected: true }),
      0,
    );
    expect(state.phase).toBe("serverPick");
    expect(state.link).toEqual({
      role: "login",
      status: "closed",
      detail: "remote",
    });
  });

  it("reduceLink: unexpected game close moves to closed and keeps lastError", () => {
    const inList = feed(reduce, loginState(), [
      ...LOGIN_OK,
      ...TICKET_AND_LIST,
      "AlEd",
    ]);
    const state = reduceLink(
      deepFreeze(inList),
      ev({ role: "game", detail: "remote", expected: false }),
      0,
    );
    expect(state.phase).toBe("closed");
    expect(state.link).toEqual({
      role: "game",
      status: "closed",
      detail: "remote",
    });
    expect(state.account?.lastError).toEqual({ code: "d" });
    expect(state.account?.characters).toHaveLength(1);
  });

  it("reduceLink: connecting and open set the link and clear the detail", () => {
    const base: SessionState = {
      ...loginState(),
      link: { role: null, status: "idle", detail: null },
    };
    const connecting = reduceLink(base, ev({ status: "connecting" }), 0);
    expect(connecting.link).toEqual({
      role: "login",
      status: "connecting",
      detail: null,
    });
    expect(connecting.phase).toBe("login");
    const open = reduceLink(connecting, ev({ status: "open" }), 0);
    expect(open.link).toEqual({ role: "login", status: "open", detail: null });
    const game = reduceLink(
      open,
      ev({ role: "game", status: "connecting" }),
      0,
    );
    expect(game.link.role).toBe("game");
  });

  it("reduceLink: error keeps the phase and stores the detail", () => {
    const state = reduceLink(
      loginState(),
      ev({ status: "error", detail: "ECONNREFUSED" }),
      0,
    );
    expect(state.phase).toBe("login");
    expect(state.link).toEqual({
      role: "login",
      status: "error",
      detail: "ECONNREFUSED",
    });
  });

  it("reduceLink: an expected close in any phase keeps the phase", () => {
    const state = reduceLink(
      loginState(),
      ev({ detail: "local", expected: true }),
      0,
    );
    expect(state.phase).toBe("login");
    expect(state.link.status).toBe("closed");
  });

  it("reduceLink: an unexpected close of an idle session stays idle", () => {
    const idle: SessionState = {
      ...loginState(),
      phase: "idle",
      account: null,
      link: { role: null, status: "idle", detail: null },
    };
    const state = reduceLink(idle, ev({ detail: "remote" }), 0);
    expect(state.phase).toBe("idle");
    expect(state.link.status).toBe("closed");
  });

  it("reduceLink: returns the same object when nothing changes", () => {
    const first = reduceLink(
      loginState(),
      ev({ status: "open", expected: false }),
      0,
    );
    const second = reduceLink(first, ev({ status: "open" }), 0);
    expect(second).toBe(first);
    const closed = reduceLink(
      first,
      ev({ detail: "local", expected: true }),
      0,
    );
    expect(reduceLink(closed, ev({ detail: "local", expected: true }), 0)).toBe(
      closed,
    );
  });
});
