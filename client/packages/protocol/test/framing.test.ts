import { describe, expect, it } from "vitest";

import {
  createClientLineDecoder,
  createServerLineDecoder,
  encodeClientLine,
  isPolicyLine,
} from "../src/framing";

const bytes = (text: string) => new TextEncoder().encode(text);

// Politicas reales: login/LoginClient.java:20-25 (con \n internos) y game/GameClient.java:98-103.
const LOGIN_POLICY =
  '<?xml version="1.0" encoding="UTF-8"?><cross-domain-policy><site-control permitted-cross-domain-policies="all"/>\n<allow-access-from domain="*" to-ports="*" secure="false"/>\n<allow-http-request-headers-from domain="*" headers="*" secure="false"/></cross-domain-policy>';
const GAME_POLICY =
  '<?xml version="1.0" encoding="UTF-8"?><cross-domain-policy><site-control permitted-cross-domain-policies="all"/><allow-access-from domain="*" to-ports="*" secure="false"/><allow-http-request-headers-from domain="*" headers="*" secure="false"/></cross-domain-policy>';

describe("framing", () => {
  it("server decoder splits several messages in one chunk", () => {
    const d = createServerLineDecoder();
    expect(d.push(bytes("HG\0ATK0\0AV0\0"))).toEqual(["HG", "ATK0", "AV0"]);
  });

  it("server decoder joins a message split across chunks", () => {
    const d = createServerLineDecoder();
    expect(d.push(bytes("GDM|10298|08"))).toEqual([]);
    expect(d.push(bytes("02221745|3a04"))).toEqual([]);
    expect(d.push(bytes("5c\0GDK\0GD"))).toEqual([
      "GDM|10298|0802221745|3a045c",
      "GDK",
    ]);
    expect(d.push(bytes("K\0"))).toEqual(["GDK"]);
  });

  it("server decoder keeps a multibyte char split across chunks intact", () => {
    const full = bytes("cMK|0|Ana|añadir\0"); // ñ = C3 B1
    const cut = full.indexOf(0xc3) + 1; // entre los dos bytes de la enie
    const d = createServerLineDecoder();
    expect(d.push(full.subarray(0, cut))).toEqual([]);
    const lines = d.push(full.subarray(cut));
    expect(lines).toEqual(["cMK|0|Ana|añadir"]);
    expect(lines[0]).not.toContain("�");
  });

  it("server decoder skips empty messages from inner nulls", () => {
    const d = createServerLineDecoder();
    expect(d.push(bytes("GM|+a\0GM|+b\0\0"))).toEqual(["GM|+a", "GM|+b"]);
  });

  it("server decoder reset drops the pending bytes", () => {
    const d = createServerLineDecoder();
    d.push(bytes("parcial"));
    d.reset();
    expect(d.push(bytes("HG\0"))).toEqual(["HG"]);
  });

  it("client encoder appends newline and null", () => {
    expect([...encodeClientLine("Af")]).toEqual([0x41, 0x66, 0x0a, 0x00]);
  });

  it("client encoder rejects a null inside the line", () => {
    expect(() => encodeClientLine("a\0b")).toThrow(RangeError);
  });

  it("client encoder keeps an inner newline", () => {
    const encoded = encodeClientLine("dctest1\n#1abc");
    expect([...encoded]).toEqual([
      ...bytes("dctest1"),
      0x0a,
      ...bytes("#1abc"),
      0x0a,
      0x00,
    ]);
    // Ida y vuelta: el decoder C->S devuelve las dos lineas que ve el login.
    expect(createClientLineDecoder().push(encoded)).toEqual([
      "dctest1",
      "#1abc",
    ]);
  });

  it("client decoder handles frames split across chunks and the policy request", () => {
    const d = createClientLineDecoder();
    expect(d.push(bytes("acct\n#1HA"))).toEqual([]);
    expect(d.push(bytes("SH\n\0<policy-file-request/>\0AB\n\0"))).toEqual([
      "acct",
      "#1HASH",
      "<policy-file-request/>",
      "AB",
    ]);
  });

  it("isPolicyLine detects the login and game policies", () => {
    expect(isPolicyLine(LOGIN_POLICY)).toBe(true);
    expect(isPolicyLine(GAME_POLICY)).toBe(true);
    expect(isPolicyLine("<cross-domain-policy></cross-domain-policy>")).toBe(
      true,
    );
    expect(isPolicyLine("HCabcdefghijklmnopqrstuvwxyzabcdef")).toBe(false);
    expect(isPolicyLine("")).toBe(false);
  });
});
