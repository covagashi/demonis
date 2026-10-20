/**
 * Comprobador de tokens (sprint 15, T1; C8): ningún módulo CSS escribe colores literales ni
 * medidas en px o rem. Los colores y las medidas salen de tokens.css (var(--c-*), var(--space-*),
 * calc(N * var(--u))). Solo tokens.css y base.css quedan fuera de la regla.
 *
 * Uso: tsx packages/ui/scripts/check-tokens.ts [carpetas...]
 * Sin argumentos recorre packages/ui/src y apps/desktop/src/renderer.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface TokenViolation {
  file: string;
  line: number;
  match: string;
  rule: "color" | "unit";
}

const EXEMPT = new Set(["tokens.css", "base.css"]);
const COLOR_HEX = /#[0-9a-fA-F]{3,8}\b/g;
const COLOR_FN = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g;
const UNIT = /(?<![\w-])-?(?:\d+\.?\d*|\.\d+)(?:px|rem)\b/g;

/** Sustituye comentarios por espacios (conserva los saltos de línea para numerar). */
function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
}

function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/**
 * Revisa el texto de un módulo CSS. Los colores se buscan solo en valores de declaración
 * (un selector `#id` no es un color); px y rem se buscan en todo, también en `@media`.
 */
export function checkCssText(css: string, file: string): TokenViolation[] {
  const text = stripComments(css);
  const found: {
    offset: number;
    rule: TokenViolation["rule"];
    match: string;
  }[] = [];
  const push = (rule: TokenViolation["rule"], offset: number, match: string) =>
    found.push({ offset, rule, match });

  // Trozos entre { } ;. Un trozo que acaba en "{" es un selector o un prelude de @-regla.
  const segment = /[^{};]+/g;
  for (let m = segment.exec(text); m !== null; m = segment.exec(text)) {
    const start = m.index;
    const body = m[0];
    const isPrelude = text[start + body.length] === "{";
    if (!isPrelude) {
      const colon = body.indexOf(":");
      if (colon >= 0) {
        const value = body
          .slice(colon + 1)
          .replace(/url\([^)]*\)/g, (u) => " ".repeat(u.length));
        const valueStart = start + colon + 1;
        for (const re of [COLOR_HEX, COLOR_FN]) {
          re.lastIndex = 0;
          for (let c = re.exec(value); c !== null; c = re.exec(value)) {
            push("color", valueStart + c.index, c[0]);
          }
        }
      }
    }
    UNIT.lastIndex = 0;
    for (let u = UNIT.exec(body); u !== null; u = UNIT.exec(body)) {
      push("unit", start + u.index, u[0]);
    }
  }
  return found
    .sort((a, b) => a.offset - b.offset)
    .map(({ offset, rule, match }) => ({
      file,
      line: lineAt(text, offset),
      match,
      rule,
    }));
}

/** Lista los `*.module.css` bajo las carpetas dadas (sin node_modules). */
export function findModuleCss(dirs: readonly string[]): string[] {
  const files: string[] = [];
  const walk = (dir: string): void => {
    let entries: import("node:fs").Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(path);
      } else if (
        entry.name.endsWith(".module.css") &&
        !EXEMPT.has(entry.name)
      ) {
        files.push(path);
      }
    }
  };
  for (const dir of dirs) walk(dir);
  return files.sort();
}

export function checkFiles(files: readonly string[]): TokenViolation[] {
  return files.flatMap((file) =>
    checkCssText(readFileSync(file, "utf8"), file),
  );
}

function main(args: readonly string[]): void {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const dirs =
    args.length > 0
      ? args.map((a) => resolve(a))
      : [
          join(root, "packages/ui/src"),
          join(root, "apps/desktop/src/renderer"),
        ];
  const files = findModuleCss(dirs);
  const violations = checkFiles(files);
  for (const v of violations) {
    const what = v.rule === "color" ? "color literal" : "medida en px/rem";
    console.error(
      `${relative(root, v.file)}:${v.line}: ${what} "${v.match}"; usa un token`,
    );
  }
  if (violations.length > 0) {
    console.error(
      `check-tokens: ${violations.length} infracciones en ${files.length} ficheros`,
    );
    process.exit(1);
  }
  console.log(
    `check-tokens: ${files.length} módulos CSS sin colores ni px/rem literales`,
  );
}

if (
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main(process.argv.slice(2));
}
