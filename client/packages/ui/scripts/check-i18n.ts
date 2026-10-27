/**
 * Comprobador de i18n (sprint 30, T5; C8):
 *   (a) toda clave literal de `t("…")` existe en es.json;
 *   (b) no hay claves sin uso en es.json;
 *   (c) las claves de fr.json son un subconjunto de las de es.json;
 *   (d) ningún nodo de texto JSX con letras queda fuera de `t()`;
 *   (e) informe de cobertura `fr: N/M claves` (solo informa).
 * Falla en (a) a (d).
 *
 * Claves usadas:
 *  - `t("clave")` literal y cualquier literal de texto del código que coincida exactamente con una
 *    clave (tablas de claves que se pasan a `t(variable)` más tarde).
 *  - `<clave>_one` y `<clave>_other` cuentan como usadas si lo está `<clave>`.
 *  - Claves construidas dinámicamente (`t(\`hud.menu.${id}\`)`): la cabecera de la plantilla
 *    (`hud.menu.`) se toma sola como prefijo. Otras construcciones (concatenación, tablas) se
 *    declaran con un comentario `// i18n-dynamic: <prefijo>` junto a la llamada (vale cualquier
 *    parte del fichero) o en `DYNAMIC_PREFIXES` aquí abajo. Toda clave que empiece por un prefijo
 *    cuenta como usada, y cada prefijo debe tener al menos una clave en es.json.
 *
 * Excepciones de (d): `{/* i18n-ignore *\/}` justo antes del nodo de texto (el script las cuenta).
 * Se ignoran los ficheros `*.test.*` y `*.stories.tsx`.
 *
 * Uso: tsx packages/ui/scripts/check-i18n.ts [--max-literals N]
 *   --max-literals N: umbral temporal de ficheros con literales de (d); por encima falla.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/** Prefijos de claves construidas dinámicamente que no llevan comentario junto a la llamada. */
export const DYNAMIC_PREFIXES: readonly string[] = [
  // Pestañas de la ventana de Opciones: las monta T6 (sprint 30) con `t(\`options.tab.${id}\`)`.
  "options.",
];

export interface SourceScan {
  /** Claves literales de `t("…")` con su línea. */
  calls: { key: string; line: number }[];
  /** Cualquier literal de texto del fichero (para claves en tablas). */
  strings: Set<string>;
  dynamicPrefixes: string[];
  /** Cabeceras `prefijo.` de plantillas fuera de `t()` (`const key = \`a.b.${x}\``). */
  templatePrefixes: string[];
  /** Nodos de texto JSX con letras fuera de `t()`. */
  literals: { line: number; text: string }[];
  /** Nodos de texto exentos con `{/* i18n-ignore *\/}`. */
  ignored: number;
}

const LETTER = /\p{L}/u;

function lineOf(sf: ts.SourceFile, node: ts.Node): number {
  return sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
}

/** ¿Algún hermano anterior no vacío es `{/* i18n-ignore *\/}`? */
function hasIgnoreMarker(node: ts.Node, sf: ts.SourceFile): boolean {
  const parent = node.parent;
  if (!(ts.isJsxElement(parent) || ts.isJsxFragment(parent))) return false;
  const siblings = parent.children;
  for (let i = siblings.indexOf(node as ts.JsxChild) - 1; i >= 0; i--) {
    const sibling = siblings[i];
    if (sibling === undefined) return false;
    if (ts.isJsxText(sibling) && sibling.text.trim() === "") continue;
    return (
      ts.isJsxExpression(sibling) &&
      sibling.expression === undefined &&
      sibling.getText(sf).includes("i18n-ignore")
    );
  }
  return false;
}

/** Analiza un fragmento TSX/TS: llamadas a `t`, literales de texto y texto JSX suelto. */
export function scanSource(fileName: string, text: string): SourceScan {
  const sf = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.TSX,
  );
  const scan: SourceScan = {
    calls: [],
    strings: new Set(),
    dynamicPrefixes: [],
    templatePrefixes: [],
    literals: [],
    ignored: 0,
  };
  for (const match of text.matchAll(/\/\/\s*i18n-dynamic:\s*(\S+)/g)) {
    if (match[1] !== undefined) scan.dynamicPrefixes.push(match[1]);
  }
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      scan.strings.add(node.text);
    }
    if (
      ts.isTemplateExpression(node) &&
      /^[A-Za-z][\w]*(\.[\w]+)*\.$/.test(node.head.text)
    ) {
      scan.templatePrefixes.push(node.head.text);
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "t" &&
      node.arguments.length > 0
    ) {
      let first: ts.Expression = node.arguments[0] as ts.Expression;
      while (ts.isAsExpression(first) || ts.isParenthesizedExpression(first))
        first = first.expression;
      // `t(\`prefijo.${x}\`)`: la cabecera hasta el primer `${` es un prefijo dinámico.
      if (ts.isTemplateExpression(first) && first.head.text !== "")
        scan.dynamicPrefixes.push(first.head.text);
      if (
        ts.isStringLiteral(first) ||
        ts.isNoSubstitutionTemplateLiteral(first)
      ) {
        scan.calls.push({ key: first.text, line: lineOf(sf, node) });
      }
    }
    if (ts.isJsxText(node) && LETTER.test(node.text)) {
      if (hasIgnoreMarker(node, sf)) scan.ignored++;
      else
        scan.literals.push({
          line: lineOf(sf, node),
          text: node.text.trim().replace(/\s+/g, " ").slice(0, 60),
        });
    }
    if (
      ts.isJsxExpression(node) &&
      node.expression !== undefined &&
      ts.isJsxElement(node.parent) &&
      (ts.isStringLiteral(node.expression) ||
        ts.isNoSubstitutionTemplateLiteral(node.expression)) &&
      LETTER.test(node.expression.text)
    ) {
      if (hasIgnoreMarker(node, sf)) scan.ignored++;
      else
        scan.literals.push({
          line: lineOf(sf, node),
          text: node.expression.text.slice(0, 60),
        });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return scan;
}

