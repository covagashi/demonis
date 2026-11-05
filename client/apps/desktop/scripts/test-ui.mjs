/**
 * `pnpm test:ui [-- <filtro>]` desde la raíz (sprint 15, T4 y T8): capturas del catálogo de
 * `@dc/ui` y después los Playwright del proyecto `ui`, que desde el sprint 39 abren el build web en
 * Chromium (lo construye y sirve el `webServer` de `playwright.config.ts`). pnpm reenvía el `--` y
 * Playwright ignora lo que va detrás, así que aquí se quita para que `pnpm test:ui -- sprint15`
 * filtre de verdad.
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
run([
  "--filter",
  "@dc/desktop",
  "exec",
  "playwright",
  "test",
  "--project=ui",
  ...filters,
]);
