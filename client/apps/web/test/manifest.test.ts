import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(
  readFileSync(path.join(web, "public/manifest.webmanifest"), "utf8"),
) as Record<string, unknown> & {
  icons: Array<{ src: string; sizes: string; type: string; purpose: string }>;
};

describe("manifest.webmanifest (sprint 55, T7)", () => {
  it("tiene los campos de la aplicación instalable", () => {
    expect(manifest).toMatchObject({
      name: "Pippop",
      short_name: "Pippop",
      lang: "es",
      start_url: "/",
      scope: "/",
      display: "fullscreen",
      display_override: ["fullscreen", "standalone"],
      orientation: "landscape",
      background_color: "#282620",
      theme_color: "#282620",
    });
  });

  it("declara los iconos 192, 512 y 512 maskable, y los ficheros existen", () => {
    const find = (sizes: string, purpose: string) =>
      manifest.icons.find((i) => i.sizes === sizes && i.purpose === purpose);
    for (const icon of [
      find("192x192", "any"),
      find("512x512", "any"),
      find("512x512", "maskable"),
    ]) {
      expect(icon?.type).toBe("image/png");
      expect(existsSync(path.join(web, "public", icon?.src ?? "x"))).toBe(true);
    }
    expect(
      existsSync(path.join(web, "public/icons/apple-touch-icon.png")),
    ).toBe(true);
  });

  it("index.html lo enlaza con las metas de la app instalada", () => {
    const html = readFileSync(path.join(web, "index.html"), "utf8");
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('name="theme-color"');
    expect(html).toContain('name="apple-mobile-web-app-capable"');
    expect(html).toContain('name="mobile-web-app-capable"');
    expect(html).toContain('content="black-translucent"');
    expect(html).toContain('rel="apple-touch-icon"');
  });
});
