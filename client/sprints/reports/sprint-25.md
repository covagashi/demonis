HECHO

# Sprint 25: Demonis, HDV moderno

Estado: **HECHO** (24-oct-2026), pendiente solo de que el usuario apruebe las seis capturas `sprint25-*-linux.png` y
firme la pregunta abierta 5. Hechas T1 a T8, el arreglo del servidor autorizado por el usuario, la revisión final
(`s25_final`, Opus 5.5) y su ronda 1 (`s25_final-fix1`, Sonnet 5.5).

**Dependencias.** 21 y 22 en `HECHO`.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 capturas y tabla de formatos | `s25_t1` (Sonnet 5.5) | `a9858efd` (merge `521dbb0f`) | HECHO |
| Arreglo del servidor (4 fallos de la conversión a Kotlin) | orquestador, con permiso del usuario | `91cc0460` | HECHO |
| T1 bis: compra y venta regrabadas tras el arreglo | `s25_t1b` (Sonnet 5.5) | `402dac34` | HECHO |
| T2 parsers y emisores | `s25_t2t5` (Sonnet 5.5) | `ac204c3c` (merge `3dd80f94`) | HECHO |
| T3 índice de modelos y `itemstats-extra` | `s25_t3t4` (Sonnet 5.5) | `c8135dd1` (merge `91b75994`) | HECHO |
| T4 motor de filtros (test primero) | `s25_t3t4` (Sonnet 5.5) | `c8135dd1` | HECHO |
| T5 estado, correlación y límites | `s25_t2t5` (Sonnet 5.5) | `ac204c3c` | HECHO |
| T6 ventana, modo compra | `s25_t6` (Opus 5.5) | `1751c3a8` (merge `383415a9`) | HECHO |
| T7 modo venta, «Mis ventas» y «Estadísticas» | `s25_t7` (Opus 5.5) | `26b9799f` (merge `130f171b`) | HECHO |
| T8 e2e con dos cuentas | `s25_t8` (Sonnet 5.5) | `d41e4e25` | HECHO |
| Revisión final y ronda 1 | `s25_final` (Opus 5.5); `s25_final-fix1` (Sonnet 5.5) | `a9f30fc3` (merge `e994a243`) | HECHO |

Informes por tarea, con el detalle: `sprint-25-t1.md` (tabla de formatos campo a campo y anexo tras el arreglo del
servidor), `sprint-25-t3t4.md`, `sprint-25-t2t5.md`, `sprint-25-t6.md`, `sprint-25-t7.md`, `sprint-25-t8.md` y
`sprint-25-final-fix1.md`.

## T1: capturas y formatos

Grabadas con `tools/bot/scripts/record-sprint25.ts`; 9 goldens en `fixtures/golden/hdv/` (`buy-browse`, `buy`,
`buy-error`, `search`, `sell`, `souls`, `history`, `market`, `itemset`). `oracle-proxy lint fixtures`: `OK 121
ficheros, 5332 registros`.

| Qué | Formato observado | Java |
|---|---|---|
| Abrir el modo venta | `ECK10\|1,10,100;<tipos>;1.0;2000;400;-1;1500` y `EL<idLínea>;<cant>;<idModelo>;<efectos>;<precio>;350\|…` | `SocketManager.java:2470-2486`, `HdvEntry.java:79` |
| `EMO+` | `Ow`, `As`, `ZPR`, `OQ`/`OR`, `EmK+<idLínea>\|<cant>\|<idModelo>\|<efectos>\|<precio>\|350`, `EL` | `GameClient.java:4685-4800` |
| `EMO-<id>\|n` | `OQ`, `EmK-<id>`, `EL`; retira la primera oferta de la línea | `GameClient.java:4657-4684` |
| `EHB` correcto | `Ow`, `As`, `EHm-<línea>`, `EHm+…` si quedan ofertas, `Im068`; el vendedor recibe `Im065` | `GameClient.java:3536-3582` |
| Almas (85, 124, 125) | `EHL`/`EHl` con ids de monstruo; última columna de la línea = piedra 10417; `EHP<monstruo>\|0` | `GameClient.java:3584-3588` |
| Tasa | `(int)(precio * (tasa/100))` en `float`, truncada | `GameClient.java:4774` |

Correcciones al texto del sprint: `EL` sí existe en la 1.8.102; `EMO+` responde `EmK+`; `Im172` es solo falta de
kamas (el resto da `cs`); `sellHours` llega como 1500 desde el Kotlin (en el Java sería 0); con `hdvGlobal = true` hay
un único HDV y no hay mapa ni celda; los lotes de un mismo modelo y efectos comparten `lineId`; la tasa se trunca.

## Arreglo del servidor (`91cc0460`)

El usuario autorizó el 24-oct-2026 arreglar los cuatro fallos que T1 encontró, todos de la conversión a Kotlin:
1. La compra expulsaba al comprador y bloqueaba su cuenta (`GameObject.publishHdvState` usaba los setters).
2. `lineId` siempre 0 (`HdvTemplate.addEntry` leía el campo sin incrementar).
3. `EL` vacío y `EMO-` imposible (`Account` copiaba el mapa de ofertas).
4. `YHV`/`YHM` descartaban campos vacíos finales (`split` sin `-1`).

Verificado: `./gradlew build detekt` en verde; smokes `demonis_hdv`, `exchange`, `items`, `bank` y `shop` en `PASS`;
regrabación de las capturas con la compra y el retiro correctos.

