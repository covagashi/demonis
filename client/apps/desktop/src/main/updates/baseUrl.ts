/**
 * URL base de las actualizaciones (sprint 31, T5). En producción tiene que ser `https://`; con
 * `http://` solo se acepta `127.0.0.1` o `localhost` (tests). Comparte la regla con
 * `release-build` y con `openDownload`.
 */

export function isAllowedUpdateUrl(url: URL): boolean {
  if (url.protocol === "https:") return true;
  return (
    url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost")
  );
}

/** Base normalizada (sin barra final, sin consulta ni fragmento) o `null` si no se admite. */
export function normalizeBaseUrl(
  raw: string | null | undefined,
): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!isAllowedUpdateUrl(url)) return null;
  if (url.username !== "" || url.password !== "") return null;
  if (url.search !== "" || url.hash !== "") return null;
  return url.href.replace(/\/+$/, "");
}
