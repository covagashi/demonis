import { describe, expect, it } from "vitest";

import { loadLang } from "../../src/renderer/session/lang";

/** Cargador falso: `files` por URL relativa a la base; lo demás responde 404. */
function fakeFetcher(files: Record<string, unknown>) {
  const asked: string[] = [];
  const fetcher = async (url: string): Promise<Response> => {
    asked.push(url);
    const body = files[url.replace("base/", "")];
    return body === undefined
      ? new Response("no", { status: 404 })
      : new Response(JSON.stringify(body));
  };
  return { fetcher, asked };
}

describe("loadLang", () => {
  it("lang loader falls back to fr family", async () => {
    const { fetcher, asked } = fakeFetcher({
      "lang/es/names.json": { a: "es" },
      "lang/fr/names.json": { a: "fr" },
      "lang/fr/items.json": { b: "fr" },
    });
    const warnings: string[] = [];
    const lang = await loadLang(
      "base/",
      "es",
      ["names", "items", "npc"],
      fetcher,
      (m) => warnings.push(m),
      {},
    );
    expect(lang.names).toEqual({ a: "es" });
    expect(lang.items).toEqual({ b: "fr" });
    expect(lang.npc).toBeUndefined();
    expect(asked).toContain("base/lang/fr/items.json");
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("lang/es/npc.json");
  });

  it("lang overrides replace lang keys", async () => {
    const { fetcher } = fakeFetcher({
      "lang/es/lang.json": { INFOS_1: "Tu as récupéré", KEEP: "igual" },
    });
    const lang = await loadLang("base/", "es", ["lang"], fetcher, () => {}, {
      INFOS_1: "Has recuperado",
    });
    expect(lang.lang).toEqual({ INFOS_1: "Has recuperado", KEEP: "igual" });
  });

  it("lang overrides: bundled es file replaces French texts by default", async () => {
    const { fetcher } = fakeFetcher({
      "lang/es/lang.json": { ERROR_265: "Cette action est impossible" },
    });
    const lang = await loadLang("base/", "es", ["lang"], fetcher, () => {});
    expect((lang.lang as Record<string, string>).ERROR_265).toBe(
      "Esta acción es imposible en tu estado actual.",
    );
  });
});
