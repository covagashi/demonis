# Sprint 25, T2 y T5: parsers, emisores, estado e intenciones del HDV

Estado: HECHO (T2 y T5). `pnpm check` en verde (biome, tokens, tsc, dependency-cruiser, knip y vitest) salvo el test del
proyecto `protocol-golden`, que sigue excluido de `pnpm check` por ser PENDIENTE-USUARIO (le falta `AlE` en los goldens, igual que antes).
Ejecutor: Sonnet 5.5. Fecha: 24-oct-2026.

## Qué se hizo

### T2: protocolo (`packages/protocol`)

- `src/packets/hdv.ts` (nuevo): parsers `EHL`, `EHl`, `EHP`, `EHm±`, `EHM±`, `EHS`/`EHSK`, `EL` del modo venta (`parseHdvOffers`),
  `EmK+`, `EmK-`, `YHV|`, `YHM|`, `YIS|` y `parseHdvInfo` (cabecera de `ECK10`/`ECK11`). Cada uno cita su origen Java. Tipos
  exportados desde `@dc/protocol`.
- `src/packets/exchange.ts`: `exchange.create` gana `hdv?: HdvInfo` en los tipos 10 y 11 (no se duplica el parser de `ECK`).
  La entrada `EL` delega en `parseHdvOffers` cuando `ParseContext.exchangeType === 10` (`also: ["exchange.hdvOffers"]`); con otros
  tipos sigue igual. `EmK+`/`EmK-` son entradas propias (prefijo más largo que `EmK`), así que `EmKO±` no cambia.
- `src/emit/hdv.ts` (nuevo, `out.hdv`): `types`, `lines`, `price`, `buy`, `search`, `sell`, `withdraw`, `history`, `sales`, `market`,
  `itemSet`. Lanzan `RangeError` fuera de rango (días ∉ {1,7,30}, origen ∉ 0..2, página de `YHV` > 10000 o de `YHM` > 83, tipo > 1000,
  búsqueda codificada > 64, líneas > 60/420/80, precio fuera de 1 a 2 000 000 000, lote ∉ {1,10,100}).
- `src/items/itemString.ts`: `parseEffectsWithRarity` (efectos sin `f186` más la rareza).
- Golden: quitada la excepción `KNOWN_MALFORMED` de `hdv/sell.jsonl` en `test/golden/harness.ts`; añadidos 9 casos de reemisión
  (`EMIT_CASES`: `types`, `lines`, `price`, `buy`, `search`, `sell`, `history`, `sales`, `market`, `itemSet`; `withdraw` coincide byte a byte con
  `out.exchange.removeItem` y se prueba en `hdv.test.ts`). Los regex de reemisión excluyen a propósito las sondas fuera de rango de T1
  (`YHV|6|10001`, `YHM|19|…|5|…`, `EHB0|4|5`, etc.). Snapshot de goldens actualizado (los `EmK+` pasan de `malformed` a `exchange.hdvOfferAdded`).
- Tests nombrados (`packages/protocol/test/packets/hdv.test.ts`): `parses EHl lines with empty lot prices`, `strips f186 from EHl effects`,
  `parses EHm plus and minus`, `parses YHV rows with encoded names`, `parses YHV without rows`, `parses YHM market buckets`,
  `parses YHM sales totals`, `parses YIS tiers and conditionals`, `parses YIS none and busy`, `hdvMarket rejects source 3`; más ECK, EL/EmK, almas y emisores.

### T5: estado (`packages/game-core`)

- `state/hdv.ts`: `HdvState` (en `ExchangeState.hdv`), `DemonisHdvState` (en `DemonisState.hdv`), constantes y `hdvRequestLine`.
- `reducers/hdv.ts`: reducers de los paquetes y de los eventos locales `hdv.retryDue` y `hdv.sent`; `reduce.ts`, `reducers/exchange.ts` (ECK crea el
  estado) y `movement/local.ts` cableados. `Im068/172/176/058/065` se leen del `info.message` existente.
