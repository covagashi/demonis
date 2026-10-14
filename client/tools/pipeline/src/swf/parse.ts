import { parseHeader } from "./header";
import { readCxForm, readMatrix, readRect, rectSizePx } from "./records";
import { iterTags, TAGS } from "./tags";
import type {
  ClipAction,
  PlaceRecord,
  SpriteDef,
  SpriteInfo,
  SwfFile,
} from "./types";

export interface ParseOptions {
  /** si es false no se guardan DoAction/DoInitAction ni acciones de clip */
  wantActions?: boolean;
}

const SOUND_RATES = [5512, 11025, 22050, 44100] as const;

function makeSprite(id: number, frameCount = 0): SpriteDef {
  return {
    id,
    frameCount,
    frames: [],
    labels: new Map(),
    frameActions: new Map(),
    clipActions: new Map(),
  };
}

export function parseSwf(raw: Buffer, opts: ParseOptions = {}): SwfFile {
  const wantActions = opts.wantActions !== false;
  const h = parseHeader(raw);
  const d = h.body;
  const enc = h.version >= 6 ? "utf8" : "latin1";

  const cstr = (p: number): [string, number] => {
    const e = d.indexOf(0, p);
    if (e < 0) throw new Error("cadena sin terminador NUL");
    return [d.toString(enc as BufferEncoding, p, e), e + 1];
  };

  const parsePlace = (pos: number, len: number, v3: boolean): PlaceRecord => {
    const end = pos + len;
    const f = d.readUInt8(pos);
    let p = pos + 1;
    let f2 = 0;
    if (v3) {
      f2 = d.readUInt8(p);
      p += 1;
    }
    const o: PlaceRecord = {
      depth: d.readUInt16LE(p),
      move: (f & 1) !== 0,
    };
    p += 2;
    if (v3 && f2 & 8) {
      const [s, np] = cstr(p);
      o.className = s;
      p = np;
    }
    if (f & 2) {
      o.characterId = d.readUInt16LE(p);
      p += 2;
    }
    if (f & 4) {
      const m = readMatrix(d, p);
      o.matrix = m.matrix;
      p = m.next;
    }
    if (f & 8) {
      const c = readCxForm(d, p, true);
      o.cxform = c.cx;
      p = c.next;
    }
    if (f & 16) {
      o.ratio = d.readUInt16LE(p);
      p += 2;
    }
    if (f & 32) {
      const [s, np] = cstr(p);
      o.name = s;
      p = np;
    }
    if (f & 64) {
      o.clipDepth = d.readUInt16LE(p);
      p += 2;
    }
    if (v3) {
      if (f2 & 1) {
        o.filtersPresent = true;
        if (!(f & 128)) p = end;
      }
      if (f2 & 2) {
        o.blendMode = d.readUInt8(p);
        p += 1;
      }
      if (f2 & 4) o.cacheAsBitmap = true;
    }
    if (f & 128 && p < end) {
      p += 2;
      p += 4;
      const evs: ClipAction[] = [];
      while (p + 4 <= end) {
        const ef = d.readUInt32LE(p);
        p += 4;
        if (ef === 0) break;
        const al = d.readUInt32LE(p);
        p += 4;
        evs.push({ eventFlags: ef, body: d.subarray(p, p + al) });
        p += al;
      }
      o.clipActions = evs;
    }
    return o;
  };

  const sw: SwfFile = {
    signature: h.signature,
    version: h.version,
    fileLength: h.fileLength,
    stageTwips: h.stageTwips,
    stagePx: rectSizePx(h.stageTwips),
    fps: h.fps,
    frameCount: h.frameCount,
    body: d,
    firstTagOffset: h.firstTagOffset,
    characters: new Map(),
    exports: new Map(),
    imports: [],
    initActions: new Map(),
    sounds: new Map(),
    bitmaps: new Map(),
    root: makeSprite(0),
  };

  const walk = (pos: number, end: number, spr: SpriteDef): void => {
    let frame = 0;
    const disp = new Map<number, PlaceRecord>();
    const frames: Map<number, PlaceRecord>[] = [];
    for (const t of iterTags(d, pos, end)) {
      const p = t.offset;
      const l = t.length;
      switch (t.code) {
        case 26:
        case 70: {
          const o = parsePlace(p, l, t.code === 70);
          const prev = disp.get(o.depth);
          if (o.move && prev !== undefined && o.characterId === undefined) {
            const merged: PlaceRecord = { ...prev, ...o, move: false };
            disp.set(o.depth, merged);
          } else if (o.move && prev !== undefined) {
            // reemplazo (move + carácter): el carácter nuevo hereda matriz, color, nombre y
            // máscara del anterior salvo lo que la etiqueta traiga (arakne: `modifyObject`).
            // `move` se conserva en true para marcar la instancia nueva (sprint 08).
            disp.set(o.depth, { ...prev, ...o, move: true });
          } else {
            disp.set(o.depth, o);
          }
          if (o.clipActions) {
            let byFrame = spr.clipActions.get(frame);
            if (!byFrame) {
              byFrame = new Map();
              spr.clipActions.set(frame, byFrame);
            }
            byFrame.set(o.depth, o.clipActions);
          }
          break;
        }
        case 28:
          disp.delete(d.readUInt16LE(p));
          break;
        case 5:
          disp.delete(d.readUInt16LE(p + 2));
          break;
        case 1: {
          frames.push(new Map(disp));
          frame += 1;
          break;
        }
        case 43: {
          const [lab] = cstr(p);
          spr.labels.set(frame, lab);
          break;
        }
        case 12:
          if (wantActions) {
            const list = spr.frameActions.get(frame) ?? [];
            list.push(d.subarray(p, p + l));
            spr.frameActions.set(frame, list);
          }
          break;
        case 59:
          if (wantActions) {
            sw.initActions.set(d.readUInt16LE(p), d.subarray(p + 2, p + l));
          }
          break;
        case 39: {
          const cid = d.readUInt16LE(p);
          const nf = d.readUInt16LE(p + 2);
          const s = makeSprite(cid, nf);
          const info: SpriteInfo = {
            kind: "sprite",
            tag: 39,
            sprite: s,
            tagOffset: p,
            tagLength: l,
          };
          sw.characters.set(cid, info);
          walk(p + 4, p + l, s);
          break;
        }
        case 56: {
          const n = d.readUInt16LE(p);
          let q = p + 2;
          for (let i = 0; i < n; i++) {
            const cid = d.readUInt16LE(q);
            q += 2;
            const [nm, nq] = cstr(q);
            q = nq;
            sw.exports.set(nm, cid);
          }
          break;
        }
        case 57:
        case 71: {
          const [url, uq] = cstr(p);
          let q = uq;
          if (t.code === 71) q += 2;
          const n = d.readUInt16LE(q);
          q += 2;
          for (let i = 0; i < n; i++) {
            const cid = d.readUInt16LE(q);
            q += 2;
            const [nm, nq] = cstr(q);
            q = nq;
            sw.imports.push({ url, id: cid, name: nm });
          }
          break;
        }
        case 2:
        case 22:
        case 32:
        case 83: {
          const cid = d.readUInt16LE(p);
          const { rect } = readRect(d, p + 2);
          sw.characters.set(cid, {
            kind: "shape",
            tag: t.code,
            boundsTwips: rect,
            tagOffset: p,
            tagLength: l,
          });
          break;
        }
        case 46:
        case 84: {
          const cid = d.readUInt16LE(p);
          const { rect } = readRect(d, p + 2);
          sw.characters.set(cid, {
            kind: "morph",
            tag: t.code,
            boundsTwips: rect,
            tagOffset: p,
            tagLength: l,
          });
          break;
        }
        case 6:
        case 21:
        case 35:
        case 90: {
          const cid = d.readUInt16LE(p);
          sw.characters.set(cid, {
            kind: "bitmap",
            tag: t.code,
            tagOffset: p,
            tagLength: l,
          });
          sw.bitmaps.set(cid, { tag: t.code });
          break;
        }
        case 20:
        case 36: {
          const cid = d.readUInt16LE(p);
          const format = d.readUInt8(p + 2);
          const width = d.readUInt16LE(p + 3);
          const height = d.readUInt16LE(p + 5);
          sw.characters.set(cid, {
            kind: "bitmap",
            tag: t.code,
            format,
            width,
            height,
            tagOffset: p,
            tagLength: l,
          });
          sw.bitmaps.set(cid, { tag: t.code, format, width, height });
          break;
        }
        case 14: {
          const cid = d.readUInt16LE(p);
          const fl = d.readUInt8(p + 2);
          const cnt = d.readUInt32LE(p + 3);
          const sound = {
            format: fl >> 4,
            rateHz: SOUND_RATES[(fl >> 2) & 3] ?? 0,
            is16bit: ((fl >> 1) & 1) === 1,
            stereo: (fl & 1) === 1,
            sampleCount: cnt,
            dataOffset: p + 7,
            dataLength: l - 7,
          };
          sw.characters.set(cid, {
            kind: "sound",
            tag: 14,
            ...sound,
            tagOffset: p,
            tagLength: l,
          });
          sw.sounds.set(cid, sound);
          break;
        }
        case 10:
        case 48:
        case 75: {
          const cid = d.readUInt16LE(p);
          let name = "";
          if (t.code !== 10) {
            const nl = d.readUInt8(p + 4);
            name = d.toString("latin1", p + 5, p + 5 + nl);
          }
          sw.characters.set(cid, {
            kind: "font",
            tag: t.code,
            name,
            tagOffset: p,
            tagLength: l,
          });
          break;
        }
        case 11:
        case 33:
        case 37: {
          const cid = d.readUInt16LE(p);
          const { rect } = readRect(d, p + 2);
          sw.characters.set(cid, {
            kind: t.code === 37 ? "edittext" : "text",
            tag: t.code,
            boundsTwips: rect,
            tagOffset: p,
            tagLength: l,
          });
          break;
        }
        case 34:
        case 7: {
          const cid = d.readUInt16LE(p);
          sw.characters.set(cid, {
            kind: "button",
            tag: t.code,
            tagOffset: p,
            tagLength: l,
          });
          break;
        }
        default:
          break;
      }
    }
    spr.frames = frames;
    spr.frameCount = spr.frameCount || frames.length;
  };

  walk(h.firstTagOffset, d.length, sw.root);
  return sw;
}

export { TAGS };
