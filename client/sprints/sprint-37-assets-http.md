# Sprint 37: assets por HTTP

**Estado:** HECHO (5-nov-2026, informe en `reports/sprint-37.md`). Fase W3. **Depende de:** sprint 36.
**Ejecutor:** SONNET.

## Objetivo

Que entrar a jugar desde el navegador cueste pocos segundos aunque `assets-out` pese 2,5 GB:
el jugador descarga solo lo que usa y lo guarda en caché.

## Lectura

- `../apps/desktop/src/main/assets/` (servidor `dca://`, manifiesto con hashes, descargador).
- `../packages/assets-runtime/src/` (cómo pide el renderer tiles, sprites, fondos y audio).
- `../assets-out/manifest.json` y `../assets-out/_build/census-summary.txt`.

## Tareas

- **T1. Publicación.** Etapa del pipeline que copia `assets-out` a una carpeta servible con
  nombres por hash del contenido (caché inmutable de un año) y un índice pequeño sin caché.
- **T2. Compresión.** Brotli o gzip para JSON y texto; revisar que las imágenes ya van en un
  formato comprimido (WebP o AVIF) y medir cuánto bajarían las que no.
- **T3. Caché en el navegador** con un service worker: guarda lo descargado por hash y borra lo
  que ya no está en el índice al publicar una versión nueva.
- **T4. Carga bajo demanda.** Lo necesario para la pantalla de login y el primer mapa se pide al
  principio; el resto, al entrar en cada mapa (ya es así en el renderer: comprobarlo y quitar
  precargas globales que sobren).
- **T5. Medida** de la primera partida (descarga hasta ver el personaje) en frío y en caliente,
  con una red limitada a 10 Mbit/s en Playwright. Cifras en el informe.

## Comprobaciones

- `pnpm check` y `pnpm test:pipeline` en verde.
- Primera partida en frío por debajo del objetivo que fije el informe con la medida de T5.
- Segunda visita sin descargas repetidas (todo sale de la caché).
