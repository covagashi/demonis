# Sprint 33, revisión final (ronda 1)

Revisor: OPUS (`s33_final`, Opus 5.5). Fecha: 29-oct-2026. Base revisada: `bbc9e01d..c35dbf02` (T1 a T5 y el informe).
Árbol de trabajo: el principal, rama `main`. Foco: entregables y criterios de aceptación, la sección «Comparación con el
Flash (sprint 33)» de `docs/parity/review.md` (cobertura, clasificación y gravedad), los arreglos E1 a E5, los huecos H56 a
H72 y la definición de HECHO. El usuario está ausente: lo decidido por heurística va marcado como «decisión».

## Resumen

**Veredicto: HECHO.** Un hallazgo de requisitos, arreglado en esta ronda: al unir las tres revisiones de T3, la tabla
«Huecos» de `review.md` perdió columnas en H58, H60 y H67 (barras `|` dentro del código), H58 quedó cortado a media frase y
los tres faltaban en `docs/backlog.md`, uno de ellos P1 (H60, trueque con PNJ). Los arreglos E1 a E5 son correctos, sus
tests reproducen el fallo y no hay efectos colaterales. Ningún P0 mal clasificado. `pnpm check` en verde. Nada pide segunda
ronda.

## Hallazgos de corrección y requisitos

| # | Hallazgo | Gravedad | Estado |
|---|---|---|---|
| 1 | Filas H58, H60 y H67 de «Huecos» rotas (H58 sin gravedad y con la descripción cortada en `YCF\|`; H60 sin gravedad; H67 con una celda de más por `Rd<id>\|<tiempo>`) y ausentes de `docs/backlog.md` | Requisito (T3 paso 6: los P1 y P2 van al backlog) | Arreglado |

### 1. Filas de huecos rotas al unir T3

Comprobación de columnas de cada tabla de `review.md` (barras escapadas aparte):

