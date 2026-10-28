import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseFailRule, type RunningServer, startServer } from "../src/serve";
import { tempDir } from "./support";

const running: RunningServer[] = [];
afterEach(async () => {
  while (running.length) await running.pop()?.close();
});

async function serve(extra: Partial<Parameters<typeof startServer>[0]> = {}) {
  const dir = await tempDir("serve");
  await mkdir(join(dir, "assets", "objects"), { recursive: true });
  await writeFile(join(dir, "assets", "objects", "f.bin"), "0123456789");
  await writeFile(join(dir, "assets", "channels.json"), "{}");
  const s = await startServer({ dir, port: 0, ...extra });
  running.push(s);
  return s;
}

describe("release serve", () => {
  it("serve honors Range", async () => {
    const s = await serve();
    const url = `${s.url}/assets/objects/f.bin`;
    const full = await fetch(url);
    expect(full.status).toBe(200);
    expect(await full.text()).toBe("0123456789");
    const open = await fetch(url, { headers: { range: "bytes=4-" } });
    expect(open.status).toBe(206);
    expect(open.headers.get("content-range")).toBe("bytes 4-9/10");
    expect(await open.text()).toBe("456789");
    const closed = await fetch(url, { headers: { range: "bytes=2-4" } });
    expect(await closed.text()).toBe("234");
    const suffix = await fetch(url, { headers: { range: "bytes=-3" } });
    expect(await suffix.text()).toBe("789");
    const bad = await fetch(url, { headers: { range: "bytes=50-" } });
    expect(bad.status).toBe(416);
    const head = await fetch(url, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.headers.get("content-length")).toBe("10");
    expect((await fetch(`${s.url}/../etc/passwd`)).status).toBe(404);
    expect((await fetch(`${s.url}/%2e%2e/%2e%2e/etc/passwd`)).status).toBe(404);
  });

  it("serve injects failures n times", async () => {
    const s = await serve({
      fail: [parseFailRule("*/objects/*:2"), parseFailRule("*channels*:1:cut")],
    });
    const url = `${s.url}/assets/objects/f.bin`;
    expect((await fetch(url)).status).toBe(500);
    expect((await fetch(url)).status).toBe(500);
    const ok = await fetch(url);
    expect(ok.status).toBe(200);
    expect(await ok.text()).toBe("0123456789");
    // Corte a mitad: la primera petición a channels.json no completa el cuerpo (2 bytes anunciados, 1 enviado).
    await expect(
      fetch(`${s.url}/assets/channels.json`).then((r) => r.text()),
    ).rejects.toThrow();
    const second = await fetch(`${s.url}/assets/channels.json`);
    expect(await second.text()).toBe("{}");
    expect(parseFailRule("a:b/c:3:cut")).toEqual({
      pattern: "a:b/c",
      times: 3,
      mode: "cut",
    });
    expect(() => parseFailRule("sin-numero")).toThrow();
  });

  it("serve counts requests per path", async () => {
    const s = await serve();
    await fetch(`${s.url}/assets/objects/f.bin`);
    await fetch(`${s.url}/assets/objects/f.bin`, { method: "HEAD" });
    await fetch(`${s.url}/assets/channels.json`);
    await fetch(`${s.url}/falta`);
    const stats = (await (await fetch(`${s.url}/_stats`)).json()) as Record<
      string,
      number
    >;
    expect(stats).toEqual({
      "/assets/channels.json": 1,
      "/assets/objects/f.bin": 2,
      "/falta": 1,
    });
    expect(s.stats()["/assets/objects/f.bin"]).toBe(2);
  });

  it("serve counts resumed requests under range:<path>", async () => {
    const s = await serve();
    await fetch(`${s.url}/assets/objects/f.bin`);
    await fetch(`${s.url}/assets/objects/f.bin`, {
      headers: { range: "bytes=1-" },
    });
    expect(s.stats()["/assets/objects/f.bin"]).toBe(2);
    expect(s.stats()["range:/assets/objects/f.bin"]).toBe(1);
  });
});
