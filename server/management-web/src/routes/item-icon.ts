/*
Script/File: item-icon.ts
Description: Icône PNG d'un objet depuis les clips SWF du client Retro — port de api-item-icon.php.
*/

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { Router } from 'express';
import { config } from '../config.ts';
import { type Bitmap, clientMetadata, swfBitmap } from '../bestiary-smartloot.ts';
import { getField, validateInt, wrap } from '../http.ts';

const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}

function crc32(buf: Buffer): number {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'latin1');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([length, typeBuf, data, crc]);
}

export function encodePng(image: Bitmap): Buffer {
  const { width, height, rgba } = image;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // profondeur
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filtre None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function sendPng(res: Parameters<Parameters<Router['get']>[1]>[1], body: Buffer): void {
  res.set('Content-Type', 'image/png');
  res.set('Cache-Control', 'private, max-age=3600');
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(body);
}

const router = Router();

router.all(
  '/',
  wrap((req, res) => {
    if (req.method !== 'GET') {
      res.status(405).end();
      return;
    }
    const id = validateInt(getField(req, 'id'));
    const entry =
      id !== null && id >= 1 && id <= 1_000_000 ? clientMetadata().items?.[String(id)] : undefined;
    if (!entry) {
      res.status(404).end();
      return;
    }
    const type = Math.trunc(Number(entry.type ?? 0)) || 0;
    const gfx = Math.trunc(Number(entry.gfx ?? 0)) || 0;
    if (type < 1 || gfx < 1) {
      res.status(404).end();
      return;
    }
    const swfPath =
      config.clientDir !== ''
        ? path.join(
            config.clientDir,
            'resources',
            'app',
            'retroclient',
            'clips',
            'items',
            String(type),
            `${gfx}.swf`,
          )
        : '';
    const exists = swfPath !== '' && fs.existsSync(swfPath) && fs.statSync(swfPath).isFile();
    let cache = '';
    if (exists) {
      const hash = crypto.createHash('sha256').update(fs.readFileSync(swfPath)).digest('hex');
      cache = path.join(config.runtimeDir, 'smartloot-icon-cache', `${hash}.png`);
      if (fs.existsSync(cache)) {
        sendPng(res, fs.readFileSync(cache));
        return;
      }
    }
    const image = exists ? swfBitmap(fs.readFileSync(swfPath)) : null;
    if (!image) {
      res.status(404).end();
      return;
    }
    const png = encodePng(image);
    if (cache !== '') {
      try {
        fs.mkdirSync(path.dirname(cache), { recursive: true });
        fs.writeFileSync(cache, png);
      } catch {
        // cache facultatif
      }
    }
    sendPng(res, png);
  }),
);

export default router;
