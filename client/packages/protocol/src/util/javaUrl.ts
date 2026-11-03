/**
 * Ayudas de codificación estilo `java.net.URLEncoder`/`URLDecoder` (sprint 27, T3).
 *
 * `ZHA` codifica con `URLEncoder.encode(s, UTF-8).replace("+", "%20")`
 * (`feature/achievements/AchievementRuntime.java:200`), así que un `+` literal del texto llega como
 * `%2B` y los espacios como `%20`. Otros paquetes de Demonis no hacen el reemplazo (el espacio llega
 * como `+`). `decodeJavaUrl` cubre los dos casos porque un `+` literal siempre llega codificado.
 */

/** `+` a espacio y después `decodeURIComponent`. Una secuencia `%` inválida deja el texto tal cual. */
export function decodeJavaUrl(text: string): string {
  const spaced = text.replace(/\+/g, " ");
  try {
    return decodeURIComponent(spaced);
  } catch {
    return text;
  }
}

/**
 * Codifica un argumento que el servidor lee con `URLDecoder.decode(s, UTF-8)`
 * (`AchievementRuntime.java:217`): `encodeURIComponent` escribe el espacio como `%20` y el `+`
 * como `%2B`, así que el servidor lo recupera tal cual.
 */
export function encodeJavaUrlQuery(text: string): string {
  return encodeURIComponent(text);
}
