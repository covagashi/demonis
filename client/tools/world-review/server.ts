/**
 * Servidor de desarrollo del arnés: Vite para la página y `/assets/` y `/fixtures/` servidos
 * desde `assets-out/` y `fixtures/` del repositorio.
 */

import { createReadStream, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { createServer, type Plugin, type ViteDevServer } from "vite";

const HERE = fileURLToPath(new URL(".", import.meta.url));
export const REPO = resolve(HERE, "../..");

const TYPES: Record<string, string> = {
  ".json": "application/json",
  ".webp": "image/webp",
  ".png": "image/png",
};

function staticDir(prefix: string, dir: string): Plugin {
  const root = resolve(dir);
  return {
    name: `static:${prefix}`,
    configureServer(server) {
      server.middlewares.use(prefix, (req, res, next) => {
        const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
        const file = normalize(join(root, path));
        if (!file.startsWith(root + sep)) return next();
        let size: number;
        try {
          const st = statSync(file);
          if (!st.isFile()) return next();
          size = st.size;
        } catch {
          res.statusCode = 404;
          res.end();
          return;
        }
        res.setHeader(
          "Content-Type",
          TYPES[extname(file)] ?? "application/octet-stream",
        );
        res.setHeader("Content-Length", String(size));
        createReadStream(file).pipe(res);
      });
    },
  };
}

/** `extra`: más carpetas servidas tal cual, `{ "/refs": "<ruta>" }` (comparación de T8). */
export async function startReviewServer(
  extra: Record<string, string> = {},
): Promise<{
  url: string;
  server: ViteDevServer;
}> {
  const server = await createServer({
    configFile: false,
    root: HERE,
    logLevel: "warn",
    server: { host: "127.0.0.1", port: 0, strictPort: false },
    plugins: [
      // `DC_REVIEW_ASSETS`: otra salida del pipeline (comparar dos pasadas, revisión final del sprint 12).
      staticDir(
        "/assets",
        process.env.DC_REVIEW_ASSETS ?? join(REPO, "assets-out"),
      ),
      staticDir("/fixtures", join(REPO, "fixtures")),
      ...Object.entries(extra).map(([prefix, dir]) => staticDir(prefix, dir)),
    ],
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (url === undefined) throw new Error("vite no da URL local");
  return { url, server };
}
