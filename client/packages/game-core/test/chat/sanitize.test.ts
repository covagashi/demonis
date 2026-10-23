import { describe, expect, it } from "vitest";

import { sanitizeServerHtml } from "../../src/chat/sanitize";

describe("sanitizeServerHtml", () => {
  it("sanitizes cs html to safe spans", () => {
    const parts = sanitizeServerHtml(
      "<font color='#B9121B'><b>Aviso:</b> hola<br>fin</font>",
    );
    expect(parts).toEqual([
      { t: "text", v: "Aviso:", color: "#B9121B", bold: true },
      { t: "text", v: " hola\nfin", color: "#B9121B" },
    ]);
    // Lo ajeno sale como texto, nunca como etiqueta ni atributo.
    const evil = sanitizeServerHtml(
      "<script>alert(1)</script><img src=x onerror=y><font color='red;x'>z</font>",
    );
    const joined = evil.map((p) => (p.t === "text" ? p.v : "")).join("");
    expect(joined).toBe("alert(1)z");
    for (const p of evil) expect(p.t === "text" && p.color).toBeFalsy();
  });
});
