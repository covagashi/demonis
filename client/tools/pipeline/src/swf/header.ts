import { inflateSync } from "node:zlib";

import { readRect } from "./records";
import type { Rect } from "./types";

export interface SwfHeader {
  signature: "FWS" | "CWS";
  version: number;
  fileLength: number;
  stageTwips: Rect;
  fps: number;
  frameCount: number;
  /** fichero completo descomprimido (cabecera + cuerpo) */
  body: Buffer;
  firstTagOffset: number;
}

export function parseHeader(raw: Buffer): SwfHeader {
  if (raw.length < 8) throw new Error("fichero demasiado corto para SWF");
  const sig = raw.toString("latin1", 0, 3);
  let signature: "FWS" | "CWS";
  let data: Buffer;
  if (sig === "FWS") {
    signature = "FWS";
    data = raw;
  } else if (sig === "CWS") {
    signature = "CWS";
    data = Buffer.concat([raw.subarray(0, 8), inflateSync(raw.subarray(8))]);
  } else if (sig === "ZWS") {
    throw new Error("ZWS no soportado");
  } else {
    throw new Error(`firma desconocida: ${JSON.stringify(sig)}`);
  }
  const version = data[3] ?? 0;
  const fileLength = data.readUInt32LE(4);
  const { rect, next } = readRect(data, 8);
  const fps = data.readUInt16LE(next) / 256;
  const frameCount = data.readUInt16LE(next + 2);
  return {
    signature,
    version,
    fileLength,
    stageTwips: rect,
    fps,
    frameCount,
    body: data,
    firstTagOffset: next + 4,
  };
}
