/**
 * CLI del oraculo (sprint 01): `record`, `cut`, `lint`, `flash-config`,
 * `probe-gd` e `index`. Uso:
 *   pnpm --filter @dc/oracle-proxy start <comando> [opciones]
 */
import { existsSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { cutFixture } from "./cut";
import { flashConfig } from "./flashconfig";
import { writeIndex } from "./indexer";
import { lintPaths } from "./lint";
import { DEFAULTS, type Endpoint, parseHostPort } from "./proxy";
import { startRecording } from "./record";

const SRC_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SRC_DIR, "..", "..", "..");
const FIXTURES = join(REPO_ROOT, "fixtures");
const FLASH_CONFIG_DEFAULT = join(
  REPO_ROOT,
  "..",
  "Demonis",
  "03-retro",
  "resources",
  "app",
  "retroclient",
  "config.json",
);

interface Args {
  _: string[];
  flags: Map<string, string | true>;
}

function parseArgs(argv: string[]): Args {
  const out: Args = { _: [], flags: new Map() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === undefined) continue;
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      if (eq !== -1) {
        out.flags.set(a.slice(2, eq), a.slice(eq + 1));
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          out.flags.set(a.slice(2), next);
          i += 1;
        } else {
          out.flags.set(a.slice(2), true);
        }
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

const flag = (args: Args, name: string): string | undefined => {
  const v = args.flags.get(name);
  return typeof v === "string" ? v : undefined;
};

const has = (args: Args, name: string): boolean => args.flags.has(name);

/** Resuelve rutas relativas: primero contra cwd; si no existe, contra la raiz del repo. */
function resolvePath(p: string): string {
  if (isAbsolute(p)) return p;
  const fromCwd = resolve(process.cwd(), p);
  if (existsSync(fromCwd)) return fromCwd;
  return resolve(REPO_ROOT, p);
}

function timestamp(d = new Date()): string {
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

const endpoint = (args: Args, name: string, def: Endpoint): Endpoint => {
  const v = flag(args, name);
  return v === undefined ? def : parseHostPort(v);
};

const USAGE = `uso: oracle-proxy <comando> [opciones]
  record --name <captura> [--login-listen h:p] [--game-listen h:p] [--login-target h:p] [--game-target h:p] [--secrets a,b]
  cut <raw.jsonl> (--session s | --sessions s1,s2) [--from n] [--to n] [--ch login|game] --out <ruta>
  lint <ruta...>
  flash-config (--enable|--disable) [--file <ruta>] [--login-listen h:p|p] [--game-listen h:p|p] [--apply]
  probe-gd [--account dctest8] [--pass dctest] [--char-name Dcocho] [--maps 10298,7423,...] [--db <rows.json>] [--login h:p]
  index <dir>`;

async function cmdRecord(args: Args): Promise<number> {
  const name = flag(args, "name");
  if (!name) {
    console.error("record necesita --name <captura>");
    return 1;
  }
  const loginListen = endpoint(args, "login-listen", DEFAULTS.loginListen);
  const gameListen = endpoint(args, "game-listen", DEFAULTS.gameListen);
  const loginTarget = endpoint(args, "login-target", DEFAULTS.loginTarget);
  const gameTarget = endpoint(args, "game-target", DEFAULTS.gameTarget);
  const secrets = (flag(args, "secrets") ?? "")
    .split(",")
    .filter((s) => s !== "");
  const { proxy, recorder, outPath } = await startRecording({
    name,
    loginListen,
    gameListen,
    loginTarget,
    gameTarget,
    outDir: join(FIXTURES, "raw"),
    secrets,
    onConnection: (ch, s, remote) =>
      console.log(`+ ${ch} ${s} desde ${remote}`),
    onError: (m) => console.error(`! ${m}`),
  });
  const le = proxy.loginEndpoint();
  const ge = proxy.gameEndpoint();
  console.log(`REC ${outPath}`);
  console.log(
    `login ${le.host}:${le.port} -> ${loginTarget.host}:${loginTarget.port}` +
      ` | game ${ge.host}:${ge.port} -> ${gameTarget.host}:${gameTarget.port}`,
  );
  await new Promise<void>((resolve) => {
    process.on("SIGINT", () => resolve());
  });
  const stats = proxy.stats();
  await proxy.close();
  await recorder.close();
  for (const [s, c] of [...stats.perSession.entries()].sort()) {
    console.log(`${s}: ${c.in} in, ${c.out} out`);
  }
  console.log(
    `${stats.connections} conexiones (${stats.policyOnly} solo politica o sin identificar)`,
  );
  return 0;
}

function cmdLint(args: Args): number {
  const paths = args._.map(resolvePath);
  if (paths.length === 0) {
    console.error("lint necesita al menos una ruta");
    return 1;
  }
  const res = lintPaths(paths);
  for (const p of res.problems) console.log(p);
  if (res.problems.length > 0) return 1;
  console.log(`OK ${res.files} ficheros, ${res.records} registros`);
  return 0;
}

function cmdCut(args: Args): number {
  const raw = args._[0];
  const out = flag(args, "out");
  if (!raw || !out) {
    console.error("cut necesita <raw.jsonl> y --out <ruta>");
    return 1;
  }
  const single = flag(args, "session");
  const multi = flag(args, "sessions");
  const sessions = multi ? multi.split(",") : single ? [single] : [];
  if (sessions.length === 0) {
    console.error("cut necesita --session <s> o --sessions <s1,s2>");
    return 1;
  }
  const ch = flag(args, "ch");
  if (ch !== undefined && ch !== "login" && ch !== "game") {
    console.error("--ch debe ser login o game");
    return 1;
  }
  const res = cutFixture({
    raw: resolvePath(raw),
    sessions,
    ...(ch !== undefined ? { ch } : {}),
    out: resolvePath(out),
    ...(flag(args, "from") !== undefined
      ? { from: Number(flag(args, "from")) }
      : {}),
    ...(flag(args, "to") !== undefined ? { to: Number(flag(args, "to")) } : {}),
  });
  for (const p of res.problems) console.log(p);
  if (res.problems.length > 0) return 1;
  console.log(`OK ${res.written} registros -> ${resolvePath(out)}`);
  return 0;
}

function cmdIndex(args: Args): number {
  const dir = args._[0];
  if (!dir) {
    console.error("index necesita un directorio");
    return 1;
  }
  const out = writeIndex(resolvePath(dir));
  console.log(`OK ${out}`);
  return 0;
}

function cmdFlashConfig(args: Args): number {
  const mode = has(args, "enable")
    ? "enable"
    : has(args, "disable")
      ? "disable"
      : null;
  if (mode === null) {
    console.error("flash-config necesita --enable o --disable");
    return 1;
  }
  const portOf = (name: string, def: number): number => {
    const v = flag(args, name);
    if (v === undefined) return def;
    return v.includes(":") ? parseHostPort(v).port : Number.parseInt(v, 10);
  };
  const res = flashConfig({
    file: flag(args, "file") ?? FLASH_CONFIG_DEFAULT,
    mode,
    loginListenPort: portOf("login-listen", 11135),
    gameListenPort: portOf("game-listen", 25555),
    apply: has(args, "apply"),
  });
  for (const a of res.actions) console.log(a);
  return res.ok ? 0 : 1;
}

async function cmdProbeGd(args: Args): Promise<number> {
  const { loadDbRows, runGdProbe } = await import("./probe/gd-probe");
  const db = flag(args, "db");
  const maps = (flag(args, "maps") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "")
    .map(Number)
    .filter((n) => Number.isInteger(n));
  const loginEp = endpoint(args, "login", DEFAULTS.loginTarget);
  const report = await runGdProbe({
    login: loginEp,
    account: flag(args, "account") ?? "dctest8",
    pass: flag(args, "pass") ?? "dctest",
    charName: flag(args, "char-name") ?? "Dcocho",
    maps,
    dbRows: db ? loadDbRows(resolvePath(db)) : new Map(),
    recordPath: join(FIXTURES, "raw", `${timestamp()}-probe-gd.jsonl`),
    reportPath: join(FIXTURES, "raw", "probe-gd-report.json"),
  });
  return report.length > 0 ? 0 : 1;
}

export async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  const cmd = args._[0];
  const rest: Args = { _: args._.slice(1), flags: args.flags };
  switch (cmd) {
    case "record":
      return cmdRecord(rest);
    case "lint":
      return cmdLint(rest);
    case "cut":
      return cmdCut(rest);
    case "index":
      return cmdIndex(rest);
    case "flash-config":
      return cmdFlashConfig(rest);
    case "probe-gd":
      return cmdProbeGd(rest);
    default:
      console.error(USAGE);
      return cmd === undefined ? 0 : 1;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