- `movement/scheduler.ts`: `syncHdv` (un temporizador por `dueAt` pendiente y envío de las peticiones `resend`), con el mismo patrón que `fight.passSent`.
- `intents/hdv.ts`, `intents/types.ts`, `intents/index.ts`: nueve intenciones (ver API).
- `selectors/hdv.ts`: selectores de vista para T6 y T7.
- `hdv/rules.ts`: `hdvTax`, `hdvLotIndex`, `isHdvLot`.
- Tests nombrados (`packages/game-core/test/state/hdv.test.ts`): `ignores EHl of another template`, `EHM minus removes selected template`,
  `buy refused locally without kamas`, `only latest reqId is applied`, `busy retries once after window`, `YIS sent only for models with set`;
  además venta, ofertas propias, almas, caducidad de compra, diferido de `YIS`, `hdvTax` (`test/hdv/rules.test.ts`) y selectores (`test/hdv/view.test.ts`).
- Contratos: `docs/CONTRACTS.md`, C3 y C4 (ampliaciones del sprint 25 y dos filas en el registro).

## Reglas que se aplican (vienen de T1)

- `EmK+<idLínea>|<cant>|<idModelo>|<efectos>|<precio>|350`, `EmK-<id>` y `EL<idLínea>;<cant>;<idModelo>;<efectos>;<precio>;350` separadas por `|`
  (`SocketManager.java:2470-2486`, `HdvEntry.java:74-89`). Esos tres alimentan `HdvState.sell`.
- Almas (85, 124, 125): `HdvState.soulType` es `true` y se documenta que `templates` y `selected` son ids de **monstruo**; el `templateId` de cada
  línea es la **piedra**. Por eso `EHm+` en almas no se compara con `selected`, `hdvSelect`/`hdvSearch` no piden `YIS`, y el selector no filtra la lista.
- Tasa: `hdvTax(price, tax) = trunc(fround(fround(price) * fround(fround(tax) / 100)))`. Comprobado: 1000 con 1 % = 10, 5 con 1 % = 0, y por encima de unos 17,5 millones
  da 1 más que la división exacta (17 585 099 da 175 851, `floor(precio/100)` da 175 850).
- No hay golden `buy.jsonl` (el servidor Kotlin expulsa al comprador, `docs/server-issues.md`). `EHm-`, `EHm+`, `Im068` y `Im172` se han implementado con el formato del
  Java (`GameClient.java:3610-3619`, `HdvLine.java:155-161`) y se prueban con líneas sintéticas. No se ha visto un `EHm+` real: queda sin verificar contra el servidor.

## Desviaciones

1. **Campo `type` de las intenciones**: `hdvOpenType{type}`, `hdvSearch{type, …}` y `hdvSalesQuery{… type …}` chocan con el discriminante `type` de `Intent`. Se llaman
   `category` (las dos primeras) e `itemType` (la tercera).
2. **Lote en unidades**: en emisores, intenciones y estado `lot` es 1, 10 o 100 (no el código 1/2/3 del protocolo); el emisor convierte.
3. **Ventana de 400 ms de `YHV`/`YHM`**: el servidor las limita por separado (`HdvHistoryProtocol` y `HdvMarketProtocol` tienen su propio mapa), así que `YHV`
   tiene su ventana y `YHM` la suya (la comparten `H` y `M`); no es una sola ventana de sesión.
4. **`YHV`/`YHM` rechazan, `YIS` difiere**: dentro de la ventana, `hdvHistoryPage`, `hdvSalesQuery` y `hdvMarketQuery` se rechazan con `busy` (la UI debe esperar o
   hacer debounce); la petición `YIS` de `hdvSelect`/`hdvSearch` no se rechaza, se difiere hasta cumplirse los 200 ms (gana la última) para no perder la panoplia.
5. **Reintento**: tras un `busy` del último `reqId`, un solo reintento a `now + ventana` con `reqId` **nuevo** (la respuesta `busy` vieja deja de contar).
6. **`EHP` y `EHL` también se filtran**: `EHP` solo se aplica al modelo seleccionado y `EHL` solo a la categoría abierta (el sprint solo lo pedía para `EHl`).
7. **`EHM-` del seleccionado** además deja `selected = null` y `average = null`.
8. **Campos añadidos a `HdvState`**: `soulType`, `searchFound` y `sell.session` (ofertas puestas en esta sesión por `EmK+`; `sell.offers` es la última `EL`). El Kotlin manda `EL`
   vacío y `lineId` 0 (T1, fallos 2 y 3): hasta que se arregle, `selectHdvSellView` cae a `session` si `offers` está vacío (`source: "session"`). Con `lineId` 0 constante no se puede
   distinguir una oferta de otra y `hdvWithdraw` falla en el servidor (`cs` de error). **Resuelta** (T1b): el Kotlin arreglado manda `EL` con ofertas y `lineId` distintos por línea (91cc0460); `sell.session` queda como respaldo documentado antes del primer `EL`.
