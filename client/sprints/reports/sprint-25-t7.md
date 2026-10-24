# Sprint 25, T7: modo venta, «Mis ventas» y «Estadísticas»

Estado: HECHO (pendiente de la revisión con capturas que pide el sprint). `pnpm check` en verde.
Ejecutor: Opus 5.5. Fecha: 24-oct-2026.

## Qué se hizo

### UI (`packages/ui/src/panels/hdv/`)

- `SellPanel.tsx` (modo venta, dentro de `HdvWindow` cuando `info.mode === "sell"`): a la izquierda «Tu bolsa»
  (lista virtualizada con icono, nombre y cantidad; objetos sin equipar de los tipos del `ECK10`) y «Monedero»; a la
  derecha, el formulario del objeto elegido (cabecera con nombre y «tienes N», «Lote» con los lotes que permite la
  cantidad, «Precio del lote», «Poner a la venta») con la tasa calculada al momento («Tasa de venta: N kamas (1 %), se
  paga al poner el objeto y no se devuelve», `hdvTaxPreview`), y «Tus objetos en venta (N de M)» con «se retiran solos
  a las H h» y una fila por oferta (icono, nombre, «Lote xN · quedan H h», precio y «Retirar»). Botón deshabilitado sin
  precio válido, con el límite lleno o sin kamas para la tasa (motivo bajo el formulario); los rechazos locales de
  `hdvSell`/`hdvWithdraw` y los `Im` de error (`noKamas`, `maxOffers`) salen en la franja `--c-danger`. Si las ofertas
  vienen de la sesión (antes del primer `EL`), se avisa.
- `SalesHistory.tsx` («Mis ventas», ventana aparte de 560×520 como en la maqueta): tabla de 12 filas (objeto con
  icono, cantidad, kamas `+N` y fecha local `dd/mm/aaaa hh:mm`), «Anterior» y «Siguiente» (este según `more`), nota
  «Historial disponible desde dd/mm/aaaa» y «página N». Pide la página 0 al abrirse. Estados: cargando, actualizando
  («Actualizando…» con `busy` del servidor o reintento pendiente), `unavailable` («El historial no está disponible
  ahora»), sin ventas («Aún no has vendido nada»), página sin filas y normal. El nombre sale del lang del cliente; si el
  lang no conoce el modelo, el que guardó el servidor (que está en francés: «Blé »).
- `MarketStats.tsx` («Estadísticas», ventana aparte de 640×420): cabecera con icono, nombre y periodo; «Periodo» (24 h,
  7 días, 30 días; por defecto 7 días) y «Origen» (Jugadores, Automático, Ambos; por defecto Ambos = `2`) en botones
  conmutables; gráfica en SVG propio (sin librería) con barras de unidades por cubeta (`--c-parch-250` con borde
  `--c-wood-500`), línea y puntos del precio medio por unidad (`--c-accent`), ejes con el máximo de unidades y de precio,
  eje de tiempo en horas («14 h», cada 4) o días (`dd/mm`), y tooltip por cubeta al pasar el ratón o con el foco
  (cada cubeta es enfocable con su texto en `aria-label`). Debajo, leyenda y fichas «Vendidos», «Kamas», «Mínimo»,
  «Máximo» y «Origen». Estados: cargando, actualizando, `unavailable`, `invalid` («El servidor no acepta esta
  consulta»), sin ventas en el periodo y normal. Solo pinta datos cuya consulta (`selectHdvMarketQuery`) es la del
  modelo, periodo y origen elegidos.
- `useRetriedRead` (en `SalesHistory.tsx`): si la ventana local de 400 ms rechaza una lectura con `busy`, la repite una
  vez pasado el plazo; el `busy` del servidor ya lo reintenta `game-core`. Las dos ventanas piden con un `ref` para no
  duplicar la petición en el modo estricto de React.
- `HdvWindow.tsx`: el cuerpo del modo venta es `SellPanel` y el pie cambia por modo: compra «Modo venta» y
  «Estadísticas»; venta «Modo compra» y «Mis ventas». Props nuevas `onBuyMode` y `onHistory`; `sellContent` desaparece
  (la ventana monta el panel ella misma). `hdvFormat.ts`: fechas locales y la tasa con coma decimal.
- Estilos en `HdvSell.module.css` y `HdvStats.module.css` (solo tokens; el tamaño de letra de los ejes va como atributo
  del SVG, en unidades del `viewBox`). 70 claves nuevas en `es.json` (`panels.hdv.sell.*`, `panels.hdv.history.*`,
  `panels.hdv.stats.*`, `panels.hdv.buyMode`, `panels.hdv.updating`, `panels.hdv.closed`); se quita `panels.hdv.sellPending`.

