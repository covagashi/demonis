import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { javaArgs, type PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { sha256 } from "../util/hash";
import { stableStringifyPretty } from "../util/json";
import { unzip } from "../util/zip";

const FFDEC_VERSION = "26.2.1";
const FFDEC_URL = `https://github.com/jindrapetrik/jpexs-decompiler/releases/download/version${FFDEC_VERSION}/ffdec_${FFDEC_VERSION}.zip`;

interface VendorLock {
  ffdec?: { version: string; sha256: string };
}

function readLock(lockPath: string): VendorLock {
  try {
    return JSON.parse(fs.readFileSync(lockPath, "utf8")) as VendorLock;
  } catch {
    return {};
  }
}

function run(
  cmd: string,
  args: string[],
  opts: { cwd?: string; shell?: boolean } = {},
): void {
  const r = spawnSync(cmd, args, {
    cwd: opts.cwd,
    shell: opts.shell ?? false,
    encoding: "utf8",
  });
  const stderr = (r.stderr ?? "")
    .split(/\r?\n/)
    .filter(
      (l) => l.length > 0 && !/Warning: Module .* already loaded/.test(l),
    );
  if (r.error) throw r.error;
  if (r.status !== 0) {
    throw new Error(
      `${cmd} ${args.join(" ")} -> código ${r.status}: ${stderr.join("\n").slice(0, 500)}`,
    );
  }
  for (const line of stderr) console.error(line);
}

/** ffdec_26.2.1.zip descomprime con todo en la raíz o bajo un solo prefijo. */
function stripTopPrefix(names: string[]): string {
  const jar = names.find((n) => n.endsWith("ffdec.jar"));
  if (!jar) throw new Error("zip de ffdec sin ffdec.jar");
  const idx = jar.lastIndexOf("/");
  return idx < 0 ? "" : jar.slice(0, idx + 1);
}

async function ensureFfdec(paths: PipelinePaths): Promise<string> {
  const ffdecDir = path.join(paths.vendor, "ffdec");
  const jarPath = path.join(ffdecDir, "ffdec.jar");
  const lock = readLock(paths.vendorLock);
  if (fs.existsSync(jarPath)) {
    console.log(`ffdec ${FFDEC_VERSION}: ya instalado`);
    return jarPath;
  }
  console.log(`ffdec ${FFDEC_VERSION}: descargando ${FFDEC_URL}`);
  const res = await fetch(FFDEC_URL);
  if (!res.ok) {
    throw new Error(`descarga de ffdec falló: HTTP ${res.status}`);
  }
  const zip = Buffer.from(await res.arrayBuffer());
  const digest = sha256(zip);
  if (lock.ffdec && lock.ffdec.sha256 !== digest) {
    throw new Error(
      `sha256 de ffdec distinto al de vendor.lock.json: ${digest} != ${lock.ffdec.sha256}`,
    );
  }
  const entries = unzip(zip);
  const prefix = stripTopPrefix(entries.map((e) => e.name));
  ensureDir(ffdecDir);
  for (const e of entries) {
    const rel = e.name.startsWith(prefix)
      ? e.name.slice(prefix.length)
      : e.name;
    if (!rel || rel.endsWith("/")) continue;
    const dest = path.join(ffdecDir, ...rel.split("/"));
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, e.data);
  }
  if (!fs.existsSync(jarPath)) {
    throw new Error("ffdec.jar no quedó en tools/pipeline/vendor/ffdec/");
  }
  ensureDir(path.dirname(paths.vendorLock));
  fs.writeFileSync(
    paths.vendorLock,
    stableStringifyPretty({
      ffdec: { version: FFDEC_VERSION, sha256: digest },
    }),
  );
  console.log(`ffdec ${FFDEC_VERSION}: instalado (sha256 ${digest})`);
  return jarPath;
}

export async function stageVendor(paths: PipelinePaths): Promise<number> {
  const jarPath = await ensureFfdec(paths);
  run("java", javaArgs(["-jar", jarPath, "--help"]));
  console.log("ffdec --help: código 0");

  const composerLock = path.join(paths.php, "composer.lock");
  const composerJson = path.join(paths.php, "composer.json");
  if (!fs.existsSync(composerJson) && !fs.existsSync(composerLock)) {
    run("composer", ["require", "arakne/swf:0.5.3"], {
      cwd: paths.php,
      shell: true,
    });
  } else {
    run("composer", ["install"], { cwd: paths.php, shell: true });
  }
  console.log("composer: arakne/swf instalado en tools/pipeline/php/vendor");

  const loaderSwf = path.join(paths.rc, "loader.swf");
  if (!fs.existsSync(loaderSwf)) {
    throw new Error(`RC no encontrado: ${paths.rc}; define DC_RC`);
  }
  const loaderOut = path.join(paths.cache, "loader_as");
  console.log("regenerando descompilado del loader (LOADER_AS)...");
  run(
    "java",
    javaArgs(["-jar", jarPath, "-export", "script", loaderOut, loaderSwf]),
  );
  console.log(`LOADER_AS en ${loaderOut}`);
  return 0;
}
