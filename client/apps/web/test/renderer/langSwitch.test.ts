import { EMPTY_LANG, type LangData } from "@dc/game-core";
import { describe, expect, it, vi } from "vitest";

import { createLangSwitcher } from "../../src/renderer/session/langSwitch";

const es = { ...EMPTY_LANG } as LangData;
const fr = { ...EMPTY_LANG } as LangData;

describe("createLangSwitcher", () => {
  it("language switch reloads LangData and hands it to every session", async () => {
    const setLang = vi.fn();
    const load = vi.fn(async () => fr);
    const switcher = createLangSwitcher({
      language: "es",
      lang: es,
      load,
      sessions: () => [{ setLang }, { setLang }],
    });
    const changed = vi.fn();
    switcher.subscribe(changed);
    await switcher.switchTo("es");
    expect(load).not.toHaveBeenCalled();
    await switcher.switchTo("fr");
    expect(load).toHaveBeenCalledWith("fr");
    expect(switcher.current()).toBe(fr);
    expect(setLang).toHaveBeenCalledTimes(2);
    expect(setLang).toHaveBeenCalledWith(fr);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("language switch keeps only the last answer and survives a failed load", async () => {
    let release: (l: LangData) => void = () => {};
    const load = vi.fn(
      (language: string) =>
        new Promise<LangData>((resolve, reject) => {
          if (language === "fr") release = resolve;
          else if (language === "xx") reject(new Error("404"));
          else resolve(es);
        }),
    );
    const warn = vi.fn();
    const switcher = createLangSwitcher({
      language: "es",
      lang: es,
      load,
      sessions: () => [],
      warn,
    });
    const slow = switcher.switchTo("fr");
    await switcher.switchTo("xx");
    expect(warn).toHaveBeenCalled();
    release(fr);
    await slow;
    // «fr» llegó tarde: ya se había pedido otro idioma.
    expect(switcher.current()).toBe(es);
  });
});
