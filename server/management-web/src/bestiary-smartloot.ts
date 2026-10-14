/*
Script/File: bestiary-smartloot.ts
Description: Adaptateur lecture Smart Loot du Bestiaire + décodage bitmap SWF des icônes — port de bestiary-smartloot.php.
Les règles en base restent la seule source de vérité ; les icônes réutilisent les assets client.
*/

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { decode as decodeJpeg } from 'jpeg-js';
import { config } from './config.ts';
import { type Db, type Row, placeholders, rows, tableExists } from './db.ts';
import { readProperties } from './properties.ts';
import { toFloat, toInt } from './http.ts';

export interface ClientItemMeta {
  type?: number;
  gfx?: number;
  level?: number;
  [key: string]: unknown;
}

export interface ClientMetadata {
  items?: Record<string, ClientItemMeta>;
  types?: Record<string, string>;
  frigost_bosses?: number[];
  [key: string]: unknown;
}

let metadataCache: ClientMetadata | null = null;

export function clientMetadata(): ClientMetadata {
  if (metadataCache !== null) return metadataCache;
  const file = path.join(config.dataDir, 'smartloot-client-metadata.json');
  let data: ClientMetadata = {};
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed))
        data = parsed as ClientMetadata;
    } catch {
      data = {};
    }
  }
  metadataCache = data;
  return data;
}

export interface SmartContext {
  enabled: boolean;
  multiplier: number;
  respectProspecting: boolean;
  pityThreshold: number;
  boss: boolean;
}

export function smartContext(monsterId: number): SmartContext {
  const cfg = readProperties(config.gameConfig);
  const lower = (v: string | undefined, fallback: string) => (v ?? fallback).trim().toLowerCase();
  const bosses = clientMetadata().frigost_bosses;
  return {
    enabled:
      lower(cfg['loot.global.enabled'], 'false') === 'true' &&
      lower(cfg['loot.global.mode'], '') === 'provenance',
    multiplier: toFloat(cfg['loot.global.rate'] ?? 1),
    respectProspecting: lower(cfg['loot.global.respectProspecting'], 'true') === 'true',
    pityThreshold: Math.max(0, toInt(cfg['loot.global.pity.threshold'] ?? 0)),
    boss: Array.isArray(bosses) && bosses.includes(monsterId),
  };
}

const EQUIPMENT_TYPES = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 19, 20, 21, 22, 82]);

export async function smartEnrich(db: Db, list: Row[], monsterId: number): Promise<Row[]> {
  const metadata = clientMetadata();
  const context = smartContext(monsterId);
  const ids = [...new Set(list.map((r) => toInt(r.item_template_id)))];
  const items = new Map<number, Row>();
  if (ids.length > 0 && (await tableExists(db, 'item_template'))) {
    const found = await rows(
      db,
      `SELECT id,name,type,level,conditions FROM item_template WHERE id IN (${placeholders(ids.length)})`,
      ids,
    );
    for (const item of found) items.set(toInt(item.id), item);
  }
  const excludedItems = new Set<number>();
  let monsterExcluded = false;
  if (await tableExists(db, 'smart_loot_exclusions')) {
    for (const x of await rows(db, 'SELECT entity_type,entity_id FROM smart_loot_exclusions')) {
      if (x.entity_type === 'item') excludedItems.add(toInt(x.entity_id));
      if (x.entity_type === 'monster' && toInt(x.entity_id) === monsterId) monsterExcluded = true;
    }
  }
  for (const r of list) {
    const id = toInt(r.item_template_id);
    const item = items.get(id) ?? null;
    const meta = metadata.items?.[String(id)];
    const type = item ? toInt(item.type) : null;
    r.item_name = item?.name ?? r.item_name ?? null;
    r.item_level = item ? toInt(item.level) : null;
    r.item_client_level = meta?.level !== undefined && meta.level !== null ? toInt(meta.level) : null;
    r.item_type = type;
    r.item_equipment = item !== null && type !== null && EQUIPMENT_TYPES.has(type);
    r.item_type_name = metadata.types?.[item ? String(toInt(item.type)) : ''] ?? null;
    r.item_conditions = item?.conditions ?? null;
    r.item_missing = item === null;
    r.item_icon = meta !== undefined && item ? `/api/item-icon?id=${id}` : null;
    r.excluded = monsterExcluded || excludedItems.has(id);
    r.effective_enabled = toInt(r.enabled) === 1 && context.enabled && !r.excluded && !r.item_missing;
  }
  return list;
}

