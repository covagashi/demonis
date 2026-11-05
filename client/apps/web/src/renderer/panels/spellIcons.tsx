/**
 * Iconos de hechizo del atlas `spellicons/up-64.webp` (sprint 6, atlas de `clips/spells/icons/up`):
 * el JSON da el cuadro de cada icono por id (`SpellRow.iconId`, `spells.S[id].i.up`). Se pinta como
 * fondo recortado para no crear una imagen por hechizo.
 */

import type { QuickBarAtlasIcon } from "@dc/ui";
import type { ReactElement } from "react";
import { useEffect, useState } from "react";

interface Atlas {
  readonly image: string;
  readonly width: number;
  readonly frames: ReadonlyMap<number, { x: number; y: number; size: number }>;
}

const ATLAS_NAME = "up-64";
const cache = new Map<string, Promise<Atlas | null>>();

interface AtlasJson {
  frames: Record<string, { frame: { x: number; y: number; w: number } }>;
  meta: { image: string; size: { w: number } };
}

function loadAtlas(baseUrl: string): Promise<Atlas | null> {
  const url = `${baseUrl}spellicons/${ATLAS_NAME}.json`;
  let promise = cache.get(url);
  if (promise === undefined) {
    promise = fetch(url)
      .then((res) => (res.ok ? (res.json() as Promise<AtlasJson>) : null))
      .then((json): Atlas | null => {
        if (json === null) return null;
        const frames = new Map<
          number,
          { x: number; y: number; size: number }
        >();
        for (const [key, value] of Object.entries(json.frames)) {
          frames.set(Number(key), {
            x: value.frame.x,
            y: value.frame.y,
            size: value.frame.w,
          });
        }
        return {
          image: `${baseUrl}spellicons/${json.meta.image}`,
          width: json.meta.size.w,
          frames,
        };
      })
      .catch(() => null);
    cache.set(url, promise);
  }
  return promise;
}

/** Atlas de iconos cargado (o `null` mientras llega o si no existe). */
export function useSpellIconAtlas(baseUrl: string): Atlas | null {
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  useEffect(() => {
    let alive = true;
    void loadAtlas(baseUrl).then((loaded) => {
      if (alive) setAtlas(loaded);
    });
    return () => {
      alive = false;
    };
  }, [baseUrl]);
  return atlas;
}

/** Recorte del atlas para la barra de accesos rápidos (`QuickBarAtlasIcon`); `null` sin cuadro. */
export function spellAtlasCrop(
  atlas: Atlas | null,
  iconId: number,
  colors: readonly [number, number] | null = null,
): QuickBarAtlasIcon | null {
  const frame = atlas?.frames.get(iconId);
  if (atlas === null || frame === undefined) return null;
  return {
    image: atlas.image,
    atlasWidth: atlas.width,
    x: frame.x,
    y: frame.y,
    size: frame.size,
    colors,
  };
}

/** Icono recortado del atlas a `size` unidades lógicas de lado; vacío si falta el cuadro. */
export function SpellIcon({
  atlas,
  iconId,
  size,
}: {
  atlas: Atlas | null;
  iconId: number;
  size: number;
}): ReactElement | null {
  const frame = atlas?.frames.get(iconId);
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

/** Icono suelto de hechizo (catálogo moderno del sprint 28) a `size` unidades lógicas de lado. */
export function SpellFileIcon({
  src,
  size,
}: {
  src: string;
  size: number;
}): ReactElement {
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{
        display: "block",
        width: `calc(${size} * var(--u))`,
        height: `calc(${size} * var(--u))`,
        objectFit: "contain",
      }}
    />
  );
}