### App (`apps/desktop/src/renderer/panels/HdvHost.tsx`)

- «Modo venta» y «Modo compra» mandan `hdvSwitchMode`. «Estadísticas» y «Mis ventas» abren sus ventanas, que siguen
  abiertas durante el cambio de modo (entre el `EV` y el `ECK` nuevo no hay mercadillo) y se cierran cuando el mercadillo
  se cierra de verdad.

### Ampliaciones de protocol y game-core (con test)

- `out.hdv.open(mode)`: `ER11` (compra) o `ER10` (venta). Caso de reemisión `out.hdv.open` en
  `test/golden/emit-cases.ts` (los goldens `hdv/*` traen `ER10` y `ER11` reales) y aserción en `test/packets/hdv.test.ts`.
- Intención `hdvSwitchMode { mode }`: exige el mercadillo abierto en el otro modo y manda `ER10`/`ER11`. El Java acepta
  `ER10` con el modo compra abierto y `ER11` con el venta (`GameClient.java:5627-5630, 5694-5699`): llama a
  `leaveExchange` (que manda `EV`) y abre el otro, así que basta un envío. El reductor ya encadenaba `EV` y `ECK10`.
- Selectores: `selectHdvSellable(state, index)` (bolsa del modo venta), `selectHdvMarketQuery(state)` y
  `hdvMarketSeries(data, days)` (cubetas continuas de 1 h o de 1 día desde la de `since` a la de `until`, con las que no
  traen ventas a cero, precio medio por unidad redondeado y totales, mínimo y máximo).
- Exportados de `state/hdv`: `HDV_HISTORY_WINDOW_MS`, `HDV_MARKET_WINDOW_MS`, `HdvMarketQuery`.
- Tests nuevos en `packages/game-core/test/hdv/view.test.ts`: «lists unequipped bag items of the HDV types with the lots
  their quantity allows», «fills hourly buckets for one day and computes the unit price» (con el `YHM|6` de
  `golden/hdv/market.jsonl`), «uses daily buckets for 7 and 30 days and reports min and max», «sends ER10 from buy mode
  and ER11 from sell mode, and refuses the open mode» y «EV and ECK10 replace the buy exchange with the sell one».
- `docs/CONTRACTS.md`: C4 (ampliaciones del sprint 25) y fila en el registro.

### Escenarios y capturas

- `fixtures/scenarios/sprint25-hdv-sell.jsonl` (101 registros, nuevo): los de `sprint25-hdv.jsonl` hasta el `As`, el
  `ECK10` y el `EL` con cuatro ofertas de `golden/hdv/sell.jsonl` (Trigo x1, x10 y x100 y un Anillo del Aventurero) y,
  35 s después, `YHV|1|38|0|ok|…|1|…` con 12 ventas sintéticas con el formato de `golden/hdv/history.jsonl` (nombres
  franceses del lang `fr` codificados como `URLEncoder`, fechas descendentes).
- `fixtures/scenarios/sprint25-hdv.jsonl` (+1 registro): `YHM|2|38|M|ok|<desde>|<hasta>|…` 30 s después de las ofertas,
  con siete cubetas diarias sintéticas (30 unidades) y el `desde`/`hasta` de la petición de 7 días de
  `golden/hdv/market.jsonl`. `reqId` 2 porque el 1 es el `YIS` de `hdvSelect`.
- Ambos se generan con un script de un solo uso (no versionado) que lee el escenario de T6, los goldens y
  `assets-out/lang/fr/items.json`.
- `apps/desktop/e2e/visual/sprint25-hdv-sell.spec.ts` (nuevo): elige Pan de Amakna, lote x10 a 2 450 (tasa 24 al 1 %),
  captura `sprint25-hdv-sell`; abre «Mis ventas», espera las 12 filas y captura `sprint25-hdv-history`.
- `apps/desktop/e2e/visual/sprint25-hdv.spec.ts`: tras la captura de filtros de T6 pulsa «Estadísticas», espera la
  gráfica y captura `sprint25-hdv-stats`. Las tres capturas de T6 no cambian.

## Checks nombrados