// ---------------------------------------------------------------------------
// Décodage SWF → bitmap RGBA (bitmaps existants uniquement ; vecteurs = repli UI)
// ---------------------------------------------------------------------------

export interface Bitmap {
  width: number;
  height: number;
  rgba: Buffer;
}

function inflate(data: Buffer, maxOutput: number): Buffer | null {
  try {
    return zlib.inflateSync(data, { maxOutputLength: maxOutput });
  } catch {
    return null;
  }
}

function jpegToBitmap(imageBytes: Buffer): Bitmap | null {
  try {
    const decoded = decodeJpeg(imageBytes, { useTArray: true, maxMemoryUsageInMB: 64 });
    if (decoded.width > 1024 || decoded.height > 1024) return null;
    return { width: decoded.width, height: decoded.height, rgba: Buffer.from(decoded.data) };
  } catch {
    return null;
  }
}

export function swfBitmap(bytes: Buffer): Bitmap | null {
  if (bytes.length < 16 || bytes.length > 8_000_000) return null;
  const sig = bytes.subarray(0, 3).toString('latin1');
  let body: Buffer;
  if (sig === 'CWS') {
    const inflated = inflate(bytes.subarray(8), 32_000_000);
    if (inflated === null) return null;
    body = inflated;
  } else if (sig === 'FWS') {
    body = bytes.subarray(8);
  } else {
    return null;
  }
  if (body.length < 5) return null;

  const bits = body[0]! >> 3;
  let offset = Math.ceil((5 + 4 * bits) / 8) + 4;
  while (offset + 2 <= body.length) {
    const header = body.readUInt16LE(offset);
    offset += 2;
    const tag = header >> 6;
    let len = header & 63;
    if (len === 63) {
      if (offset + 4 > body.length) return null;
      len = body.readUInt32LE(offset);
      offset += 4;
    }
    if (len < 0 || offset + len > body.length) return null;
    const payload = body.subarray(offset, offset + len);
    offset += len;

    if ((tag === 21 || tag === 35) && len >= 6) {
      const start = tag === 35 ? 6 : 2;
      const length = tag === 35 ? payload.readUInt32LE(2) : len - 2;
      if (length > len - start) return null;
      const imageBytes = payload.subarray(start, start + length);
      const image = jpegToBitmap(imageBytes);
      if (image) {
        if (tag === 35 && start + length < len) {
          const alpha = inflate(payload.subarray(start + length), 1_048_576);
          const { width: w, height: h } = image;
          if (alpha === null || alpha.length !== w * h) return null;
          for (let i = 0; i < w * h; i++) image.rgba[i * 4 + 3] = alpha[i]!;
        }
        return image;
      }
    }
    if ((tag === 20 || tag === 36) && len >= 8) {
      const format = payload[2]!;
      const w = payload.readUInt16LE(3);
      const h = payload.readUInt16LE(5);
      if (w < 1 || h < 1 || w > 1024 || h > 1024) return null;
      const palette = format === 3 ? payload[7]! + 1 : 0;
      const raw = inflate(payload.subarray(format === 3 ? 8 : 7), 5_000_000);
      if (raw === null) return null;
      if (format !== 3 && format !== 5) return null;
      const stride = format === 3 ? Math.ceil(w / 4) * 4 : w * 4;
      const colorSize = tag === 36 ? 4 : 3;
      const base = palette * colorSize;
      if (raw.length < base + stride * h) return null;
      const rgba = Buffer.alloc(w * h * 4);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let r: number, g: number, b: number, a: number;
          if (format === 3) {
            const idx = raw[base + y * stride + x]!;
            if (idx >= palette) return null;
            const p = idx * colorSize;
            r = raw[p]!;
            g = raw[p + 1]!;
            b = raw[p + 2]!;
            a = tag === 36 ? raw[p + 3]! : 255;
          } else {
            const p = y * stride + x * 4;
            a = tag === 36 ? raw[p]! : 255;
            r = raw[p + 1]!;
            g = raw[p + 2]!;
            b = raw[p + 3]!;
          }
          if (tag === 36 && a > 0 && a < 255) {
            r = Math.min(255, Math.round((r * 255) / a));
            g = Math.min(255, Math.round((g * 255) / a));
            b = Math.min(255, Math.round((b * 255) / a));
          }
          const o = (y * w + x) * 4;
          rgba[o] = r;
          rgba[o + 1] = g;
          rgba[o + 2] = b;
          rgba[o + 3] = a;
        }
      }
      return { width: w, height: h, rgba };
    }
    if (tag === 0) break;
  }
  return null;
}
