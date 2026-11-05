/**
 * Registro del service worker de los assets (sprint 37, T3) antes de cargar el renderer: así las
 * primeras peticiones (`lang`, pantalla de login) ya pasan por la caché. Si el navegador no tiene
 * service worker (Firefox en una ventana privada) o no toma el control a tiempo, el juego sigue con
 * el árbol de rutas y la caché HTTP normal.
 */

/** Espera máxima a que el worker recién instalado controle la página. */
export const CONTROL_TIMEOUT_MS = 4000;

export async function startServiceWorker(opts: {
  enabled: boolean;
  /** Ruta de los assets en este origen (`/assets/`); con una URL de otro origen no se registra. */
  assetsPath: string | null;
}): Promise<boolean> {
  const container = navigator.serviceWorker;
  if (!opts.enabled || opts.assetsPath === null || container === undefined) {
    return false;
  }
  try {
    await container.register(
      `/sw.js?assets=${encodeURIComponent(opts.assetsPath)}`,
      { scope: "/" },
    );
    if (container.controller !== null) return true;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, CONTROL_TIMEOUT_MS);
      container.addEventListener(
        "controllerchange",
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
    });
    return container.controller !== null;
  } catch (err) {
    console.error(
      "sw: sin service worker",
      err instanceof Error ? err.name : typeof err,
    );
    return false;
  }
}

/** Ruta de `assetsBaseUrl` si es del mismo origen que la página; si no, `null`. */
export function sameOriginPath(
  assetsBaseUrl: string,
  origin: string,
): string | null {
  const url = new URL(assetsBaseUrl, origin);
  return url.origin === origin ? url.pathname : null;
}
