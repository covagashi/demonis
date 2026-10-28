/**
 * URL base de distribución (sprint 31): `https://` en producción; `http://` solo hacia
 * `127.0.0.1` o `localhost` (tests). Se devuelve sin barra final.
 */

export function normalizeBaseUrl(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.username !== "" || url.password !== "") return null;
  if (url.search !== "" || url.hash !== "") return null;
  const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (url.protocol === "http:" ? !local : url.protocol !== "https:") {
    return null;
  }
  const path = url.pathname.replace(/\/+$/, "");
  return `${url.origin}${path}`;
}