export interface I18nReport {
  missing: { file: string; line: number; key: string }[];
  emptyPrefixes: string[];
  unused: string[];
  frExtra: string[];
  literals: { file: string; line: number; text: string }[];
  literalFiles: number;
  ignored: number;
  frCount: number;
  esCount: number;
}

export interface CheckInput {
  es: Record<string, string>;
  fr: Record<string, string>;
  /** Ficheros a analizar para (a), (b) y (d), con su ruta mostrada y su texto. */
  sources: { file: string; text: string; jsx: boolean }[];
}

const PLURAL = /_(one|other)$/;

/** Núcleo del comprobador, sin tocar el disco. */
export function checkI18n(input: CheckInput): I18nReport {
  const esKeys = new Set(Object.keys(input.es));
  const used = new Set<string>();
  const prefixes = [...DYNAMIC_PREFIXES];
  const templatePrefixes: string[] = [];
  const report: I18nReport = {
    missing: [],
    emptyPrefixes: [],
    unused: [],
    frExtra: [],
    literals: [],
    literalFiles: 0,
    ignored: 0,
    frCount: Object.keys(input.fr).length,
    esCount: esKeys.size,
  };
  const hasKey = (key: string): boolean =>
    esKeys.has(key) || esKeys.has(`${key}_one`) || esKeys.has(`${key}_other`);
  for (const source of input.sources) {
    const scan = scanSource(source.file, source.text);
    prefixes.push(...scan.dynamicPrefixes);
    templatePrefixes.push(...scan.templatePrefixes);
    for (const call of scan.calls) {
      used.add(call.key);
      if (!hasKey(call.key))
        report.missing.push({ file: source.file, ...call });
    }
    for (const s of scan.strings) used.add(s);
    if (source.jsx) {
      report.ignored += scan.ignored;
      if (scan.literals.length > 0) report.literalFiles++;
      for (const l of scan.literals)
        report.literals.push({ file: source.file, ...l });
    }
  }
  for (const key of esKeys) {
    const base = key.replace(PLURAL, "");
    if (used.has(key) || used.has(base)) continue;
    if (prefixes.some((p) => key.startsWith(p))) continue;
    if (templatePrefixes.some((p) => key.startsWith(p))) continue;
    report.unused.push(key);
  }
  report.emptyPrefixes = [...new Set(prefixes)].filter(
    (p) => ![...esKeys].some((k) => k.startsWith(p)),
  );
  report.frExtra = Object.keys(input.fr).filter((k) => !esKeys.has(k));
  return report;
}

/** Ficheros .ts/.tsx de las carpetas, sin pruebas ni historias. */
export function findSources(dirs: readonly string[]): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(path);
      } else if (
        /\.tsx?$/.test(entry.name) &&
        !/\.(test|stories|d)\.tsx?$/.test(entry.name) &&
        !entry.name.endsWith(".d.ts")
      ) {
        out.push(path);
      }
    }
  };
  for (const dir of dirs) walk(dir);
  return out.sort();
}

function main(args: string[]): void {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
  const read = (path: string): string => readFileSync(path, "utf8");
  const es = JSON.parse(read(join(root, "packages/ui/src/i18n/es.json")));
  const fr = JSON.parse(read(join(root, "packages/ui/src/i18n/fr.json")));
  const jsxDirs = [
    join(root, "packages/ui/src"),
    join(root, "apps/desktop/src/renderer"),
  ];
  // Las claves pueden usarse desde cualquier paquete que escriba textos de interfaz.
  const allDirs = [
    ...jsxDirs,
    join(root, "packages/game-core/src"),
    join(root, "packages/world/src"),
    join(root, "apps/desktop/src"),
  ];
  const jsxFiles = new Set(findSources(jsxDirs));
  const sources = [...new Set([...findSources(allDirs)])].map((file) => ({
    file: relative(root, file),
    text: read(file),
    jsx: jsxFiles.has(file),
  }));
  const report = checkI18n({ es, fr, sources });

  const maxIndex = args.indexOf("--max-literals");
  const maxLiteralFiles =
    maxIndex === -1 ? 0 : Number(args[maxIndex + 1] ?? Number.NaN);
  const errors: string[] = [];
  for (const m of report.missing)
    errors.push(
      `(a) ${m.file}:${m.line} clave inexistente en es.json: ${m.key}`,
    );
  for (const p of report.emptyPrefixes)
    errors.push(`(a) prefijo dinámico sin ninguna clave en es.json: ${p}`);
  for (const key of report.unused)
    errors.push(`(b) clave sin uso en es.json: ${key}`);
  for (const key of report.frExtra)
    errors.push(`(c) clave de fr.json que no está en es.json: ${key}`);
  if (report.literalFiles > maxLiteralFiles) {
    for (const l of report.literals)
      errors.push(
        `(d) ${l.file}:${l.line} texto JSX fuera de t(): «${l.text}»`,
      );
  }

  console.log(`fr: ${report.frCount}/${report.esCount} claves`);
  console.log(
    `i18n-ignore: ${report.ignored}; ficheros con literales JSX: ${report.literalFiles} (umbral ${maxLiteralFiles})`,
  );
  if (errors.length > 0) {
    console.error(errors.join("\n"));
    console.error(`check-i18n: ${errors.length} problemas`);
    process.exit(1);
  }
  console.log("check-i18n: ok");
}

if (
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main(process.argv.slice(2));
}
