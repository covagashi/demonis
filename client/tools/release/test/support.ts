import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  manifestVersion,
  sha1OfString,
  stableStringify,
} from "../src/manifest";

export async function tempDir(name: string): Promise<string> {
  return mkdtemp(join(tmpdir(), `dc-release-${name}-`));
}

async function put(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

/** Crea un `assets-out` sintético con su `manifest.json` y devuelve el manifiesto. */
export async function makeAssets(
  dir: string,
  files: Record<string, string>,
  extra: { pipelineVersion?: string; junk?: Record<string, string> } = {},
): Promise<{ version: string; files: Record<string, string> }> {
  const map: Record<string, string> = {};
  for (const [path, content] of Object.entries(files)) {
    await put(join(dir, path), content);
    map[path] = sha1OfString(content);
  }
  for (const [path, content] of Object.entries(extra.junk ?? {}))
    await put(join(dir, path), content);
  const manifest = {
    files: map,
    pipelineVersion: extra.pipelineVersion ?? "1.2.0",
    scales: [1],
    sources: {},
    version: manifestVersion(map),
  };
  await writeFile(join(dir, "manifest.json"), stableStringify(manifest));
  return manifest;
}

/** Carpeta `dist` sintética con `latest-linux.yml` y ficheros falsos. */
export async function makeDist(
  dir: string,
  version: string,
  platform: "linux" | "win" | "mac" = "linux",
): Promise<string[]> {
  const names: Record<string, string[]> = {
    linux: [
      `Demonis-${version}-x86_64.AppImage`,
      `demonis_${version}_amd64.deb`,
    ],
    win: [
      `Demonis-Setup-${version}.exe`,
      `Demonis-Setup-${version}.exe.blockmap`,
    ],
    mac: [
      `Demonis-${version}-mac-x64.zip`,
      `Demonis-${version}-mac-x64.zip.blockmap`,
      `Demonis-${version}-x64.dmg`,
      `Demonis-${version}-arm64.dmg`,
    ],
  };
  const list = names[platform] as string[];
  for (const name of list) await put(join(dir, name), `falso ${name}`);
  const yml =
    platform === "linux"
      ? "latest-linux.yml"
      : platform === "win"
        ? "latest.yml"
        : "latest-mac.yml";
  await put(
    join(dir, yml),
    `version: ${version}\nfiles:\n  - url: ${list[0]}\n    sha512: abc\n    size: 10\npath: ${list[0]}\n`,
  );
  await put(join(dir, "builder-debug.yml"), "x: 1\n");
  await put(join(dir, "linux-unpacked", "demonis"), "binario");
  return [...list, yml];
}
