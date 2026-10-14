/**
 * JSON estable: claves ordenadas por orden de código Unicode, sin espacios,
 * terminado en "\n". Las listas conservan su orden (las ordena el llamador).
 */
export function stableStringify(value: unknown): string {
  return `${JSON.stringify(sortValue(value))}\n`;
}

/** Igual que stableStringify pero con 2 espacios: para ficheros versionados. */
export function stableStringifyPretty(value: unknown): string {
  return `${JSON.stringify(sortValue(value), null, 2)}\n`;
}

function sortValue(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortValue);
  if (v !== null && typeof v === "object") {
    // prototipo nulo: una clave "__proto__" es una clave más
    const out = Object.create(null) as Record<string, unknown>;
    for (const k of Object.keys(v).sort()) {
      out[k] = sortValue((v as Record<string, unknown>)[k]);
    }
    return out;
  }
  return v;
}