```
$ pnpm exec vitest run packages/ui/test/hdv/HdvSell.test.tsx --reporter=verbose
 ✓ SellPanel > SellPanel computes tax
 ✓ SellPanel > SellPanel blocks the sale without kamas for the tax and lists own offers
 ✓ SellPanel > sell footer switches to buy mode and opens Mis ventas
 ✓ SalesHistory > SalesHistory pages with more flag
 ✓ SalesHistory > SalesHistory shows empty, busy and unavailable states
 ✓ SalesHistory > SalesHistory retries once when the local window refuses
 ✓ MarketStats > MarketStats defaults to both sources
 ✓ MarketStats > MarketStats hourly buckets for one day
 ✓ MarketStats > MarketStats shows unavailable state

$ pnpm exec vitest run packages/ui/test/hdv packages/game-core/test/hdv packages/protocol/test/packets/hdv.test.ts packages/protocol/test/golden/harness.test.ts
 Test Files  9 passed (9)
      Tests  129 passed (129)
```

`SellPanel computes tax` comprueba la regla de T1 (`GameClient.java:4774`): con tasa 2 %, 2 450 da 49 y 2 499 también
(49,98 truncado, no redondeado hacia arriba como decía el texto del sprint).

Capturas (desde `client/apps/desktop`, con `assets-out`, `electron/dist` y `path.txt` enlazados desde el checkout principal,
retirados antes del commit):

```
$ pnpm exec electron-vite build
✓ built in 4.89s
$ pnpm exec playwright test --project=ui sprint25 --update-snapshots=missing   # tras borrar los PNG de T7
$ pnpm exec playwright test --project=ui sprint25
  ✓  1 [ui] › e2e/visual/sprint25-hdv-sell.spec.ts:69:1 › sprint25: hdv sell mode and sales history (38.5s)
  ✓  2 [ui] › e2e/visual/sprint25-hdv.spec.ts:73:1 › sprint25: hdv buy, set, filters and stats (45.7s)
  2 passed (1.4m)
```

`pnpm check` (desde `client/`): código de salida 0; biome sin errores (25 avisos, los mismos de antes),
`check-tokens: 89 módulos CSS sin colores ni px/rem literales`, `tsc` limpio, `✔ no dependency violations found`, knip
limpio, `Test Files 328 passed (328)`, `Tests 2624 passed (2624)`. El proyecto `protocol-golden` (fuera de `pnpm check`)
sigue fallando solo por `AlE`, como antes.

## Capturas y diferencias con la maqueta

Comparadas con `docs/maquetas/capturas/25-mercadillo-venta.webp` y `fuente/shop/comercio.js` (mandan):

- `sprint25-hdv-sell-ui-linux.png`: «Tu bolsa» con los objetos vendibles del personaje (sin el Llavero ni las hadas artificiales, de tipos que este mercadillo no admite) y Pan de Amakna elegido;
  formulario con lote x10, precio 2 450 y «Tasa de venta: 24 kamas (1 %)…»; «Tus objetos en venta (4 de 400) se
  retiran solos a las 1500 h» con las cuatro ofertas y «Retirar»; pie «Modo compra» y «Mis ventas». Misma estructura,
  colores y orden que la maqueta.
- `sprint25-hdv-history-ui-linux.png`: ventana «Mis ventas» sobre el mercadillo, 12 ventas con icono, cantidad, `+kamas`
  en verde y fecha; «Historial disponible desde 27/09/2026», «Anterior» deshabilitado y «Siguiente» activo (`more` = 1).
- `sprint25-hdv-stats-ui-linux.png`: ventana «Estadísticas» del Anillo del Aventurero, 7 días y Ambos marcados, 8
  cubetas diarias (17/10 a 24/10) con barras y línea, leyenda y fichas «Vendidos: 30», «Kamas: 145 930», «Mínimo:
  4 650», «Máximo: 5 200» y el origen.

Diferencias aceptadas (todas de impacto bajo):

1. **Bolsa en lista, no en rejilla de `ItemSlot` de 48** (texto de T7, paso 1): la maqueta la pinta como lista con
   icono, nombre y cantidad, igual que la lista de modelos del modo compra.
2. **«Mis ventas» y «Estadísticas» son ventanas (`Window`), no una pestaña del pie ni un `Dialog`**: la maqueta abre las
   dos en una ventana aparte sin velo (`gwMake('hstat', …)`); con `Window` se pueden mover y no bloquean el mercadillo.
   Medidas: 560×520 para «Mis ventas» (la maqueta, 560×380, no cabe con 12 filas) y 640×420 para «Estadísticas» (texto).
3. **Formato del precio**: lote en un `<select>` nativo con estilo de tokens (como `.hv-put select`) y precio en
   `NumberInput` sin los botones − y + (subir de uno en uno no sirve para un precio).
