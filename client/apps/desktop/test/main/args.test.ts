import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { ArgsError, parseArgs, resolveUserPath } from "../../src/main/args";

describe("args", () => {
  it("args parse login, game, replay and speed", () => {
    const parsed = parseArgs([
      "electron.exe",
      "out/main/index.js",
      "--no-sandbox",
      "--login-endpoint=login.example.org:1135",
      "--login-endpoint=127.0.0.1:2000",
      "--game-endpoint=127.0.0.1:15555",
      "--game-endpoint=game.example.org:15556",
      "--replay=fixtures/golden/login/ok.jsonl",
      "--replay-speed=2.5",
      "--assets=C:\\assets",
      "--dc-user-data=C:\\tmp\\dc",
    ]);
    expect(parsed).toEqual({
      loginEndpoints: [
        { host: "login.example.org", port: 1135 },
        { host: "127.0.0.1", port: 2000 },
      ],
      gameEndpoints: [
        { host: "127.0.0.1", port: 15555 },
        { host: "game.example.org", port: 15556 },
      ],
      replay: "fixtures/golden/login/ok.jsonl",
      replaySpeed: 2.5,
      replayInteractive: false,
      assets: "C:\\assets",
      userData: "C:\\tmp\\dc",
      updateBaseUrl: null,
    });
  });

  it("args default to the local login and no game endpoint", () => {
    expect(parseArgs(["electron", "main.js"])).toEqual({
      loginEndpoints: [{ host: "127.0.0.1", port: 1135 }],
      gameEndpoints: [],
      replay: null,
      replaySpeed: 1,
      replayInteractive: false,
      assets: null,
      userData: null,
      updateBaseUrl: null,
    });
  });

  it("args: --update-base-url accepts https and local http only", () => {
    expect(
      parseArgs(["--update-base-url=http://127.0.0.1:8080/"]).updateBaseUrl,
    ).toBe("http://127.0.0.1:8080");
    expect(
      parseArgs(["--update-base-url", "https://cdn.example.org/d"])
        .updateBaseUrl,
    ).toBe("https://cdn.example.org/d");
    expect(() => parseArgs(["--update-base-url=http://example.org"])).toThrow(
      ArgsError,
    );
    expect(() => parseArgs(["--update-base-url="])).toThrow(ArgsError);
  });

  it("args: --replay-interactive turns on the UI-driven replay", () => {
    const parsed = parseArgs([
      "--replay",
      "fixtures/scenarios/ui-pregame.jsonl",
      "--replay-interactive",
    ]);
    expect(parsed.replay).toBe("fixtures/scenarios/ui-pregame.jsonl");
    expect(parsed.replayInteractive).toBe(true);
  });

  it("args: --update-base-url takes a value", () => {
    expect(
      parseArgs(["--update-base-url=http://127.0.0.1:9"]).updateBaseUrl,
    ).toBe("http://127.0.0.1:9");
    expect(
      parseArgs(["--update-base-url", "http://localhost:1"]).updateBaseUrl,
    ).toBe("http://localhost:1");
  });

  it("args accept values separated by a space", () => {
    const parsed = parseArgs([
      "--replay",
      "fixtures/scenarios/map-7411.jsonl",
      "--assets",
      "C:\\assets",
      "--replay-speed",
      "0",
    ]);
    expect(parsed.replay).toBe("fixtures/scenarios/map-7411.jsonl");
    expect(parsed.assets).toBe("C:\\assets");
    expect(parsed.replaySpeed).toBe(0);
    // Sin valor (el siguiente es otra bandera) sigue siendo un error.
    expect(() => parseArgs(["--replay", "--replay-speed=0"])).toThrow(
      ArgsError,
    );
    expect(() => parseArgs(["--assets"])).toThrow(ArgsError);
  });

  it("args resolve relative paths from the directory of the invocation", () => {
    // `pnpm dev` ejecuta Electron en apps/desktop; INIT_CWD es donde se escribió la orden.
    expect(
      resolveUserPath(
        "fixtures/x.jsonl",
        { INIT_CWD: resolve("repo") },
        resolve("repo/apps/desktop"),
      ),
    ).toBe(resolve("repo", "fixtures", "x.jsonl"));
    expect(
      resolveUserPath("fixtures/x.jsonl", {}, resolve("repo/apps/desktop")),
    ).toBe(resolve("repo", "apps", "desktop", "fixtures", "x.jsonl"));
    expect(
      resolveUserPath(resolve("abs", "x.jsonl"), { INIT_CWD: resolve("repo") }),
    ).toBe(resolve("abs", "x.jsonl"));
  });

  it("args accept speed 0", () => {
    expect(parseArgs(["--replay-speed=0"]).replaySpeed).toBe(0);
  });

  it("args reject malformed values", () => {
    for (const bad of [
      "--login-endpoint=localhost",
      "--login-endpoint=localhost:",
      "--login-endpoint=:1135",
      "--login-endpoint=localhost:0",
      "--login-endpoint=localhost:65536",
      "--login-endpoint=local host:1135",
      "--game-endpoint=a:b",
      "--game-endpoint=::1:15555",
      "--replay-speed=fast",
      "--replay-speed=-1",
      "--replay-speed=",
      "--replay=",
      "--dc-user-data",
    ]) {
      expect(() => parseArgs([bad]), bad).toThrow(ArgsError);
    }
  });
});
