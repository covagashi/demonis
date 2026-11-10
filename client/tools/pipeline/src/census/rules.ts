import { globToRegExp } from "../util/fs";
import type { Category, ExclusionRule } from "./types";

export interface PathRule {
  re: RegExp;
  category: Category;
  sub: (m: RegExpMatchArray, path: string) => string;
}

const base = (p: string): string => {
  const b = p.split("/").pop() ?? p;
  return b.endsWith(".swf") ? b.slice(0, -4) : b;
};
const fileBase = (_m: RegExpMatchArray, p: string): string => base(p);
const noSub = (): string => "";

/**
 * Reglas del inventario del sprint, en orden: la primera que coincide gana.
 * Una ruta sin regla es un error del censo, no una categoría other.
 */
export const PATH_RULES: PathRule[] = [
  {
    re: /^clips\/gfx\/(g1|g2)\.swf$/,
    category: "ground",
    sub: fileBase,
  },
  {
    re: /^clips\/gfx\/(g2_frigost1y2|g3_frigost3)\.swf$/,
    category: "background",
    sub: () => "frigostLib",
  },
  {
    re: /^clips\/gfx\/frigost_backgrounds\/[^/]+\.swf$/,
    category: "background",
    sub: () => "frigost",
  },
  {
    re: /^clips\/gfx\/o(1[0-2]|[1-9])\.swf$/,
    category: "object",
    sub: fileBase,
  },
  {
    re: /^clips\/gfx\/cell\.swf$/,
    category: "ui",
    sub: () => "interactionCells",
  },
  {
    re: /^clips\/sprites\/accessories\/[^/]+\.swf$/,
    category: "accessory",
    sub: () => "",
  },
  {
    re: /^clips\/sprites\/chevauchor\/[^/]+\.swf$/,
    category: "rider",
    sub: noSub,
  },
  {
    re: /^clips\/sprites\/demonis-creatures\/[^/]+\.swf$/,
    category: "sprite",
    sub: () => "creature",
  },
  {
    // Espadas de las peleas del mapa (`CHALLENGE_CLIP_FILE_*`, `dofus/Constants.as:125-133`): no
    // son actores; `shapes-icons` saca su raíz a `icons/fights/<n>.svg` (sprint 50, T5).
    re: /^clips\/sprites\/[0-8]\.swf$/,
    category: "ui",
    sub: () => "challengeClip",
  },
  {
    re: /^clips\/sprites\/[^/]+\.swf$/,
    category: "sprite",
    sub: () => "actor",
  },
  {
    re: /^clips\/auras\/[^/]+\.swf$/,
    category: "sprite",
    sub: () => "aura",
  },
  {
    re: /^clips\/spells\/icons\/up\/[^/]+\.swf$/,
    category: "spellIcon",
    sub: () => "up",
  },
  {
    re: /^clips\/spells\/icons\/back\/[^/]+\.swf$/,
    category: "spellIcon",
    sub: () => "back",
  },
  { re: /^clips\/spells\/[^/]+\.swf$/, category: "spell", sub: noSub },
  {
    re: /^clips\/items\/([^/]+)\/.*\.swf$/,
    category: "item",
    sub: (m) => m[1] ?? "",
  },
  {
    re: /^clips\/artworks\/([^/]+)\/.*\.swf$/,
    category: "artwork",
    sub: (m) => m[1] ?? "",
  },
  {
    re: /^clips\/cinematics\/[^/]+\.swf$/,
    category: "cinematic",
    sub: noSub,
  },
  {
    re: /^clips\/maps\/[^/]+\.swf$/,
    category: "ui",
    sub: () => "worldMap",
  },
  {
    re: /^clips\/(alignments|challenges|emblems|emotes|evenementials|extra|gifts|jobs|points|smileys)\/.*\.swf$/,
    category: "ui",
    sub: (m) => m[1] ?? "",
  },
  {
    re: /^clips\/(ground|objects)\.swf$/,
    category: "rsl",
    sub: noSub,
  },
  {
    re: /^clips\/[^/]+\.swf$/,
    category: "ui",
    sub: (_m, p) => {
      const b = base(p);
      if (b === "effectsicons") return "effectsIcons";
      if (b === "statesicons") return "statesIcons";
      return "battlefield";
    },
  },
  { re: /^data\/maps\/[^/]+\.swf$/, category: "map", sub: noSub },
  {
    re: /^data\/lang\/.*\.swf$/,
    category: "lang",
    sub: (_m, p) => (base(p) === "versions" ? "versions" : "family"),
  },
  { re: /^data\/docs\/.*\.swf$/, category: "doc", sub: noSub },
  { re: /^data\/tutorials\/[^/]+\.swf$/, category: "tutorial", sub: noSub },
  {
    re: /^demonis\/achievements\/.*\.swf$/,
    category: "demonis",
    sub: () => "achievement",
  },
  {
    re: /^demonis\/ui\/[^/]+\.swf$/,
    category: "demonis",
    sub: () => "ui",
  },
  {
    re: /^audio\/[^/]+\.swf$/,
    category: "sound",
    sub: fileBase,
  },
  { re: /^loader\.swf$/, category: "ui", sub: () => "loader" },
  {
    re: /^preloader\.swf$|^modules\/[^/]+\.swf$/,
    category: "other",
    sub: () => "code",
  },
];

export function classifyPath(
  path: string,
): { category: Category; sub: string } | null {
  for (const rule of PATH_RULES) {
    const m = path.match(rule.re);
    if (m) return { category: rule.category, sub: rule.sub(m, path) };
  }
  return null;
}

/** Regla de exclusión compilada (de exclusions.json). */
export function compileExclusions(rules: ExclusionRule[]): {
  re: RegExp;
  when?: string;
  reason: string;
  sprint: string;
}[] {
  return rules.map((r) => ({
    re: globToRegExp(r.match),
    ...(r.when !== undefined ? { when: r.when } : {}),
    reason: r.reason,
    sprint: r.sprint,
  }));
}
