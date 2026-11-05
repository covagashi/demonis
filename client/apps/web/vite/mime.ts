/** `Content-Type` de los assets que sirve `vite/assets.ts`. */

const MIME: Readonly<Record<string, string>> = {
  ".json": "application/json",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".mp3": "audio/mpeg",
};

/** `Content-Type` por extensión; `application/octet-stream` si no se conoce. */
export function assetMime(path: string): string {
  const dot = path.lastIndexOf(".");
  return (
    (dot === -1 ? undefined : MIME[path.slice(dot).toLowerCase()]) ??
    "application/octet-stream"
  );
}
