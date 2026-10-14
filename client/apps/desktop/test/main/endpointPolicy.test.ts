import { createFakeClock, type Endpoint } from "@dc/game-core";
import { describe, expect, it } from "vitest";

import {
  createEndpointPolicy,
  createOpenPolicy,
} from "../../src/main/endpointPolicy";

const login = (host: string, port: number): Endpoint => ({
  host,
  port,
  role: "login",
});
const game = (host: string, port: number): Endpoint => ({
  host,
  port,
  role: "game",
});

function setup(gameEndpoints: Array<{ host: string; port: number }> = []) {
  const clock = createFakeClock(1_000);
  const policy = createEndpointPolicy({
    loginEndpoints: [{ host: "127.0.0.1", port: 1135 }],
    gameEndpoints,
    clock,
  });
  return { clock, policy };
}

describe("endpoint policy", () => {
  it("policy allows the configured login endpoint only", () => {
    const { policy } = setup();
    expect(policy.allows("h1", login("127.0.0.1", 1135))).toBe(true);
    expect(policy.allows("h1", login("127.0.0.1", 1136))).toBe(false);
    expect(policy.allows("h1", login("example.org", 1135))).toBe(false);
    // Un login no se abre a un destino que solo está permitido para game.
    const withGame = setup([{ host: "127.0.0.1", port: 15555 }]);
    expect(withGame.policy.allows("h1", login("127.0.0.1", 15555))).toBe(false);
    expect(withGame.policy.allows("h1", game("127.0.0.1", 15555))).toBe(true);
    // El host se compara sin distinguir mayúsculas.
    const upper = createEndpointPolicy({
      loginEndpoints: [{ host: "Login.Example.org", port: 1135 }],
      gameEndpoints: [],
      clock: createFakeClock(0),
    });
    expect(upper.allows("h1", login("login.example.ORG", 1135))).toBe(true);
  });

  it("policy allows a game endpoint announced by AYK on the same session", () => {
    const { policy } = setup();
    expect(policy.allows("h1", game("127.0.0.1", 15555))).toBe(false);
    policy.observe("h1", "login", "AYK127.0.0.1:15555;17");
    expect(policy.allows("h1", game("127.0.0.1", 15555))).toBe(true);
    expect(policy.allows("h1", game("127.0.0.1", 15556))).toBe(false);
    // Solo vale la última línea AYK.
    policy.observe("h1", "login", "AYK127.0.0.1:15600;17");
    expect(policy.allows("h1", game("127.0.0.1", 15555))).toBe(false);
    expect(policy.allows("h1", game("127.0.0.1", 15600))).toBe(true);
  });

  it("policy forgets an AYK announcement after 120 s", () => {
    const { clock, policy } = setup();
    policy.observe("h1", "login", "AYK127.0.0.1:15555;17");
    clock.advance(119_999);
    expect(policy.allows("h1", game("127.0.0.1", 15555))).toBe(true);
    clock.advance(2);
    expect(policy.allows("h1", game("127.0.0.1", 15555))).toBe(false);
  });

  it("policy ignores AYK seen on another session", () => {
    const { policy } = setup();
    policy.observe("h2", "login", "AYK127.0.0.1:15555;17");
    expect(policy.allows("h1", game("127.0.0.1", 15555))).toBe(false);
    expect(policy.allows("h2", game("127.0.0.1", 15555))).toBe(true);
  });

  it("policy only reads AYK from login links and ignores malformed ones", () => {
    const { policy } = setup();
    policy.observe("h1", "game", "AYK127.0.0.1:15555;17");
    policy.observe("h1", "login", "AYK127.0.0.1:99999;17");
    policy.observe("h1", "login", "AYK127.0.0.1:0;17");
    policy.observe("h1", "login", "AYK127.0.0.1:15555");
    policy.observe("h1", "login", "AYEx127.0.0.1:15555;17");
    policy.observe("h1", "login", "HCabcdefghijklmnopqrstuvwxyzabcdef");
    expect(policy.allows("h1", game("127.0.0.1", 15555))).toBe(false);
    expect(policy.allows("h1", game("127.0.0.1", 99999))).toBe(false);
  });

  it("open policy allows everything", () => {
    const policy = createOpenPolicy();
    expect(policy.allows("h1", login("anywhere.example", 1))).toBe(true);
    expect(policy.allows("h1", game("anywhere.example", 2))).toBe(true);
    policy.observe("h1", "login", "AYK1.2.3.4:5;6");
  });
});
