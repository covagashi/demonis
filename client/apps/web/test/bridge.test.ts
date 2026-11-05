import { createFakeClock } from "@dc/game-core";
import type { WebSocketLike } from "@dc/net-web";
import { describe, expect, it } from "vitest";

import { createWebBridge } from "../src/bridge";
import { gatewayBase } from "../src/config";
import { createWebStore, STORE_PREFIX, type StorageLike } from "../src/store";
import { parseRange } from "../src/sw/resolve";
import {
  createWebWindowApi,
  FLASH_INTERVAL_MS,
  FLASH_PREFIX,
  sanitizeTitle,
} from "../src/windowApi";
import { resolveAssetFile } from "../vite/assets";
import { webCsp } from "../vite/csp";

function mapStorage(): StorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  return "ok";
}

describe("web store", () => {
  it("round-trips JSON under the pippop: prefix", async () => {
    const storage = mapStorage();
    const store = createWebStore(storage);
    expect(await store.get("settings")).toBeUndefined();
    await store.set("settings", { general: { language: "es" } });
    expect(storage.map.get(`${STORE_PREFIX}settings`)).toBe(
      '{"general":{"language":"es"}}',
    );
    expect(await store.get("settings")).toEqual({
      general: { language: "es" },
    });
  });

  it("rejects with invalidKey, notSerializable, tooLarge, corrupt", async () => {
    const storage = mapStorage();
    const store = createWebStore(storage);
    expect(await code(store.get("nope" as "settings"))).toBe("invalidKey");
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(await code(store.set("settings", cyclic))).toBe("notSerializable");
    expect(await code(store.set("settings", undefined))).toBe(
      "notSerializable",
    );
    expect(await code(store.set("ui.layout", "x".repeat(1_048_577)))).toBe(
      "tooLarge",
    );
    storage.map.set(`${STORE_PREFIX}heroes.roster`, "{roto");
    expect(await code(store.get("heroes.roster"))).toBe("corrupt");
    const full = createWebStore({
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    });
    expect(await code(full.set("settings", {}))).toBe("corrupt");
  });
});

describe("web window", () => {
  function host(focused: boolean) {
    let onFocus: (() => void) | null = null;
    const doc = {
      title: "Pippop",
      focused,
      hasFocus() {
        return this.focused;
      },
      addEventListener: (_t: "focus", cb: () => void) => {
        onFocus = cb;
      },
    };
    return { doc, focus: () => onFocus?.() };
  }

  it("sets a sanitized title", () => {
    const { doc } = host(true);
    const win = createWebWindowApi({
      doc,
      focusTarget: doc,
      clock: createFakeClock(0),
    });
    win.setTitle("Mully\u0007 - Pippop");
    expect(doc.title).toBe("Mully - Pippop");
    expect(sanitizeTitle("x".repeat(300))).toHaveLength(200);
    expect(win.isFocused()).toBe(true);
  });

  it("blinks the title while unfocused and stops on focus or off", () => {
    const { doc, focus } = host(false);
    const clock = createFakeClock(0);
    const win = createWebWindowApi({ doc, focusTarget: doc, clock });
    win.setTitle("Turno de Mully");
    win.flashFrame(true);
    expect(doc.title).toBe(`${FLASH_PREFIX}Turno de Mully`);
    clock.advance(FLASH_INTERVAL_MS);
    expect(doc.title).toBe("Turno de Mully");
    clock.advance(FLASH_INTERVAL_MS);
    expect(doc.title).toBe(`${FLASH_PREFIX}Turno de Mully`);
    doc.focused = true;
    focus();
    expect(doc.title).toBe("Turno de Mully");
    expect(clock.pending()).toBe(0);
    doc.focused = false;
    win.flashFrame(true);
    win.flashFrame(false);
    expect(doc.title).toBe("Turno de Mully");
    expect(clock.pending()).toBe(0);
  });

  it("asks before leaving only with a game open (sprint 39)", () => {
    const { doc } = host(true);
    let onLeave: ((e: BeforeUnloadEvent) => void) | null = null;
    const win = createWebWindowApi({
      doc,
      focusTarget: doc,
      clock: createFakeClock(0),
      leaveTarget: {
        addEventListener: (_t, cb) => {
          onLeave = cb;
        },
      },
    });
    let playing = false;
    win.guardLeave?.(() => playing);
    const leave = () => {
      const e = { prevented: false, returnValue: "" } as unknown as {
        prevented: boolean;
        returnValue: string;
        preventDefault(): void;
      };
      e.preventDefault = () => {
        e.prevented = true;
      };
      (onLeave as unknown as (e: unknown) => void)(e);
      return e;
    };
    expect(leave().prevented).toBe(false);
    playing = true;
    const asked = leave();
    expect(asked.prevented).toBe(true);
    expect(asked.returnValue).not.toBe("");
  });

  it("does not blink a focused tab", () => {
    const { doc } = host(true);
    const clock = createFakeClock(0);
    const win = createWebWindowApi({ doc, focusTarget: doc, clock });
    win.flashFrame(true);
    expect(doc.title).toBe("Pippop");
    expect(clock.pending()).toBe(0);
  });
});

