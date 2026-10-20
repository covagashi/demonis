import { t } from "@dc/ui";
import { type ReactElement, useCallback, useEffect, useState } from "react";

import styles from "./LoginScreen.module.css";
import shared from "./preGame.module.css";

/** Paso automático del carrusel (maqueta: 6,5 s). */
export const SLIDE_MS = 6500;

function prefersReducedMotion(): boolean {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Carrusel del login con las ilustraciones de `loadingbanners/` (maqueta `.lg-art`): flechas,
 * puntos, paso automático que se para con el ratón encima. Una ilustración que no carga se
 * salta; sin ninguna, queda el fondo de madera (estado «sin assets», ver docs/backlog.md).
 */
export function LoginCarousel({
  slides,
}: {
  slides: readonly string[];
}): ReactElement {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [broken, setBroken] = useState<ReadonlySet<number>>(() => new Set());
  const count = slides.length;
  const show = useCallback(
    (i: number) => setCurrent(count === 0 ? 0 : (i + count) % count),
    [count],
  );

  const empty = count === 0 || broken.size === count;
  // Sin ilustraciones que enseñar («sin assets») no hay nada que pasar.
  useEffect(() => {
    if (paused || empty || count < 2 || prefersReducedMotion()) return;
    const timer = setInterval(
      () => setCurrent((c) => (c + 1) % count),
      SLIDE_MS,
    );
    return () => clearInterval(timer);
  }, [paused, empty, count]);
  return (
    <section
      className={styles.art}
      aria-roledescription="carrusel"
      aria-label={t("login.carousel")}
      data-empty={empty || undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {slides.map((src, i) =>
        broken.has(i) ? null : (
          <img
            key={src}
            className={styles.slide}
            data-on={i === current || undefined}
            src={src}
            alt=""
            draggable={false}
            onError={() => setBroken((b) => new Set(b).add(i))}
            // Un fallo ya en caché puede llegar antes que el oyente de `error`.
            ref={(img) => {
              if (img?.complete === true && img.naturalWidth === 0)
                setBroken((b) => (b.has(i) ? b : new Set(b).add(i)));
            }}
          />
        ),
      )}
      {count > 1 && (
        <>
          <button
            type="button"
            className={`${shared.turn} ${styles.prev}`}
            aria-label={t("login.carousel.prev")}
            onClick={() => show(current - 1)}
          >
            ‹
          </button>
          <div className={styles.dots}>
            {slides.map((src, i) => (
              <button
                key={src}
                type="button"
                aria-label={t("login.carousel.slide", { n: i + 1 })}
                aria-current={i === current}
                onClick={() => show(i)}
              />
            ))}
          </div>
          <button
            type="button"
            className={`${shared.turn} ${styles.next}`}
            aria-label={t("login.carousel.next")}
            onClick={() => show(current + 1)}
          >
            ›
          </button>
        </>
      )}
    </section>
  );
}