9. **Compra pendiente**: `pendingBuy` se cierra con `EHm-` de esa línea, `Im068` o `Im172`; si el servidor solo contesta con un `cs` (errores `[1]`/`[2]`), caduca a los 5 s **Resuelta** (T1b): con el servidor arreglado (91cc0460) la respuesta real a `EHB` es `EHm-<línea>`, `EHm+`, `Im068`; `pendingBuy` se cierra con `EHm-` (antes que `Im068`) y hay test sobre `buy.jsonl`.
   (`HDV_BUY_TIMEOUT_MS`); `hdvBuy` ignora una pendiente caducada.
10. **`DemonisState.hdv` es obligatorio**: `createInitialState` lo crea; el snapshot `bot-enter` se actualizó. Un test de héroes que fabrica `demonis` a mano usa un `as unknown`, sin cambios.
11. `hdvSell` rechaza con `limit` si `maxAccountItems` ya está lleno y con `kamas` si no llega la tasa; no comprueba nivel máximo ni ligado (el cliente no sabe `isAttach`).
12. `hdvWithdraw` envía siempre `EMO-<oferta>|1`: el Java solo exige cantidad > 0 y retira la primera oferta de la línea; confirmado con `sell.jsonl` (los lotes de una misma línea comparten `lineId`).
13. (T1b) Con `EL` real: `EmK+` solo anota en `sell.session`; `EmK-` quita la primera oferta de ese `lineId` en `offers` y `session`; `selectHdvSellView` e `hdvSell` usan `offers` en cuanto ha llegado un `EL` (`listed`), aunque venga vacío, y caen a `session` solo antes del primer `EL`.

## API pública para T6 y T7 (todo se exporta desde `@dc/game-core`; los tipos de paquete, desde `@dc/protocol`)

### Estado

```ts
state.exchange?.hdv: HdvState            // solo mientras ECK10/ECK11 está abierto
interface HdvState {
  info: HdvInfo;                         // { mode:"buy"|"sell", lots, types, tax /*%*/, levelMax, maxAccountItems, sellHours }
  type: number | null;                   // categoría abierta
  soulType: boolean;                     // 85|124|125: templates/selected son ids de monstruo
  templates: readonly number[];          // última EHL de la categoría
  selected: number | null;
  lines: ReadonlyMap<number, HdvLineView>;   // HdvLineView = { lineId, templateId, effects, rarity, prices:[p1,p10,p100] (null = sin lote) }
  average: number | null;                // EHP del seleccionado
  pendingBuy: { lineId, lot, price, templateId, at } | null;
  lastMessage: "bought"|"buyError"|"noKamas"|"maxOffers"|"sold" | null;
  searchFound: boolean | null;
  sell: { offers: readonly HdvOfferView[]; listed: boolean; session: readonly HdvOfferView[] };
}                                        // HdvOfferView = { lineId, lot, templateId, effects, rarity, price /*del lote*/, hours }

state.demonis.hdv: DemonisHdvState       // vive toda la sesión
  nextReqId; history; sales; market; itemSet   // HdvReadSlot<Q, D> = { reqId, query, status, data, sentAt, retried, dueAt, resend }
  itemSets: ReadonlyMap<templateId, HdvItemSetData | "none" | "missing">
  lastSentAt: { yhv, yhm, yis }
// status: "idle"|"loading"|"ok"|"busy"|"invalid"|"unavailable"|"none"|"missing"
```

### Intenciones (`session.do({ type, … })`; `lot` = 1 | 10 | 100)

