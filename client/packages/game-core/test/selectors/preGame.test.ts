import { describe, expect, it } from "vitest";

import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import {
  selectCharacterList,
  selectLoginError,
  selectServerList,
} from "../../src/selectors/preGame";
import type { SessionState } from "../../src/state/types";
import {
  charPickState,
  feed,
  LOGIN_OK,
  loginState,
  serverPickState,
} from "../helpers";

const LANG: LangData = { servers: { SR: { "2": { n: "Demonis" } } } };

describe("selectServerList", () => {
  it("selectServerList: names from SR and fallback", () => {
    const state = feed(reduce, loginState(), [
      "AH1;0;110;1|2;1;110;1|3;2;110;0",
      "AxK86400000|2,1",
    ]);
    expect(selectServerList(state, LANG)).toEqual([
      {
        id: 2,
        name: "Demonis",
        state: "online",
        canEnter: true,
        characters: 1,
      },
      {
        id: 1,
        name: "Servidor 1",
        state: "offline",
        canEnter: true,
        characters: 0,
      },
      {
        id: 3,
        name: "Servidor 3",
        state: "starting",
        canEnter: false,
        characters: 0,
      },
    ]);
  });

  it("selectServerList: sorts by characters then name and survives empty state", () => {
    const state = feed(reduce, loginState(), [
      "AH5;1;110;1|4;1;110;1|6;1;110;1",
      "AxK0|6,2",
    ]);
    expect(selectServerList(state, {}).map((s) => s.id)).toEqual([6, 4, 5]);
    expect(selectServerList(loginState(), {})).toEqual([]);
    expect(selectServerList({ ...loginState(), account: null }, {})).toEqual(
      [],
    );
  });
});

describe("selectCharacterList", () => {
  it("selectCharacterList: maps colors and accessories to numbers", () => {
    const state = feed(reduce, serverPickState(), [
      "AYK127.0.0.1:15555;17",
      "HG",
      "ATK0",
      "AV0",
      "ALK0|2|38;Dcuno;12;80;ff0000;-1;1a2b3c;7d1,,5,,2;0;2;0|39;Muerto;3;81;-1;-1;-1;,,,,;0;2;1",
    ]);
    expect(selectCharacterList(state)).toEqual([
      {
        id: 38,
        name: "Dcuno",
        level: 12,
        gfx: 80,
        colors: [0xff0000, null, 0x1a2b3c],
        accessories: [0x7d1, 0, 5, 0, 2],
        merchant: false,
        serverId: 2,
        dead: false,
      },
      {
        id: 39,
        name: "Muerto",
        level: 3,
        gfx: 81,
        colors: [null, null, null],
        accessories: [0, 0, 0, 0, 0],
        merchant: false,
        serverId: 2,
        dead: true,
      },
    ]);
  });

  it("selectCharacterList: empty before ALK", () => {
    expect(selectCharacterList(loginState())).toEqual([]);
    expect(selectCharacterList(charPickState()).length).toBe(1);
  });
});

describe("selectLoginError", () => {
  const withLine = (line: string): SessionState =>
    feed(reduce, loginState(), [line]);

  it("selectLoginError: maps AlEk with days hours minutes", () => {
    expect(selectLoginError(withLine("AlEk2|3|45"))).toEqual({
      code: "k",
      i18nKey: "login.error.bannedTemp",
      params: { days: 2, hours: 3, minutes: 45 },
    });
  });

  it("selectLoginError: maps every code of the table", () => {
    const cases: Array<[string, string, Record<string, string | number>]> = [
      ["AlEf", "login.error.badCredentials", {}],
      ["AlEv1.43.8", "login.error.badVersion", { version: "1.43.8" }],
      ["AlEb", "login.error.banned", {}],
      ["AlEd", "login.error.justDisconnected", {}],
      ["AlEr", "login.error.nicknameRequired", {}],
      ["AlEs", "login.error.nicknameTaken", {}],
      ["AlEz", "login.error.connection", { code: "z" }],
    ];
    for (const [line, i18nKey, params] of cases) {
      expect(selectLoginError(withLine(line)), line).toEqual({
        code: line.charAt(3),
        i18nKey,
        params,
      });
    }
  });

  it("selectLoginError: null without error", () => {
    expect(selectLoginError(loginState())).toBeNull();
    expect(selectLoginError(feed(reduce, loginState(), LOGIN_OK))).toBeNull();
  });
});
