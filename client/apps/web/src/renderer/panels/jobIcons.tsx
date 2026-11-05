/**
 * Iconos del panel Oficios (sprint 21, T8): el medallón del oficio (`icons/jobs/<g>.svg`, con `g`
 * de `lang.jobs.J[id]`) y los objetos de recursos, recetas e ingredientes. Los objetos salen de
 * los atlas `items/<tipo>-64.{json,webp}` del pipeline: el tipo es `lang.items.I.u[id].t` y el
 * cuadro, su `g` (gfx). Cada atlas se pide una sola vez y se pinta como fondo recortado.
 */

import type { LangData } from "@dc/game-core";
import type { ReactElement } from "react";
import { useEffect, useState } from "react";

interface Frame {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

interface Atlas {
  readonly image: string;
  readonly width: number;
  readonly frames: ReadonlyMap<number, Frame>;
}

interface AtlasJson {
  frames: Record<string, { frame: { x: number; y: number; w: number } }>;
  meta: { image: string; size: { w: number } };
}

const cache = new Map<string, Promise<Atlas | null>>();

function loadAtlas(baseUrl: string, type: number): Promise<Atlas | null> {
  const url = `${baseUrl}items/${type}-64.json`;
  let promise = cache.get(url);
  if (promise === undefined) {
    promise = fetch(url)
      .then((res) => (res.ok ? (res.json() as Promise<AtlasJson>) : null))
      .then((json): Atlas | null => {
        if (json === null) return null;
        const frames = new Map<number, Frame>();
        for (const [key, value] of Object.entries(json.frames)) {
          frames.set(Number(key), {
            x: value.frame.x,
            y: value.frame.y,
            size: value.frame.w,
          });
        }
        return {
          image: `${baseUrl}items/${json.meta.image}`,
          width: json.meta.size.w,
          frames,
        };
      })
      .catch(() => null);
    cache.set(url, promise);
  }
  return promise;
}

function itemInfo(
  lang: LangData,
  itemId: number,
): { type: number; gfx: number } | null {
  const items = lang.items as
    | { I?: { u?: Record<string, { t?: unknown; g?: unknown }> } }
    | undefined;
  const entry = items?.I?.u?.[String(itemId)];
  return typeof entry?.t === "number" && typeof entry.g === "number"
    ? { type: entry.t, gfx: entry.g }
    : null;
}

/** Icono de un objeto del atlas de su tipo, a `size` unidades lógicas de lado. */
export function JobItemIcon({
  baseUrl,
  lang,
  itemId,
  size,
}: {
  baseUrl: string;
  lang: LangData;
  itemId: number;
  size: number;
}): ReactElement | null {
  const info = itemInfo(lang, itemId);
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const type = info?.type ?? null;
  useEffect(() => {
    if (type === null) return;
    let alive = true;
    void loadAtlas(baseUrl, type).then((loaded) => {
      if (alive) setAtlas(loaded);
    });
    return () => {
      alive = false;
    };
  }, [baseUrl, type]);
  const frame = info === null ? undefined : atlas?.frames.get(info.gfx);
  if (atlas === null || frame === undefined) return null;
  const scale = size / frame.size;
  return (
    <span
      aria-hidden="true"
      style={{
        display: "block",
        width: `calc(${size} * var(--u))`,
        height: `calc(${size} * var(--u))`,
        backgroundImage: `url(${atlas.image})`,
        backgroundRepeat: "no-repeat",
        backgroundSize: `calc(${atlas.width * scale} * var(--u)) auto`,
        backgroundPosition: `calc(${-frame.x * scale} * var(--u)) calc(${-frame.y * scale} * var(--u))`,
      }}
    />
  );
}

/** Medallón del oficio (`icons/jobs/<gfx>.svg`). */
export function JobMedallion({
  baseUrl,
  gfx,
}: {
  baseUrl: string;
  gfx: number;
}): ReactElement {
  return (
    <img src={`${baseUrl}icons/jobs/${gfx}.svg`} alt="" draggable={false} />
  );
}
