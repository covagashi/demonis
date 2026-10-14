import fs from "node:fs";
import path from "node:path";

/** Recorrido recursivo: devuelve rutas absolutas de ficheros, orden estable. */
export function* walk(dir: string): Generator<string> {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (e.isFile()) yield p;
  }
}

/** Ruta relativa a `base` con separador "/" (convención de las salidas). */
export function toRel(absPath: string, base: string): string {
  return path.relative(base, absPath).split(path.sep).join("/");
}

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

const GLOB_MAGIC = /[*?[\]{}]/;

export function hasGlobMagic(s: string): boolean {
  return GLOB_MAGIC.test(s);
}

/** Glob mínimo para --only y reglas: **, *, ?, [clase], {a,b}. */
export function globToRegExp(glob: string): RegExp {
  let re = "";
  let i = 0;
  while (i < glob.length) {
    const c = glob[i] as string;
    if (c === "*") {
      if (glob[i + 1] === "*") {
        if (glob[i + 2] === "/") {
          re += "(?:.*/)?";
          i += 3;
        } else {
          re += ".*";
          i += 2;
        }
      } else {
        re += "[^/]*";
        i += 1;
      }
    } else if (c === "?") {
      re += "[^/]";
      i += 1;
    } else if (c === "[") {
      const end = glob.indexOf("]", i + 1);
      if (end < 0) throw new Error(`glob sin cerrar: ${glob}`);
      re += glob.slice(i, end + 1);
      i = end + 1;
    } else if (c === "{") {
      const end = glob.indexOf("}", i + 1);
      if (end < 0) throw new Error(`glob sin cerrar: ${glob}`);
      const alts = glob
        .slice(i + 1, end)
        .split(",")
        .map((a) => a.replace(/[.+^$()|\\]/g, "\\$&"));
      re += `(?:${alts.join("|")})`;
      i = end + 1;
    } else {
      re += c.replace(/[.+^$()|\\]/g, "\\$&");
      i += 1;
    }
  }
  return new RegExp(`^${re}$`);
}
