/**
 * `pnpm test:ui [-- <filtro>]` desde la raíz (sprint 15, T4 y T8): capturas del catálogo de
 * `@dc/ui` y después los Playwright de Electron. pnpm reenvía el `--` y Playwright ignora lo que
 * va detrás, así que aquí se quita para que `pnpm test:ui -- sprint15` filtre de verdad.
 */

import { spawnSync } from "node:child_process";

const filters = process.argv.slice(2).filter((arg) => arg !== "--");

function run(args) {
  const result = spawnSync("pnpm", args, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(["--filter", "@dc/ui", "test:visual"]);
run(["--filter", "@dc/desktop", "exec", "electron-vite", "build"]);
run([
  "--filter",
  "@dc/desktop",
  "exec",
  "playwright",
  "test",
  "--project=ui",
  ...filters,
]);
