interface Slot {
  readonly [key: string]: unknown;
}

/** Lee `root[path[0]][path[1]]…` sin lanzar: `undefined` si algún paso no es un objeto. */
export function langSlot(root: unknown, ...path: string[]): unknown {
  let cur = root;
  for (const k of path) {
    if (typeof cur !== "object" || cur === null) return undefined;
    cur = (cur as Slot)[k];
  }
  return cur;
}