| Intención | Envía | Rechazos |
|---|---|---|
| `{ type:"hdvOpenType", category }` | `EHT<category>` | `phase`, `fight`, `invalid` (no es modo compra, o categoría fuera de `info.types`) |
| `{ type:"hdvSelect", templateId }` | `EHl`, `EHP` y, si el modelo tiene panoplia y no es de almas, `YIS` | `invalid`, `notFound` (no está en `templates`) |
| `{ type:"hdvBuy", lineId, lot }` | `EHB<línea>\|<código>\|<precio>` con el precio de la línea | `notFound`, `invalid` (no hay ese lote), `busy` (compra pendiente < 5 s), `kamas` |
| `{ type:"hdvSearch", category, templateId }` | `EHS` (+ `YIS`) y deja el modelo seleccionado | `invalid` |
| `{ type:"hdvSell", guid, lot, price }` | `EMO+<guid>\|<código>\|<precio>` | `invalid` (lote > pila, objeto equipado, precio fuera de 1..2e9), `notFound`, `limit`, `kamas` (tasa) |
| `{ type:"hdvWithdraw", offerId }` | `EMO-<oferta>\|1` | `notFound`, `invalid` |
| `{ type:"hdvHistoryPage", page }` | `YHV\|<req>\|<página>` | `invalid` (0..10000), `busy` |
| `{ type:"hdvSalesQuery", page, days, itemType, search }` | `YHM\|<req>\|H\|…` | `invalid` (página 0..83, días 1/7/30, tipo 0..1000, búsqueda ≤ 64 codificada), `busy` |
| `{ type:"hdvMarketQuery", templateId, days, source }` | `YHM\|<req>\|M\|…` | `invalid`, `busy` |

`hdvSelect`/`hdvSearch` necesitan el lang en `handleIntent(..., lang)` para saber si el modelo tiene panoplia (lo pasa la sesión como en `equipItem`). Todas exigen mundo y fuera de pelea
(`phase`, `fight`); las de compra y venta exigen además el intercambio del modo correspondiente abierto.

### Selectores (puros; `index = buildModelIndex(lang, info.types)` lo guarda quien llama; `now` = reloj de la sesión)

```ts
selectHdvBuyView(state, index, criteria: FilterCriteria, now): HdvBuyView | null
// { mode:"buy", tax, levelMax, sellHours, categories, type, soulType,
//   models: HdvModelRow[]  /* { id, name|null, level|null, type|null, setId|null, selected } filtrados con filterModels (sin filtrar en almas) */,
//   totalModels, kamas, buyPending, lastMessage, searchFound,
//   selected: { templateId, model: HdvModel|null, average, groups: [{ lot:1|10|100, rows: HdvOfferRow[] }] /* siempre los tres */,
//               itemSet: { status, data: HdvItemSetData|null } | null } | null }
// HdvOfferRow = { lineId, lot, price /*del lote*/, unitPrice, best /*la más barata de su lote*/, affordable, pending, effects, rarity, templateId }
selectHdvSellView(state, index): HdvSellView | null
// { mode:"sell", tax, maxOffers, sellHours, offers: HdvSellRow[] /* { lineId, lot, templateId, name|null, effects, rarity, price, hours } */,
//   source:"server"|"session", full, kamas, lastMessage }
hdvTaxPreview(state, price): number         // tasa del HDV abierto
hdvTax(price, taxPercent): number           // aritmética de Java
isHdvBuyPending(state, now): boolean
selectHdvHistory(state): HdvReadView<HdvHistoryData>      // { status, loading, data: { page, since, more, rows: HdvSaleRow[] } | null }
selectHdvStats(state): { sales: HdvReadView<HdvSalesData>; market: HdvReadView<HdvMarketData> }
// HdvSalesData = { since, more, rows, sales, units, kamas }; HdvMarketData = { since, until, buckets: { start, units, kamas, last }[] }
```

Notas para la UI: los efectos de `rows` ya vienen sin `f186` (la rareza va en `rarity`); `HdvSaleRow.name` ya está decodificado; el nombre de las almas (monstruos) no sale del índice de
objetos, lo pone quien dibuja (`HdvModelRow.name` es `null`). El texto de `Im068`/`Im172`/… va por el chat (`info.message` existente); `lastMessage` solo da el código.

## Hallazgos y pendientes

- `buy.jsonl`, `EL` y `EmK-` reales ya están (T1b, servidor 91cc0460) y hay tests de estado sobre ellos. `Im172` sigue cubierto por `buy-error.jsonl`; la compra de lotes x10 y x100 no se ha capturado.
- Pregunta de T3 aún abierta (referencia de `ISTA` frente a `statsTemplate` del servidor): no afecta a esta tarea.
- Comandos: `cd client && pnpm check` (con `assets-out` enlazado desde el checkout principal, no versionado).
