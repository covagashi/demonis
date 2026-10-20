import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  useCallback,
  useState,
} from "react";

export interface SafeImageProps {
  src: string;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  /** Lo que se pinta si la imagen no existe (estado «sin assets»). */
  fallback: ReactNode;
}

/**
 * Imagen de assets con reserva. Un fallo que el navegador ya tenía en caché puede llegar antes de
 * que React escuche `error`, así que al montar se mira también `complete` y `naturalWidth`.
 */
export function SafeImage({
  src,
  className,
  style,
  fallback,
}: SafeImageProps): ReactElement {
  const [failed, setFailed] = useState<string | null>(null);
  const check = useCallback(
    (img: HTMLImageElement | null) => {
      if (img !== null && img.complete && img.naturalWidth === 0)
        setFailed(src);
    },
    [src],
  );
  if (failed === src) return <>{fallback}</>;
  return (
    <img
      ref={check}
      className={className}
      style={style}
      src={src}
      alt=""
      draggable={false}
      onError={() => setFailed(src)}
    />
  );
}
