import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Carpeta `client/`. */
export const CLIENT_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

/** `--demonis <carpeta>` o `../Demonis` relativo a `client/`. */
export function demonisDir(args: readonly string[]): string {
  const i = args.indexOf("--demonis");
  if (i >= 0) {
    const v = args[i + 1];
    if (v === undefined) throw new Error("--demonis necesita una carpeta");
    return resolve(v);
  }
  return join(CLIENT_ROOT, "..", "Demonis");
}
