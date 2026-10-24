# Sprint 25, T6: ventana del HDV, modo compra

Estado: HECHO (pendiente de la revisión con capturas que pide el sprint). `pnpm check` en verde.
Ejecutor: Opus 5.5. Fecha: 24-oct-2026.

## Qué se hizo

### Ventana (`packages/ui/src/panels/hdv/`)

- `HdvWindow.tsx`: `<Window id="hdv">` de 1040×620 con el título «Mercadillo (nivel máximo N)» (`N` = `levelMax` del `ECK11`).
  Columna izquierda de 400: cabecera «Objetos en venta» con «Niv.» y dos `NumberInput` (1 a 200), `Select` «Categoría» (tipos
  del `ECK11` con nombre de `I.t`, por orden alfabético), lista virtualizada (`List`, filas de 32 con icono de 28, nombre en
  `--c-accent` y nivel a la derecha; seleccionada en `--c-accent-soft` con texto blanco), búsqueda con «Restablecer» (borra
  búsqueda, nivel y criterios; conserva la categoría) y «Plegar» (cierra todas las secciones; conserva los criterios), las cinco
  secciones de filtros y «Monedero». Derecha: ficha (`HdvSheet`). Pie: «Modo venta» y «Estadísticas».
- `HdvSheet.tsx`: cabecera con nombre y «Niv. N», icono de 96 con pods, pestañas «Efectos» (referencias del modelo con
  `describeItemEffects(…, "template")`, negativos en `--c-danger`), «Condiciones» («Nivel N como mínimo» más `I.u[id].c`
  traducido) y «Panoplia» (nombre, «Piezas equipadas: N de M», marca «Mixta», piezas, bonus por número de piezas y los
  condicionales aparte con su nota). Tabla de ofertas (`<table>`) con una fila por línea y columnas x1, x10 y x100 (precio con
  espacio fino o «-»; la más barata de cada lote resaltada con `best` del selector), «Comprar» por fila y «Precio medio».
  Si una línea tiene varios lotes, cada precio es un botón que elige el lote que compra «Comprar».
- `HdvFilters.tsx`: las cinco secciones (`Collapsible` con la cabecera en `--c-wood-800`) de `HDV_GROUPS`; «+ Añadir un efecto»
  ofrece solo los efectos del grupo que no están ya; cada criterio es una fila con nombre, mínimo, máximo opcional y quitar, y
  el error de `validateCriteria` sale bajo la fila (`--c-danger`). «Panoplias» elige una de `setsForTemplates` de la categoría.
- `useHdvCriteria.ts`: borrador de criterios validado al momento; a la lista se aplica el último borrador válido 250 ms después del
  último cambio. Ningún cambio de filtro, nivel o búsqueda manda nada.
- `hdvText.ts`: nombres de categoría, nombre corto de efecto (patrón de `lang.effects.E[id].d` sin el valor, con 8 claves de
  `es.json` que mandan donde el patrón no da un nombre legible), texto de los efectos de `YIS`, piezas de la panoplia, nombre de
  monstruo (almas) y condiciones.
- Estados: categoría cargando (6 filas esqueleto), lista vacía por filtros («Ningún objeto cumple los filtros» con «Restablecer»),
  categoría vacía, modelo sin ofertas («No hay ofertas para este objeto», la ficha sigue), ofertas cargando, compra pendiente
  (botones bloqueados; repinta cada segundo mientras dura para desbloquear a los 5 s si el servidor solo contesta con `cs`),
  compra hecha (aviso 2 s con cada `Im068`), error de compra (franja `--c-danger` con `Im172`), sin kamas («Comprar»
  deshabilitado con `Tooltip` «No tienes kamas suficientes»), panoplia `none`/`missing` o modelo sin panoplia (pestaña
  deshabilitada) y `loading`/`busy` («Consultando la panoplia…»).
- Interacciones: la lista no se vuelve a montar al refiltrar (conserva selección y desplazamiento); flechas arriba y abajo mueven la
  selección (`hdvSelect`); `Intro` en la búsqueda elige el primero; «Comprar» abre un `Dialog` «¿Comprar <objeto>?» / «¿Comprar
  10 × <objeto>?» con «Por N kamas. Te quedarán N.» y solo entonces manda `hdvBuy { lineId, lot }`.

### App (`apps/desktop`)

- `src/renderer/panels/HdvHost.tsx`: monta la ventana con `ECK10`/`ECK11` abiertos y `exchange.hdv` presente; la «x» manda
  `leaveExchange`. Montado en `main.tsx` con el reloj de sesión (`sessionNow`).

### Ampliación de game-core (con test)

- `HdvState.templatesPending` y `HdvState.linesPending`; la vista los da como `HdvBuyView.loadingModels` y
  `HdvSelectedView.loadingLines`. Sin ellos la ventana no distinguía «cargando» de «categoría vacía» o «sin ofertas». Se activan
  con `hdvOpenType`/`hdvSearch` y `hdvSelect`/`hdvSearch` y se apagan con `EHL`, `EHl` del seleccionado, `EHM-` del seleccionado
  o `EHS` sin resultado. Test nuevo en `packages/game-core/test/hdv/view.test.ts`: «reports loading models and lines until EHL
  and EHl arrive». `docs/CONTRACTS.md` (C4) actualizado con fila en el registro.

