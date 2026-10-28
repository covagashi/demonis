/**
 * `pnpm soak -- --heroes 8 --minutes 30 [--no-build]` (sprint 32, T6): prueba de resistencia de la
 * app con `--heroes` cuentas (`dctest1`..) contra Demonis local durante `--minutes` minutos. Construye
 * la app y lanza el proyecto `soak` de Playwright (`apps/desktop/e2e/perf/soak.long.ts`); en Linux sin
 * `DISPLAY` lo hace con `xvfb-run` a 1920x1080. Imprime el resumen (`DC_PERF_OUT/soak/summary.json`).
 * Requiere el Docker de `server/` levantado (`docker compose up -d`).
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const out = resolve(
  process.env.DC_PERF_OUT ?? resolve(root, "apps/desktop/.perf-out"),
);

function flagValue(
  flags: readonly string[],
  name: string,
  fallback: string,
): string {
  const at = flags.indexOf(name);
  return at === -1 ? fallback : (flags[at + 1] ?? fallback);
}

function run(command: string, args: string[], env: NodeJS.ProcessEnv): number {
  const result = spawnSync(command, args, { stdio: "inherit", cwd: root, env });
  return result.status ?? 1;
}

function main(argv: string[]): number {
  const flags = argv.filter((a) => a !== "--");
  const heroes = Number(flagValue(flags, "--heroes", "8"));
  const minutes = Number(flagValue(flags, "--minutes", "30"));
  if (!Number.isInteger(heroes) || heroes < 1 || heroes > 8) {
    process.stderr.write("soak: --heroes va de 1 a 8\n");
    return 2;
  }
  if (!Number.isFinite(minutes) || minutes <= 0) {
    process.stderr.write("soak: --minutes tiene que ser mayor que 0\n");
    return 2;
  }
  const env = {
    ...process.env,
    SOAK_HEROES: String(heroes),
    SOAK_MINUTES: String(minutes),
  };
  if (!flags.includes("--no-build")) {
    const code = run(
      "pnpm",
      ["--filter", "@dc/desktop", "exec", "electron-vite", "build"],
      env,
    );
    if (code !== 0) return code;
  }
  const playwright = [
    "pnpm",
    "--filter",
    "@dc/desktop",
    "exec",
    "playwright",
    "test",
    "--project=soak",
  ];
  // Linux: pantalla virtual de 1920x1080 con `xvfb-run` aunque haya sesión gráfica;
  // `DC_PERF_DISPLAY=real` usa la pantalla de la sesión.
  const needsDisplay =
    process.platform === "linux" && process.env.DC_PERF_DISPLAY !== "real";
  const code = needsDisplay
    ? run(
        "xvfb-run",
        ["-a", "-s", "-screen 0 1920x1080x24", ...playwright],
        env,
      )
    : run(playwright[0] as string, playwright.slice(1), env);
  const summary = resolve(out, "soak/summary.json");
  if (existsSync(summary)) {
    const s = JSON.parse(readFileSync(summary, "utf8")) as {
      unknownNotExcluded: number;
      malformedCount: number;
      disconnects: number;
    };
    process.stdout.write(
      `\n${s.unknownNotExcluded} unknown, ${s.malformedCount} malformed, ${s.disconnects} disconnects\n`,
    );
  }
  return code;
}

process.exit(main(process.argv.slice(2)));