4. **Sin «Precio medio» en el formulario de venta**: todo `EH*` exige el modo compra abierto (`bigStore`, `GameClient.java:3566-3568`,
   acción `AUCTION_HOUSE_BUYING`); la maqueta lo pinta con un dato de ejemplo.
5. **Límite visible** como «Tus objetos en venta (N de M)», el texto de la maqueta, en lugar de «N / M objetos en venta».
6. **«quedan 350 h»**: el último campo del `EL` es un 350 fijo del Java (`HdvEntry.java:79`, «350 = temps restant»), no
   las horas reales; se muestra lo que llega. «se retiran solos a las H h» usa `sellHours` del `ECK10` (1500 en el
   Kotlin; el Java mandaría 0 y entonces la nota no sale).
7. **Eje de días** con `dd/mm` en lugar de los días de la semana de la maqueta, porque con 30 días se repetirían. Se
   rotula cada cubeta con 7 días, cada 5 con 30 y cada 4 horas con 24 h.
8. **«Monedero»** también en el modo venta, en el mismo sitio que en el modo compra (la maqueta no lo pone; la tasa se
   paga con esas kamas).
9. **Ficha «Kamas»** añadida a las de la maqueta (vendidos, mínimo, máximo, origen): el texto de T7 pide los totales del
   periodo.

## Desviaciones

1. **Ampliaciones fuera de `packages/ui`** (permitidas por la tarea): emisor `out.hdv.open`, intención `hdvSwitchMode` y
   los selectores `selectHdvSellable`, `selectHdvMarketQuery` y `hdvMarketSeries`, con tests y C4 actualizado. Sin
   `hdvSwitchMode` la UI no podía cambiar de modo (solo había `ER10`/`ER11` a mano en el e2e).
2. **Tasa truncada, no redondeada hacia arriba** (texto de T7, paso 1): manda el Java (`GameClient.java:4774`), como ya
   dejó escrito T1. La vista previa usa `hdvTaxPreview` (aritmética `float` de T5).
3. **Retirar**: el servidor retira la primera oferta con ese `idLínea`, y los lotes de un mismo modelo y efectos lo
   comparten (anexo de T1). «Retirar» en la fila x100 de Trigo puede retirar antes la x1; el `EL` siguiente deja la
   lista bien. No se puede elegir el lote desde el cliente.
4. **Cambio de modo**: el borrador de filtros del modo compra no se conserva al volver desde el modo venta (la ventana se
   desmonta entre el `EV` y el `ECK11`). Tampoco lo conserva el servidor: abre la compra sin categoría.
5. **Escenario de «Estadísticas»** dentro de `sprint25-hdv.jsonl` (un registro más al final) en vez de uno aparte: reutiliza
   la selección del modelo de la prueba de T6 y no cambia sus capturas. «Mis ventas» y el modo venta van en un escenario
   nuevo porque empiezan con `ECK10`.
6. **Datos sintéticos** en `YHV` (12 filas) y en las cubetas de `YHM … M` (siete días), con el formato exacto de los goldens:
   los goldens solo tienen una venta.

## Ficheros

Nuevos: `packages/ui/src/panels/hdv/{SellPanel.tsx,SalesHistory.tsx,MarketStats.tsx,hdvFormat.ts,HdvSell.module.css,HdvStats.module.css}`,
`packages/ui/test/hdv/HdvSell.test.tsx`, `apps/desktop/e2e/visual/sprint25-hdv-sell.spec.ts` y sus dos PNG,
`apps/desktop/e2e/visual/sprint25-hdv.spec.ts-snapshots/sprint25-hdv-stats-ui-linux.png`,
`fixtures/scenarios/sprint25-hdv-sell.jsonl`, este informe.
Modificados: `packages/ui/src/panels/hdv/{HdvWindow.tsx,index.ts}`, `packages/ui/src/{index.ts,i18n/es.json}`,
`apps/desktop/src/renderer/panels/HdvHost.tsx`, `apps/desktop/e2e/visual/sprint25-hdv.spec.ts`,
`fixtures/scenarios/sprint25-hdv.jsonl`, `packages/game-core/src/{index.ts,intents/hdv.ts,intents/index.ts,intents/types.ts,selectors/hdv.ts}`,
`packages/game-core/test/hdv/view.test.ts`, `packages/protocol/src/emit/hdv.ts`,
`packages/protocol/test/{golden/emit-cases.ts,packets/hdv.test.ts}`, `docs/CONTRACTS.md`.
