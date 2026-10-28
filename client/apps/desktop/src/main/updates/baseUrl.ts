/**
 * URL base de las actualizaciones (sprint 31, T5). En producción tiene que ser `https://`; con
 * `http://` solo se acepta `127.0.0.1` o `localhost` (tests). La base se normaliza con
 * `normalizeBaseUrl` de `../assets/baseUrl`; aquí solo se valida una URL de descarga.
 */

export function isAllowedUpdateUrl(url: URL): boolean {
  if (url.protocol === "https:") return true;
  return (
    url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost")
  );
}
