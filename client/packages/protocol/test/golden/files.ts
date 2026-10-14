/**
 * Goldens del oraculo (sprint 01), leidos como texto sin `node:fs` (regla de capas).
 * `import.meta.glob` exige un patron relativo literal: desde `test/golden/` la raiz del
 * repositorio esta cuatro niveles arriba. Sin capturas el resultado es `{}`.
 */
const raw = import.meta.glob("../../../../fixtures/golden/**/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Ruta del glob -> contenido `.jsonl`. */
export const goldenFiles: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(raw).map(([path, content]) => [path, String(content)]),
);

/** Ruta relativa a `fixtures/golden/` (para los nombres de `describe`). */
export function goldenName(path: string): string {
  const marker = "fixtures/golden/";
  const at = path.indexOf(marker);
  return at === -1 ? path : path.slice(at + marker.length);
}
