# Informe del sprint 60: equipos sin aceleración gráfica

**Estado:** HECHO (15-nov-2026). Con WebGL por software y `display.quality` en `auto`, el juego pasa al
nivel bajo nada más dibujar el mapa, sin los 5 s de medida a unos 10 fps.

## Medida

`perf.mjs --gpu software --cpu 1` (SwiftShader, Ally, carga de 3 a 4):

| Nivel | Astrub | Mapa cargado | Combate | p95 |
|---|---|---|---|---|
| Bajo | 37,4 | 37,0 | 42,5 | 33,4 ms |
| Alto | 10,7 | 11,0 | 10,4 | de 100 a 117 ms |

El bajo cumple el mínimo de 30 fps sin GPU; el alto no se puede jugar.

## Qué se hizo

`useQualityProbe(ready, enabled, software)`: `WorldHost` le pasa `renderInfo().software` (el mismo dato
del aviso «El juego se dibuja sin la tarjeta gráfica» del sprint 38) y, en `auto`, se aplica
`applyGraphicsTier("low")` sin medir. Con un nivel elegido a mano no se toca nada. Si `software` llega
cuando la medida ya empezó, el efecto se repite y la cancela.

## Comprobaciones

```text
pnpm check                                    Biome, tipos, dependencias y knip en verde; 4390 de 4402
                                              tests (12 de ui y web por plazo de 5 s, con la carga de
                                              otras sesiones entre 20 y 33)
vitest --project ui --testTimeout 60000       640 de 640
vitest --project web --testTimeout 60000      307 de 307
playwright e2e/world-host.spec.ts             5 de 5
```
