# Informe del sprint 61: memoria de los workers de páginas

**Estado:** HECHO (15-nov-2026). El grupo de workers de páginas del 58 se cierra tras 3 s sin trabajo:
con el mundo cargado, el proceso de la página queda en 383 a 438 MB, frente a 462 a 516 con los
workers abiertos y 408 a 459 con la vía antigua (`Assets` e `ImageBitmap`).

## Medida

Script de una vez (en el scratchpad, no en el repositorio): Chromium con GPU entra al mundo con
`dctest2`, espera 8 s, recoge basura y suma el PSS (`/proc/<pid>/smaps_rollup`) de todos los procesos
de Chromium hijos del script. El montón de JS (`Runtime.getHeapUsage`) es el mismo en todos los casos
(37-38 MB): la diferencia está fuera de él. Pares alternados, carga de 3 a 6 (ruido de unos 50 MB):

| Build | Proceso de la página | Total |
|---|---|---|
| Vía antigua (`Assets`) | 399, 404, 408, 459 MB | 649 a 712 MB |
| Bytes, workers abiertos (58 a 60) | 460, 462, 463, 514, 516, 525 MB | 708 a 775 MB |
| Bytes, soltando el buffer tras subirlo | 464, 467 MB | 711 a 714 MB |
| Bytes, grupo cerrado sin trabajo (61) | 383, 438 MB | 627 a 684 MB |

Soltar los bytes de cada página tras subirla no cambia nada, y dejaría sin recurso a Pixi si se pierde
el contexto: no se hace. Lo que retenía memoria eran los tres workers abiertos (sus isolates y lo que
queda de los picos de decodificar, sobre todo en las páginas de 4K).

## Qué se hizo

`pageTextures.ts`: tras `POOL_IDLE_MS` (3 s) sin peticiones pendientes, el grupo termina sus workers y
la siguiente página crea uno nuevo. Si el grupo se cierra entre `pagePool()` y `decode` (el `fetch` va
en medio), la petición pasa al grupo nuevo.

## Comprobaciones

```text
vitest packages/assets-runtime packages/world        181 de 181
biome check .                                        sin errores
playwright world-host y sprint48-crafts              9 de 9
perf.mjs --quality low --cpu 1 (GPU)                 Astrub, mapa cargado y combate a 58,7 fps, con
                                                     sus actores tras cada cambio de mapa (capturas
                                                     revisadas)
```