```
$ node -e '...cuenta celdas por fila...'
124 cols 3 exp 5 | H58 | craft | El Flash de Demonis abre ... (`YCF\|S` pide el estado, `YCF\| backlog |
126 cols 4 exp 5 | H60 | trade | Trueque con PNJ ...
490 cols 5 exp 4 | El Flash abre el visor de la montura de un certificado ... (`Rd<id>|<tiempo>` ...
$ for i in 56..72: grep H$i docs/backlog.md   ->   H58, H60 y H67 sin línea
```

Las filas se rehicieron con el texto original de los revisores (`b-N1`, `b-N3`, `c-N4`), con su gravedad (P2, P1, P2) y
destino `backlog`; en `docs/backlog.md`, «Sprint 33: comparación con el Flash», H60 entra en P1 y H58 y H67 en P2, con su
arreglo propuesto. Se escapó también la barra de la fila de `mount-certificate` (línea 490). Tras el arreglo, ninguna tabla
de `review.md` tiene filas con columnas de más o de menos.

## Comprobaciones

### Entregables y criterios de aceptación

```
pnpm check                                 Test Files 460 passed, Tests 3723 passed, EXIT 0
node sprints/_decisiones.cjs . --check     docs/decisions.md al día
ls fixtures/visual/parity/*.jpg            45 (38 del sprint 33 y 7 modernas del 32)
ls fixtures/visual/parity/live/*.png       43
```

`tools/bot/scripts/parity/pairs.ts` con su test `parity pairs: every flash file exists and every pair is regenerated`
(`tools/bot/test/parityPairs.test.ts:105`, pasa en `pnpm check`); proyecto `parity-live` en
`apps/desktop/playwright.config.ts:21` con `e2e/parity/live.spec.ts`; `docs/visual-capture.md` §6 y §7 sin `pixelmatch`,
SSIM ni el 6 %. `parity-live` y `ui` no se repitieron: el informe del sprint los da en verde (13 y 138 más 2 repetidos en
verde) y nada de lo revisado los pone en duda.

### Cobertura de `review.md`

Script sobre `pairs.json`: todas las pantallas con `flash` tienen su `#### <id>` en la sección, salvo las modernas fuera
de alcance (`create-character`, `hdv`, `fm`, `encyclopedia`, `achievements`, `heroes`, `frigost`) y `queue` (única con
`flashPending`). Las rutas `flash`, `live` y `pair` existen (las de las modernas son relativas a la raíz del monorepo).

### Clasificación (muestreo)

Revisadas con Read las capturas de `inventory`, `guild`, `shop`, `fight-turn`, `fight-placement` (Flash) y sus pares en
vivo. Coinciden con sus tablas: pestaña «Búsqueda» (E1, la captura en vivo es de antes del arreglo), «Personnalisation»
(H61), «Enclos» y «Maisons» (H37), ficha del artículo en la tienda (H59), reto solo en la colocación (H70), líneas «sale del
estado» al entrar en pelea que el Flash no tiene (E5). Huecos comprobados en el código: H60 (`npcTrade` sin intención
disponible, `actorMenu.ts` la deshabilita), H62 (`allFollow` sin uso en `packages/ui` ni en `apps/desktop`) y H66
(`MountPanel.tsx` solo usa `reproductions.castrated`). `diseño` dudosos: el filtro de hechizos, las opciones del Flash y las
estadísticas de la montura en el cercado son `diseño` con nota para el usuario, como manda la pregunta 3; el nivel medio del
gremio lo calcula el cliente. Ningún P0 mal clasificado: H60 y H64 (P1) tienen alternativa y no pierden datos.

### Arreglos E1 a E5

- E1: tests de pestaña y de `option` que fallan con «Búsqueda». Solo cambian dos textos de `es.json`.
- E2: el test pone el mapa exterior 7289 (que no está en `H.m`) y pide el nombre por `H.h[662]`; el respaldo `H.m` se
  conserva dentro de la casa.
- E3: `sanitizeServerHtml` nunca devuelve HTML (solo partes con `bold`, `italic`, `underline` y colores `#RRGGBB`). En
  `assets-out/lang/es/lang.json`, los 60 `Im` con etiquetas usan `b`, `font`, `u` y `a`; `<a href='asfunction:...'>`
  (ERROR_62) queda en texto plano, sin enlace, y no hay `<` sueltos. Los consumidores de `resolveInfo` (`chat/model.ts` y
  `chat/reducer.ts`) recorren el array de partes.
- E4: test de Playwright que mide el ancho del nombre (0 antes del arreglo).
- E5: `reduceJoin` deja `actors` vacío (`fight/reducer.ts`), así que los `GA;950` que llegan antes del `GM`
  (`fixtures/golden/fight/pvm.jsonl:10-13`) no tienen actor, ni el propio ni el monstruo: se quitan las cuatro líneas, como
  en la captura del Flash. Con actor la línea sigue saliendo (segundo caso del test), así que no oculta estados legítimos
  en mitad de la pelea.

### Huecos H56 a H72 y definición de HECHO

H56 a H72 en «Huecos» y, tras el arreglo, los 17 en `docs/backlog.md`; ninguno repite un H01 a H55 (H64 y H70 citan la
relación con H40 y H43). En el diff (`git diff bbc9e01d..HEAD -- client`, sin binarios), ningún `.skip`, `.only`,
`@ts-ignore`, `@ts-expect-error` ni `TODO` nuevo.

## Lista aparte (estilo y mejoras opcionales, sin ronda)

- Se quitó el encabezado `# Sprint 33, T3: revisión por pantalla, grupo b` que quedó de la unión en mitad de «Por
  pantalla» (rompía la jerarquía) y se corrigió el nombre del test de E2 en «Errores (T4)».
- Las filas H05, H07, H09, H10 y H14 (sprint 32) tenían barras sin escapar dentro del código; escapadas para que la tabla
  «Huecos» se lea entera.
- Los pares `inventory` y `fight-*` muestran el estado de antes de E1 y E5; regenerar con el proyecto `parity-live` y
  `pnpm parity-pairs` cuando se vuelva a tocar el Docker.

## Comandos de esta revisión

```
pnpm check                                  EXIT 0 (460 ficheros, 3723 tests), antes y después del arreglo
node sprints/_decisiones.cjs . --check      docs/decisions.md al día
```