### Escenario y capturas

- `fixtures/scenarios/sprint25-hdv.jsonl` (108 registros): `sprint21-character.jsonl` hasta `GDD`, `As` con 84 436 kamas,
  `ECK11` y `EHL9` de `golden/hdv/buy-browse.jsonl`; 12 s después, `EHl2475` y `EHP2475|4860` del mismo golden, tres `EHm+`
  sintéticos con el formato Java (`HdvLine.java:153-160`; precios 6 100, 7 250 y 120 000) e `YIS|1|38|2475|ok…` de
  `golden/hdv/itemset.jsonl`. Se genera con un script de un solo uso (no versionado) que lee esos ficheros.
- `apps/desktop/e2e/visual/sprint25-hdv.spec.ts`: una prueba que abre la réplica, elige «Anillo del Aventurero» y saca las tres
  capturas (`sprint25-hdv-buy-ui-linux.png`, `sprint25-hdv-set-ui-linux.png`, `sprint25-hdv-filters-ui-linux.png`; umbral 1 %).

## Checks nombrados

```
$ pnpm exec vitest run packages/ui/test/hdv
 ✓ |ui| test/hdv/HdvWindow.test.tsx (6 tests)
   ✓ HdvWindow > HdvWindow filters keep selection and scroll
   ✓ HdvWindow > HdvWindow reset keeps category
   ✓ HdvWindow > HdvWindow add effect validates min max
   ✓ HdvWindow > HdvWindow buy asks confirmation
   ✓ HdvWindow > HdvWindow no offers keeps sheet
   ✓ HdvWindow > HdvWindow ignores reorder requests
 Tests  6 passed (6)

$ pnpm exec vitest run packages/game-core/test/hdv packages/game-core/test/state/hdv.test.ts
 Test Files  6 passed (6)
      Tests  107 passed (107)
```

Capturas (desde `client/apps/desktop`, con `assets-out` enlazado desde el checkout principal):

```
$ pnpm exec electron-vite build
✓ built in 5.90s
$ pnpm exec playwright test --project=ui sprint25 --update-snapshots
  ✓  1 [ui] › e2e/visual/sprint25-hdv.spec.ts:68:1 › sprint25: hdv buy, set and filters (21.7s)
$ pnpm exec playwright test --project=ui sprint25
  ✓  1 [ui] › e2e/visual/sprint25-hdv.spec.ts:68:1 › sprint25: hdv buy, set and filters (20.5s)
  1 passed (20.5s)
```

Ojo: `--update-snapshots` solo reescribe las capturas que difieren más que el umbral (1 %). Tras un cambio pequeño hay que
borrar los PNG y regenerarlos; así se hizo para las versiones finales.

`pnpm check` (desde `client/`): código de salida 0; biome sin errores (25 avisos, todos anteriores a esta tarea),
`check-tokens: 87 módulos CSS sin colores ni px/rem literales`, `tsc` limpio, `✔ no dependency violations found`, knip limpio,
`Test Files 327 passed (327)`, `Tests 2606 passed (2606)`.

## Capturas y diferencias con la maqueta

Comparadas con `docs/maquetas/capturas/25-mercadillo.webp` (manda) y `Demonis/docs/screenshots/hdv-moderne.png`:

- `sprint25-hdv-buy-ui-linux.png`: categoría «Anillo», «Anillo del Aventurero» seleccionado, cuatro ofertas x1 (la de 5 642
  resaltada, la de 120 000 con «Comprar» deshabilitado por kamas), «Precio medio: 4 860 kamas por unidad», «Monedero: 84 436
  kamas». Misma estructura, colores y orden que la maqueta.
- `sprint25-hdv-set-ui-linux.png`: pestaña «Panoplia» con «Set del Joven Aventurero», «Piezas equipadas: 1 de 6», las seis piezas
  y los bonus de 2 a 6 piezas (con barra de desplazamiento).
- `sprint25-hdv-filters-ui-linux.png`: nivel 1 a 60, «Características principales (2)» con Fuerza 2 a 5 y Agilidad (mínimo 1), y
  «Características secundarias» abierta; la lista queda con «Anillo del Aventurero», que sigue seleccionado.

Diferencias aceptadas (todas de impacto bajo):

1. **Título**: «Mercadillo (nivel máximo 2000)». El `ECK11` no dice qué mercadillo es; «de Astrub» de la maqueta es un ejemplo. La
   ventana acepta `place` para cuando se sepa. `2000` es el `levelMax` real de Demonis (la maqueta pone 200).
2. **Medidas**: columnas de 400 y el resto (maqueta) en lugar de 480 y 520 (texto de T6), y ventana de 1040×620 (maqueta).
3. **Pie**: solo «Modo venta» y «Estadísticas», a la derecha, como la maqueta; sin «Cerrar» (la «x» cierra) ni barra de pods
   (texto de T6, paso 4). «Monedero» va al pie de la columna izquierda, como en la maqueta.
