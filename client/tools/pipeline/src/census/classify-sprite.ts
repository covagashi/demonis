import type { SwfFile } from "../swf/types";

const DIRPAT = /^(.*?)(_C)?([SRLFB])(_Front|_Back)?$/;

export type ExportStyle = "retro" | "legacy" | "none" | "other";

export function exportStyleOf(sw: SwfFile): ExportStyle {
  if (sw.exports.size === 0) return "none";
  const others: string[] = [];
  let hasDir = false;
  for (const nm of sw.exports.keys()) {
    const m = nm.match(DIRPAT);
    if (m?.[1]) hasDir = true;
    else others.push(nm);
  }
  if (
    others.some((n) => n.startsWith("Anim")) ||
    others.includes("AnimStatique_1")
  )
    return "legacy";
  if (hasDir) return "retro";
  return "other";
}

export function hasMountLayers(sw: SwfFile): boolean {
  for (const nm of sw.exports.keys()) {
    if (nm.endsWith("_Front") || nm.endsWith("_Back")) return true;
  }
  return false;
}
