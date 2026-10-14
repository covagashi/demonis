export type Category =
  | "sprite"
  | "rider"
  | "accessory"
  | "ground"
  | "background"
  | "object"
  | "spell"
  | "spellIcon"
  | "item"
  | "artwork"
  | "cinematic"
  | "map"
  | "lang"
  | "sound"
  | "doc"
  | "tutorial"
  | "demonis"
  | "rsl"
  | "ui"
  | "other";

export const CATEGORIES: Category[] = [
  "sprite",
  "rider",
  "accessory",
  "ground",
  "background",
  "object",
  "spell",
  "spellIcon",
  "item",
  "artwork",
  "cinematic",
  "map",
  "lang",
  "sound",
  "doc",
  "tutorial",
  "demonis",
  "rsl",
  "ui",
  "other",
];

export type SymbolClass =
  | "static"
  | "random_variant"
  | "random_child"
  | "stop_multi"
  | "anim_loop"
  | "anim_child"
  | "procedural";

export type SpellClass = "timeline" | "parametric" | "procedural" | "noAs";

export interface CensusFile {
  path: string;
  sha1: string;
  bytes: number;
  category: Category;
  sub: string;
  swf: {
    signature: "FWS" | "CWS";
    version: number;
    fps: number;
    frames: number;
    stagePx: [number, number];
  } | null;
  error?: string;
  excluded?: { reason: string; sprint: string };
  flags: string[];
  exports: number;
  imports: { url: string; names: string[] }[];
  symbols?: Record<string, { cls: string; frames: number }>;
  sprite?: {
    exportStyle: "retro" | "legacy" | "none" | "other";
    usesColor: boolean;
    usesAccessory: boolean;
    hasMountLayers: boolean;
    special: boolean;
    mode: "parts" | "baked";
  };
  spell?: {
    cls: SpellClass;
    pattern?: string;
    params: string[];
    proc: string[];
  };
  calls?: Record<string, number>;
}

export interface Census {
  pipelineVersion: string;
  totals: Record<Category, number>;
  files: CensusFile[];
  duplicates: {
    family: "o";
    id: string;
    files: string[];
    sha1: string[];
    sameContent: boolean;
    chosen: string;
  }[];
  nonSwf: { path: string; note: string }[];
}

export interface ExclusionRule {
  id?: string;
  match: string;
  when?: string;
  reason: string;
  sprint: string;
}
