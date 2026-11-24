import { useEffect, useState } from "react";

/** Primera URL de `candidates` que carga como imagen; `null` mientras se prueba o si ninguna. */
export function useFaceUrl(
  candidates: readonly string[] | null,
): string | null {
  const key = candidates === null ? "" : candidates.join("\n");
  const [found, setFound] = useState<{ key: string; url: string | null }>({
    key: "",
    url: null,
  });
  useEffect(() => {
    if (key === "") return;
    let cancelled = false;
    const urls = key.split("\n");
    const tryAt = (i: number): void => {
      const url = urls[i];
      if (url === undefined) {
        if (!cancelled) setFound({ key, url: null });
        return;
      }
      const img = new Image();
      img.onload = () => {
        if (!cancelled) setFound({ key, url });
      };
      img.onerror = () => {
        if (!cancelled) tryAt(i + 1);
      };
      img.src = url;
    };
    tryAt(0);
    return () => {
      cancelled = true;
    };
  }, [key]);
  return found.key === key ? found.url : null;
}
