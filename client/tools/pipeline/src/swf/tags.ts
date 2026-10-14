/** Tabla de nombres de tag, igual que TAGS de swflib.py. */
export const TAGS: Record<number, string> = {
  0: "End",
  1: "ShowFrame",
  2: "DefineShape",
  4: "PlaceObject",
  5: "RemoveObject",
  6: "DefineBits",
  7: "DefineButton",
  8: "JPEGTables",
  9: "SetBackgroundColor",
  10: "DefineFont",
  11: "DefineText",
  12: "DoAction",
  13: "DefineFontInfo",
  14: "DefineSound",
  15: "StartSound",
  17: "DefineButtonSound",
  18: "SoundStreamHead",
  19: "SoundStreamBlock",
  20: "DefineBitsLossless",
  21: "DefineBitsJPEG2",
  22: "DefineShape2",
  24: "Protect",
  26: "PlaceObject2",
  28: "RemoveObject2",
  32: "DefineShape3",
  33: "DefineText2",
  34: "DefineButton2",
  35: "DefineBitsJPEG3",
  36: "DefineBitsLossless2",
  37: "DefineEditText",
  39: "DefineSprite",
  43: "FrameLabel",
  45: "SoundStreamHead2",
  46: "DefineMorphShape",
  48: "DefineFont2",
  56: "ExportAssets",
  57: "ImportAssets",
  59: "DoInitAction",
  62: "DefineFontInfo2",
  69: "FileAttributes",
  70: "PlaceObject3",
  71: "ImportAssets2",
  73: "DefineFontAlignZones",
  74: "CSMTextSettings",
  75: "DefineFont3",
  77: "Metadata",
  78: "DefineScalingGrid",
  83: "DefineShape4",
  84: "DefineMorphShape2",
  86: "DefineSceneAndFrameLabelData",
  88: "DefineFontName",
  90: "DefineBitsJPEG4",
  91: "DefineFont4",
};

export function tagName(code: number): string {
  return TAGS[code] ?? `Tag${code}`;
}

export interface Tag {
  code: number;
  /** offset del cuerpo del tag dentro de `data` */
  offset: number;
  length: number;
}

/**
 * Itera cabeceras de tag: `code = h >> 6`, `len = h & 0x3f`,
 * `0x3f` -> longitud larga u32. Termina en End (0) o al llegar a `end`.
 */
const u8 = (d: Uint8Array, p: number): number => d[p] ?? 0;

export function* iterTags(
  data: Uint8Array,
  pos: number,
  end: number,
): Generator<Tag> {
  while (pos < end) {
    const h = u8(data, pos) | (u8(data, pos + 1) << 8);
    pos += 2;
    const code = h >> 6;
    let length = h & 0x3f;
    if (length === 0x3f) {
      length =
        (u8(data, pos) |
          (u8(data, pos + 1) << 8) |
          (u8(data, pos + 2) << 16) |
          (u8(data, pos + 3) << 24)) >>>
        0;
      pos += 4;
    }
    yield { code, offset: pos, length };
    pos += length;
    if (code === 0) break;
  }
}