4. **«Precio medio»**: «kamas por unidad», sin «últimos 7 días»: `EHP` no dice el periodo.
5. **Icono del modelo**: el que da `assets-out` para `I.u[2475].g` (no el anillo dorado de la maqueta, que es otro objeto).
6. **Posición**: centrada (por defecto de `Window`), no en (120, 20).
7. **Elegir lote**: con más de un lote en la línea, los precios son botones con borde en el elegido (la maqueta no tiene ese caso).
8. **«Plegar»**: botón con flecha junto a «Restablecer» (de la captura de Demonis; la maqueta no lo tiene, el texto de T6 sí).

## Desviaciones

1. **Ampliación de game-core** (permitida por la tarea): `templatesPending`/`linesPending` y `loadingModels`/`loadingLines`, con test
   y C4 actualizado.
2. **«+ Añadir un efecto» y la panoplia** son `<select>` nativos con estilo de tokens (como `.hv-gb select` de la maqueta), no el
   `Select` de Base UI; «Categoría» sí usa `Select`. Se prueba con `fireEvent.change` sin depender del portal de Base UI.
3. **Nombres de efecto**: salen del patrón del lang sin el valor; 8 ids tienen nombre fijo en `es.json` (`panels.hdv.effect.*`: 115,
   138, 158, 160, 161, 165, 182, 220) porque su patrón no deja un nombre legible («Permite cargar pods más»). Las etiquetas de
   grupo salen de `es.json` (`panels.hdv.group.*`), no del `label` de `HDV_GROUPS`.
4. **Resistencias fijas 240 a 244 (duda para el revisor)**: el lang `es` las describe como 240 tierra, 241 agua, 242 aire, 243 fuego y
   244 neutral, y `EffectConstant.java:131-135` como 240 fuego, 241 neutra, 242 tierra, 243 agua y 244 aire. La ventana pone el
   texto del lang (el mismo que ve el jugador en la ficha del objeto) y el orden de la sección es el de `HDV_GROUPS` (T4). No cambia
   el filtrado (es por id), solo la etiqueta. Queda para la revisión final del sprint.
5. **Escenario**: no lleva los `out` `EHl2475`, `EHP2475` e `YIS|1|2475`. La réplica mide la espera de cada `in` desde el registro
   anterior, sea `in` u `out` (`transport/replay.ts`, `consume`), y esos `out` se comían los 12 s que necesita la prueba para
   elegir el modelo antes de que lleguen las ofertas (el reducer solo acepta el `EHl` del seleccionado). Se anota en la cabecera
   del spec.
6. **Una sola prueba** genera las tres capturas (un arranque de Electron en lugar de tres).
7. **Ganchos de T7** (ver abajo): `HdvHost` pasa funciones vacías a «Modo venta» y «Estadísticas» para que se vean activos como en la
   maqueta.

## Puntos de enganche para T7

- `HdvWindowProps.onSellMode?: () => void`: «Modo venta». Sin él, el botón sale deshabilitado. Cambiar de modo cierra el `ECK11` y
  abre el `ECK10` en el servidor (`GameClient.java:5576, 5647`); lo debe hacer `HdvHost` (hoy pasa `noop`).
- `HdvWindowProps.onStats?: (templateId: number) => void`: «Estadísticas» del modelo seleccionado; deshabilitado sin modelo.
  `HdvHost` pasa `noop`.
- `HdvWindowProps.sellContent?: ReactNode`: cuerpo cuando `info.mode === "sell"` (la vista de compra es `null`). Sin él, la ventana
  pinta `panels.hdv.sellPending`. `HdvHost` ya monta la ventana con `ECK10`.
- El pie del modo venta (T7 pide «Modo compra» y «Mis ventas») hoy es el mismo que el de compra: T7 tiene que cambiar `footer`
  según el modo.
- Estilos reutilizables en `HdvWindow.module.css`: `.left`, `.head`, `.sheet`, `.sheetTitle`, `.listBox`, `.list`, `.purse`,
  `.foot`.

## Ficheros

Nuevos: `packages/ui/src/panels/hdv/{HdvWindow.tsx,HdvSheet.tsx,HdvFilters.tsx,useHdvCriteria.ts,hdvText.ts,HdvWindow.module.css,index.ts}`,
`packages/ui/test/hdv/HdvWindow.test.tsx`, `apps/desktop/src/renderer/panels/HdvHost.tsx`, `apps/desktop/e2e/visual/sprint25-hdv.spec.ts`
y sus tres PNG, `fixtures/scenarios/sprint25-hdv.jsonl`, este informe.
Modificados: `packages/ui/src/index.ts`, `packages/ui/src/i18n/es.json`, `apps/desktop/src/renderer/main.tsx`,
`packages/game-core/src/{state,intents,reducers,selectors}/hdv.ts`, `packages/game-core/test/hdv/view.test.ts`, `docs/CONTRACTS.md`.