## T3: `check-itemstats`

```
item_template: 12216 filas, 8593 con statsTemplate
ISTA (lang es): 9159 modelos
iguales (cadena idéntica): 1842
equivalentes (mismos id, mínimo y máximo; cambian p3, dados u orden): 1901
con referencia en el volcado y sin ISTA: 416
diferencias de contenido (id, mínimo o máximo): 5193, de ellas con el mismo máximo natural por efecto: 3513
ISTA sin fila en el volcado: 223
```

Por los 416 que faltan se creó la etapa `pnpm pipeline itemstats-extra` (en `tools/pipeline/src/data/`, porque el
pipeline no tiene carpeta `stages/`), que escribe `assets-out/demonis/itemstats-extra.json` y que
`mergeItemStatsExtra` de `@dc/assets-runtime` fusiona sin pisar `ISTA`. Las diferencias de contenido quedan como
pregunta 5. Condiciones del modelo: `lang.items.I.u[id].c`.

## Test primero (T4)

```
 Test Files  1 failed (1)
      Tests  50 failed | 10 passed (60)
   × filterModels table (synthetic) > 'no criteria lists every template sort…'
   × filterModels table (synthetic) > 'only the templates for sale'
```

En verde: 36 casos sintéticos y 10 reales (fixture `packages/game-core/test/hdv/fixtures/lang-real.json`).

## Capturas (Linux), pendientes de aprobación

| Captura | Qué enseña |
|---|---|
| `sprint25-hdv-buy-ui-linux.png` | Categoría Anillo, modelo seleccionado, ficha con efectos, cuatro ofertas (la más barata resaltada, la que no llega a las kamas deshabilitada) y precio medio |
| `sprint25-hdv-filters-ui-linux.png` | Nivel 1 a 60 y dos criterios de características principales |
| `sprint25-hdv-set-ui-linux.png` | Pestaña «Panoplia» con la respuesta `YIS` |
| `sprint25-hdv-sell-ui-linux.png` | Modo venta: bolsa, lote x10, precio, tasa y ofertas propias con «Retirar» |
| `sprint25-hdv-history-ui-linux.png` | «Mis ventas» con 12 filas y «Siguiente» activo |
| `sprint25-hdv-stats-ui-linux.png` | «Estadísticas» de 7 días y origen Ambos, barras y línea |

Desviaciones visuales aceptadas (manda la maqueta v14): título «Mercadillo (nivel máximo N)», columnas de 400 y
ventana de 1040×620, sin «Cerrar» ni barra de pods, «Mis ventas» y «Estadísticas» como ventanas, bolsa en lista. El
icono del modelo 2475 es así en el atlas (gato enroscado), no es un fallo.

## Revisión final

`s25_final` abrió cuatro hallazgos, todos arreglados en la ronda 1:
1. Se podía comprar a un precio distinto del confirmado si llegaba un `EHm+` entre medias: `hdvBuy` lleva el precio
   esperado y rechaza con `changed`.
2. Los filtros del modo compra se perdían al pasar por el modo venta: `HdvHost` los guarda y los restaura.
3. Resistencias fijas 240 a 244: el lang las nombra tierra, agua, aire, fuego, neutra y el servidor aplica 240 como
   fuego. La UI usa el lang; anotado en `docs/server-issues.md` (posible fallo de upstream) y en la pregunta 6.
4. Decisiones sin registrar: tabla del sprint y `docs/decisions.md` al día.

## Comandos y salida

```
pnpm check                                   # 328 ficheros, 2627 tests en verde
pnpm test:e2e sprint25                       # Test Files 1 passed (1), Tests 1 passed (1), tras la ronda 1
cd apps/desktop && pnpm exec playwright test --project=ui sprint25   # 6 capturas sin cambios
pnpm --filter @dc/oracle-proxy start lint fixtures                   # OK 121 ficheros, 5332 registros
```

T8 ya había dado `1 passed` dos veces seguidas con `worldChanged = false`. El primer intento tras la ronda 1 falló
porque el game aún no había arrancado; repetido con el puerto 15555 abierto, pasa.

## Preguntas abiertas

| # | Estado |
|---|---|
| 1 | Aplicada: `itemstats-extra` lee `statsTemplate` del volcado solo para los 416 modelos sin `ISTA` |
| 2 | Cerrada: el Java manda `EL`; capturado tras `91cc0460` |
| 3 | Cerrada: la tasa se trunca (`GameClient.java:4774`) |
| 4 | Aplicada: gráfica en SVG propio |
| 5 | Provisional, pendiente de firma: el filtro usa `ISTA` del lang aunque difiera del `statsTemplate` del servidor (1680 modelos, 19 %) |
| 6 | Aplicada: etiquetas de resistencias fijas del lang |

## Pendiente

- Aprobación del usuario de las seis capturas y de la pregunta 5.
- Sin capturar: compra de lotes x10 y x100, `Im058` (400 ofertas), `YHV unavailable`, `YIS missing` y panoplia mixta.
- `protocol-golden` sigue rojo solo por `AlE` (goldens de login ausentes, anterior al sprint, fuera de `pnpm check`).
- Backlog nuevo: HDV automático y su panel, Rachet & B(l)ank y piedras, mercaderes y tienda de jugador, precio medio en
  el modo venta, elegir el lote al retirar.
