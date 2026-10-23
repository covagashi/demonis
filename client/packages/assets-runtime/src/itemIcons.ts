/**
 * Resolutor de iconos de objeto (sprint 21, T6). `assets-out/items/<tipo>-64.webp` es un atlas por
 * tipo de objeto (`lang.items.I.u[id].t`) con un frame por gfx (`lang.items.I.u[id].g`), según la
 * etapa `shapes` del pipeline (`sprints/sprint-07-pipeline-formas.md`, «Iconos, artworks y UI»).
 *
 * La biblioteca recorta cada frame a una URL de datos (PNG), de modo que cualquier consumidor puede
 * usarla como `src` de una imagen (`ItemSlot`, barra de accesos, botín). `url` es síncrona: devuelve
 * `null` mientras el atlas no ha llegado, lo pide en segundo plano y avisa a los suscriptores al
 * terminar. Un atlas o un gfx que no existen se recuerdan como ausentes (sin reintentos).
 */

export interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Entrada y salida de la biblioteca; el cargador de producción usa `fetch` y un `canvas`. */
export interface ItemIconLoader {
  json(url: string): Promise<unknown>;
  /** Recorta cada frame de la imagen del atlas y devuelve su URL de datos por nombre de frame. */
  crop(
    imageUrl: string,
    frames: ReadonlyMap<string, AtlasFrame>,
  ): Promise<ReadonlyMap<string, string>>;
}

export interface ItemIconLibraryOptions {
  loader?: ItemIconLoader;
  /** Lado del atlas: 64 (por defecto) o 128. */
  size?: 64 | 128;
  warn?: (message: string) => void;
}

export interface ItemIconLibrary {
  /** URL de datos del icono del gfx de ese tipo, o `null` si aún no está (o no existe). */
  url(typeId: number, gfx: number): string | null;
  /** Se llama cada vez que llega un atlas; devuelve la función que cancela. */
  subscribe(listener: () => void): () => void;
  /** Crece con cada atlas que llega: sirve de instantánea para `useSyncExternalStore`. */
  version(): number;
}

type Atlas = ReadonlyMap<string, string> | "loading" | "missing";

/** Frames de un JSON de atlas (`frames[nombre].frame = {x, y, w, h}`). */
export function atlasFrames(data: unknown): Map<string, AtlasFrame> {
  const out = new Map<string, AtlasFrame>();
  const frames = (data as { frames?: unknown } | null)?.frames;
  if (typeof frames !== "object" || frames === null) return out;
  for (const [name, entry] of Object.entries(frames)) {
    const f = (entry as { frame?: Partial<AtlasFrame> } | null)?.frame;
    if (
      f !== undefined &&
      typeof f.x === "number" &&
      typeof f.y === "number" &&
      typeof f.w === "number" &&
      typeof f.h === "number"
    ) {
      out.set(name, { x: f.x, y: f.y, w: f.w, h: f.h });
    }
  }
  return out;
}

function createDomItemIconLoader(): ItemIconLoader {
  return {
    async json(url) {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al pedir ${url}`);
      }
      return response.json() as Promise<unknown>;
    },
    async crop(imageUrl, frames) {
      const response = await fetch(imageUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} al pedir ${imageUrl}`);
      }
      const bitmap = await createImageBitmap(await response.blob());
      const out = new Map<string, string>();
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (ctx === null) throw new Error("sin contexto 2d");
        for (const [name, f] of frames) {
          canvas.width = f.w;
          canvas.height = f.h;
          ctx.clearRect(0, 0, f.w, f.h);
          ctx.drawImage(bitmap, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
          out.set(name, canvas.toDataURL("image/png"));
        }
      } finally {
        bitmap.close();
      }
      return out;
    },
  };
}

/** `baseUrl` termina en `/` (por ejemplo `window.dc.assetsBaseUrl`, `"dca://assets/"`). */
export function createItemIconLibrary(
  baseUrl: string,
  options: ItemIconLibraryOptions = {},
): ItemIconLibrary {
  const loader = options.loader ?? createDomItemIconLoader();
  const size = options.size ?? 64;
  const warn = options.warn ?? ((m: string) => console.warn(m));
  const atlases = new Map<number, Atlas>();
  const listeners = new Set<() => void>();
  let version = 0;

  const load = async (typeId: number): Promise<void> => {
    const base = `${baseUrl}items/${typeId}-${size}`;
    try {
      const frames = atlasFrames(await loader.json(`${base}.json`));
      atlases.set(typeId, await loader.crop(`${base}.webp`, frames));
    } catch (error) {
      atlases.set(typeId, "missing");
      warn(
        `items: sin atlas de iconos del tipo ${typeId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    version++;
    for (const listener of [...listeners]) listener();
  };

  return {
    url(typeId, gfx) {
      const atlas = atlases.get(typeId);
      if (atlas === undefined) {
        atlases.set(typeId, "loading");
        void load(typeId);
        return null;
      }
      if (atlas === "loading" || atlas === "missing") return null;
      return atlas.get(String(gfx)) ?? null;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    version: () => version,
  };
}
