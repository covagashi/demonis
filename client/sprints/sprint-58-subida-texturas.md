# Sprint 58: subida de texturas al entrar al mundo

**Estado:** HECHO (15-nov-2026; informe en `reports/sprint-58.md`: páginas de atlas como bytes premultiplicados desde workers, tarea más larga de la entrada al mundo de 640-730 a 410-490 ms con CPU 4x). **Depende de:** el 57 (hallazgo de la T3). **Ejecutor:**
orquestador Opus, en directo. El usuario pidió seguir tras el 57 («continua»), con el sprint 58
propuesto en el cierre.

## Por qué

La tarea más larga de la entrada al mundo (de 600 a 900 ms con la CPU a 4x) es la subida a la GPU de
unas diez páginas de atlas (`texImage2D` de `ImageBitmap`, de 30 a 80 ms cada una). Hay páginas de
sprites de hasta 4076×4092 (67 MB en RGBA).

## Tareas

- **T1. Medida con la máquina tranquila.** Coste de `texImage2D` por página según la fuente
  (`ImageBitmap` como hoy, bytes crudos premultiplicados en un worker, trozos con `texSubImage2D`) y
  tamaño de página; reparto de tamaños de las páginas publicadas.
- **T2. Elegir la vía** con el A/B de `first-load.mjs --cpu 4` (tareas largas, máxima) y sin subir
  la memoria de JS de `perf.mjs`. Candidatas: subir en trozos repartidos entre fotogramas, decodificar
  a bytes en un worker, páginas más pequeñas en el pipeline, texturas comprimidas (KTX2/Basis).
- **T3. Implementar** la vía elegida, con tests.
- **T4. Cierre.** `pnpm check`, `pnpm test:ui`, informe `reports/sprint-58.md`.

## Comprobaciones

```bash
pnpm check
pnpm test:ui -- --trace off
node apps/web/scripts/first-load.mjs --target 127.0.0.1:8099 --profile <dir> --runs 3 --cpu 4
node apps/web/scripts/perf.mjs --quality low --cpu 4
```

Objetivo: ninguna tarea de subida de más de 50 ms con la CPU a 4x y el mundo a 30 fps o más en el modo
bajo, sin bajar la calidad de los sprites.
