# Sprint 29, T11: verificación visual de Frigost

Ejecutor: SONNET. Estado: PARCIAL (falta la captura del Flash de los 6 mapas; el resto está hecho).

## Qué se hizo

- Exportados con `tools/bot/scripts/export-map-fixtures.ts` (BD viva del Docker) los mapas 20605, 20620, 21605, 21826, 21900 y 20694 a `fixtures/maps/<id>.json`.
- `apps/desktop/e2e/visual/sprint29-frigost.spec.ts`, 13 casos:
  - 6 de regresión del renderer (`toHaveScreenshot`, capturas propias en `sprint29-frigost.spec.ts-snapshots/frigost-<id>-ui-linux.png`, ventana de 1280x800, HUD oculto, `GDM` con el `bgID` de la tabla `maps`: 0 en 20605 y 20620, el propio id en los demás).
  - 6 de SSIM contra `fixtures/visual/flash/frigost/<id>.png` con el umbral del sprint 10 (0,97; escenario de 742x432 escalado a 1484x864). Se saltan con `test.skip(condición, motivo)` en tiempo de ejecución mientras falte el fichero.
  - 1 informativo del 20605 contra `Demonis/docs/screenshots/frigost.png` (recorte 1804x1050 en (756, 20) de la captura de 2560x1397, escalado a 1484x864). Mide y anota; no falla. La ruta se puede cambiar con `DC_DEMONIS_FRIGOST` (en un worktree no existe `../Demonis`).
- `apps/desktop/e2e/ssimHarness.ts`: SSIM de luminancia con la misma definición que el del pipeline (ventana de 8x8, paso 1, constantes de Wang). `apps/` no puede importar `tools/pipeline` (regla `nadie-importa-pipeline`); a diferencia del del pipeline cuenta todas las ventanas.

## Comandos y resultado

```
cd client/apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui sprint29-frigost --update-snapshots   # 7 passed, 6 skipped
xvfb-run -a pnpm exec playwright test --project=ui sprint29-frigost                       # 7 passed, 6 skipped
pnpm check                                                                                  # verde
```

## Resultado por mapa (nuestro renderer, revisado a ojo)

| Mapa | Regresión | SSIM Flash | Observación |
|---|---|---|---|
| 20605 | aprobada, pero el dibujo es incorrecto | saltado (falta captura) | PENDIENTE-UI, ver abajo |
| 20620 | aprobada, pero el dibujo es incorrecto | saltado | PENDIENTE-UI, ver abajo |
| 21605 | aprobada | saltado | Aldea nevada con casas y suelo de adoquines; fondo de Frigost correcto, sin defectos visibles |
| 21826 | aprobada | saltado | Bastión de hielo con escaleras, vallas y cristales; sin defectos visibles |
| 21900 | aprobada | saltado | Fondo especial oscuro con claros de nieve, rocas y árboles; el fondo se dibuja y las capas encajan |
| 20694 | aprobada | saltado | Mina con raíles, rocas y claros; el fondo `ground/20694` se dibuja bien |

Medida informativa del 20605 contra `frigost.png` de Demonis: SSIM 0,1631 (mínimo de ventana -0,93; umbral 0,97). No es comparable: la causa principal es el defecto de abajo; además la captura tiene el rótulo «Ile de Frigost (La Bourgade) - Neutre», las coordenadas, el personaje y las barras de borde de Demonis.

## Defectos visibles (PENDIENTE-UI para OPUS, sin tocar el renderer)

1. **20605 y 20620 no se parecen a su captura del Flash.** El Flash (`frigost.png`) muestra la Bourgade nevada con casas verdes y el portal; nuestro renderer pinta con la BD (15x21, fecha `121026m85`) una ruina de selva: suelos sueltos de colores sobre negro, tótems, troncos y vegetación. Con `bgID` 0 no hay fondo y queda negro. Probando con `bg` igual al id aparecen restos de nieve del fondo pero el resto sigue siendo selva.
   - Hipótesis medida: el Flash dibuja otro mapa. En `assets-out/maps/` existen `20605_Frigost - Carte 20605.json` y `20620_Frigost - Carte 20620.json` (15x17, 479 celdas, `backgroundNum` igual al id, `date` «Frigost - Carte <id>») además de `20605_121026m85.json` (15x21, 595 celdas, el de la BD). La captura de Demonis corresponde a la variante «Frigost - Carte». Hay que decidir de dónde saca el renderer (y el fixture de verificación) el `mapData` de esos dos mapas: la BD (`maps.mapData`, que usa el servidor para caminos y colisiones) no es la fuente del dibujo en el Flash. Los otros cuatro mapas (fecha `26090...`) sí tienen su variante en `assets-out/maps/` y se ven bien.
   - Hasta que se resuelva, las capturas aprobadas de 20605 y 20620 fijan el comportamiento actual (incorrecto) solo como detección de cambios; hay que regenerarlas cuando se corrija.
2. Objetos que falten o capas mal ordenadas: no se aprecian en 21605, 21826, 21900 y 20694.

## Pendiente

- **Capturas del Flash (paso 1 de T11)**: no hay cliente Flash en esta máquina. Capturar en el cliente Flash, según `docs/visual-capture.md` (recorte 742x432 normalizado a 1484x864), los mapas 20605, 20620, 21605, 21826, 21900 y 20694 y guardarlas en `fixtures/visual/flash/frigost/<id>.png`. Los 6 casos «SSIM contra el Flash» dejan de saltarse solos al aparecer los ficheros. Nota para esa captura: el Flash carga la variante «Frigost - Carte» en 20605 y 20620 (defecto 1).
- Con las capturas, los mapas que no lleguen a 0,97 se anotan aquí con su valor y quedan PENDIENTE-UI; el umbral de 0,97 es el de iconos y fondos del sprint 10 y puede necesitar un ajuste por categoría (los mapas completos son más ruidosos que un sprite).
- Capturas aprobadas solo de Linux (`-linux`); las de Windows y macOS se generan al trabajar en esas plataformas.