describe("web bridge", () => {
  it("opens the login through the gateway and has no password store", async () => {
    const urls: string[] = [];
    const doc = {
      title: "",
      hasFocus: () => true,
      addEventListener: () => {},
    };
    const bridge = createWebBridge({
      gateway: "ws://127.0.0.1:8090",
      assetsBaseUrl: "/assets/",
      version: "1.0.0",
      storage: mapStorage(),
      doc,
      focusTarget: doc,
      clock: createFakeClock(0),
      createSocket: (url) => {
        urls.push(url);
        return {
          send() {},
          close() {},
          addEventListener() {},
        } satisfies WebSocketLike;
      },
    });
    void bridge.net
      .open("h1", { host: "127.0.0.1", port: 1135, role: "login" })
      .catch(() => {});
    expect(urls).toEqual(["ws://127.0.0.1:8090/login"]);
    bridge.net.close("h1");
    expect(await bridge.secrets.get("perfil-1")).toBeUndefined();
    expect(await code(bridge.secrets.set("perfil-1", "x"))).toBe("unavailable");
  });

  it("derives the gateway from the page origin when none is configured", () => {
    expect(
      gatewayBase({ gateway: "" }, { protocol: "https:", host: "pippop.shop" }),
    ).toBe("wss://pippop.shop");
    expect(
      gatewayBase(
        { gateway: "" },
        { protocol: "http:", host: "127.0.0.1:5175" },
      ),
    ).toBe("ws://127.0.0.1:5175");
    expect(
      gatewayBase(
        { gateway: "ws://127.0.0.1:8090" },
        { protocol: "http:", host: "x" },
      ),
    ).toBe("ws://127.0.0.1:8090");
  });
});

describe("csp", () => {
  it("build CSP is strict without inline scripts or eval", () => {
    const csp = webCsp({
      gateway: "",
      assetsBaseUrl: "/assets/",
      dev: false,
    });
    expect(csp).toBe(
      "default-src 'self'; img-src 'self' data:; script-src 'self'; worker-src 'self' blob:; media-src 'self'; connect-src 'self' data:",
    );
    expect(csp).not.toContain("unsafe");
  });

  it("adds absolute gateway and assets origins", () => {
    const csp = webCsp({
      gateway: "wss://pippop.shop",
      assetsBaseUrl: "https://cdn.pippop.shop/a/",
      dev: false,
    });
    expect(csp).toContain(
      "connect-src 'self' data: https://cdn.pippop.shop wss://pippop.shop",
    );
    expect(csp).toContain("img-src 'self' data: https://cdn.pippop.shop");
  });

  it("Turnstile (sprint 43) abre script, marco y conexión solo de Cloudflare, y solo con clave", () => {
    const cf = "https://challenges.cloudflare.com";
    const csp = webCsp({
      gateway: "",
      assetsBaseUrl: "/assets/",
      dev: false,
      turnstile: true,
    });
    expect(csp).toContain(`script-src 'self' ${cf}`);
    expect(csp).toContain(`connect-src 'self' data: ${cf}`);
    expect(csp).toContain(`frame-src ${cf}`);
    expect(csp).not.toContain("unsafe");
    const without = webCsp({
      gateway: "",
      assetsBaseUrl: "/assets/",
      dev: false,
    });
    expect(without).not.toContain("cloudflare");
    expect(without).not.toContain("frame-src");
  });
});

describe("dev assets server", () => {
  it("resolves files inside the root only", () => {
    const root = "/srv/a";
    expect(resolveAssetFile(root, "/assets/", "/assets/maps/1.json?v=2")).toBe(
      "/srv/a/maps/1.json",
    );
    for (const bad of [
      "/assets/../secret",
      "/assets/%2e%2e/secret",
      "/assets/a\\b",
      "/assets/c:x",
      "/assets/",
      "/other/x",
      "/assets/%E0%A4%A",
    ]) {
      expect(resolveAssetFile(root, "/assets/", bad)).toBeNull();
    }
  });

  it("parses byte ranges", () => {
    expect(parseRange("bytes=0-99", 1000)).toEqual([0, 99]);
    expect(parseRange("bytes=900-", 1000)).toEqual([900, 999]);
    expect(parseRange("bytes=-100", 1000)).toEqual([900, 999]);
    expect(parseRange("bytes=0-5000", 1000)).toEqual([0, 999]);
    expect(parseRange("bytes=1000-", 1000)).toBeNull();
    expect(parseRange("items=0-1", 1000)).toBeNull();
  });
});
