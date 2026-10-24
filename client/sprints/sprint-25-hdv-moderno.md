# Sprint 25: Demonis, HDV moderno (búsqueda y filtros en el cliente, «Mis ventas», «Estadísticas» y «Panoplia»)

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (capturas, parsers `EH*`/`YHV`/`YHM`/`YIS`, índice de modelos y motor de filtros con tests de tabla) + OPUS (ventana del HDV: secciones plegables, «Añadir efecto», fichas, modo venta y estadísticas, con muchos estados) |
| Revisión | OPUS final; T2 a T5 (spec cerrada) pasan directas con sus checks en verde; T6 y T7 llevan revisión con capturas |
| Depende de | 21 (inventario, `parseItemString`, textos de efectos `formatEffect`), 22 (máquina de intercambio y `ECK`) |
| Carril | Serie |
| Acerca al modo Héroes | No |

## Objetivo

Al terminar, en un HDV de Demonis el jugador ve la ventana moderna de la captura `hdv-moderne.png`: categorías nativas, búsqueda por nombre sin tildes ni mayúsculas, rango de nivel, filtros acumulables por características principales y secundarias, daños, resistencias y panoplia aplicados a las **referencias naturales del modelo**, ficha con pestañas Efectos / Condiciones / Panoplia, ofertas x1/x10/x100 con compra y precio medio, modo venta, historial «Mis ventas» y «Estadísticas» del objeto. Se comprueba con goldens, tablas del motor de filtros, capturas aprobadas y `pnpm test:e2e -- sprint25`, que pone un objeto a la venta con una cuenta y lo compra con otra.

## Contexto mínimo

### Maqueta aprobada (manda sobre las maquetas de texto de este sprint)

Aprobada por el usuario en octubre de 2026 (índice y decisiones globales en `docs/maquetas/README.md`). Si el texto de una tarea y la maqueta no coinciden en lo visual, manda la maqueta; los datos y las reglas de protocolo siguen saliendo del Java de Demonis.

Mercadillo v14 (20-oct-2026), hecho sobre `hdv-moderne.png` con el estilo del resto. Capturas `docs/maquetas/capturas/25-mercadillo.webp` y `25-mercadillo-venta.webp`; comportamiento en `docs/maquetas/fuente/shop/comercio.js`.

- Misma estructura que la captura de Demonis: columna izquierda con «Objetos en venta» y nivel mínimo y máximo, «Categoría», lista de modelos (seleccionado en `--c-accent-soft`), búsqueda sin tildes con «Restablecer», secciones plegables de filtros con «+ Añadir un efecto» y filas mínimo / máximo, y «Monedero»; a la derecha, la ficha con nombre y nivel, icono y pods, pestañas Efectos / Condiciones / Panoplia, ofertas x1 / x10 / x100 con la mejor resaltada y «Comprar», y «Precio medio». Pie: «Modo venta» y «Estadísticas».
- «Comprar» pide confirmación («¿Comprar <objeto>? Por N kamas. Te quedarán N») y está deshabilitado si no llegan las kamas.
- **Modo venta:** tu bolsa a la izquierda; a la derecha, lote, precio y la tasa calculada al momento (la tasa real llega en `ECK11`; el 2 % de la maqueta es un ejemplo) y la lista de tus objetos en venta con las horas que les quedan y «Retirar». Pie: «Modo compra» y «Mis ventas».
- **Estadísticas:** ventana aparte con gráfica de barras (unidades vendidas por día) y línea (precio medio), leyenda y chips de vendidos, mínimo, máximo y origen.

### Ampliaciones de contratos

- **Ampliación de C3**: kinds `exchange.hdvTemplates` (`EHL`), `exchange.hdvLines` (`EHl`), `exchange.hdvPrice` (`EHP`), `exchange.hdvLineUpdate` (`EHm`), `exchange.hdvTemplateUpdate` (`EHM`), `exchange.hdvSearch` (`EHS`/`EHSK`), `demonis.hdvHistory` (`YHV`), `demonis.hdvMarket` (`YHM`), `demonis.itemSet` (`YIS`). `exchange.create` (sprint 22) se amplía para `ECK10`/`ECK11` con `hdv: HdvInfo`.
- **Ampliación de C4**: `SessionState.exchange.hdv: HdvState` (T5) y `demonis.hdv: { history, market, itemSets }` (respuestas por `reqId`). Intenciones en `intents/hdv.ts`.
- **Ampliación de `LangData`**: `items` (`I.u`, `I.t`), `itemstats` (`ISTA`), `itemsets` (`IS`), `effects` (`E`) del sprint 06 (A §5.2).
- **Ampliación de C6**: si T3 encuentra modelos sin referencia en `ISTA`, `tools/pipeline` añade `assets-out/demonis/itemstats-extra.json` (`{ "<idModelo>": "<statsTemplate>" }`) generado offline desde `Demonis/00-kit/db-1.43.7/demonis_game.sql`, tabla `item_template`, columna `statsTemplate`.

### HDV nativo (VERIFICADO `game/GameClient.java:3530-3700`, `hdv/*.java`, `common/SocketManager.java:2419-2468`)

| Dir | Paquete | Formato | Fuente |
|---|---|---|---|
| S→C | `ECK11` (compra) / `ECK10` (venta) | `ECK11\|1,10,100;<tipos separados por ,>;<tasa con punto>;<nivelMax>;<máxObjetosCuenta>;-1;<horasDeVenta>` | `GameClient.java:5590-5593, 5663-5665`; `hdv/Hdv.java:70-75, 262-264` |
| C→S | `EHT` | `EHT<tipo>` | `:3615-3651` |
| S→C | `EHL` | `EHL<tipo>\|<idModelo>;<idModelo>;…` (vacío tras `\|` si no hay) | `SocketManager.java:2451-2460`; `hdv/HdvCategory.java:63-71` |
| C→S | `EHl` | `EHl<idModelo>` | `:3584-3606` |
| S→C | `EHl` | `EHl<idModelo>\|<línea>\|<línea>…` con `<línea> = <idLínea>;<efectos>;<precio x1>;<precio x10>;<precio x100>;<idModelo>` (precio vacío = sin lote) | `hdv/HdvTemplate.java:58-68`; `hdv/HdvLine.java:132-140` |
| S→C | `EHM-` | `EHM-<idModelo>` (el modelo ya no tiene ofertas) | `GameClient.java:3598-3604` |
| C→S | `EHP` | `EHP<idModelo>` | `:3608-3614` |
| S→C | `EHP` | `EHP<idModelo>\|<precioMedio>` (`\|0` si es alma o el modelo no existe) | `SocketManager.java:2433-2440` |
| C→S | `EHB` | `EHB<idLínea>\|<lote 1\|2\|3>\|<precio>` (1 = x1, 2 = x10, 3 = x100) | `:3536-3582` |
| S→C | `EHm` | `EHm-<idLínea>` y, si quedan ofertas, `EHm+<idLínea>\|<idModelo>\|<efectos>\|<p1>\|<p10>\|<p100>\|<idModelo>`; después `As`, `Ow` e `Im068` (comprado) o `Im172` (error) | `:3570-3580`; `HdvLine.java:153-160` |
| C→S | `EHS` | `EHS<tipo>\|<idModelo>` (buscar) | `:3652-3700` |
| S→C | `EHS` / `EHSK` | `EHS` no encontrado; `EHSK` + `EHL<tipo>\|<idModelo>` + `EHP` + `EHl` | `:3666-3700` |
| C→S | `EMO+` (venta) | `EMO+<guid decimal>\|<lote 1\|2\|3>\|<precio>` | `GameClient.java:4685-4700` |
| C→S | `EMO-` (retirar) | `EMO-<idOferta>\|<cantidad>` | `:4657-4684` |

- `<efectos>` de una línea: formato de efectos del sprint 21; en tipos 10, 11, 16 y 17 se añade `f186#<64..67>#0#0#0d0+0` con la rareza (`HdvLine.java:146-150`). Se quita al mostrar.
- Almas llenas: `EHl` va por `parseSouls` (`:3584-3588`); formato a capturar en T1.
- **INFERIDO**: el método que manda la lista de ofertas propias en modo venta está vacío en Demonis (`SocketManager.java:2470-2471`); T1 captura qué llega al abrir el modo venta, al poner y al retirar.
- `Im` del HDV con texto en lang (`lang` familia `lang`, claves `Im…`): se muestran traducidos por el sistema de avisos del sprint 16.

### «Mis ventas» `YHV` (VERIFICADO `feature/hdv/HdvHistoryProtocol.java:15-33`, `HdvSaleStore.java:124-135`)

- C→S `YHV|<reqId 1..12 dígitos>|<página 0..10000>` (línea ≤ 60).
- S→C `YHV|<reqId>|<idPersonaje>|<página>|ok|<desdeMs>|<más 0|1>|<fila>!<fila>…`, con `<fila> = <idModelo>~<nombre codificado, espacios %20>~<cantidad>~<kamas>~<fechaMs>`; 12 filas por página. Sin filas: termina en `|` tras `<más>`.
- Errores: `YHV|<reqId>|<idPersonaje>|<página>|busy` (menos de 400 ms desde la anterior) o `…|unavailable`.

### «Estadísticas» `YHM` (VERIFICADO `feature/hdv/HdvMarketProtocol.java:13-38`, `HdvSaleStore.java:142-196`)

- Ventas propias filtradas: C→S `YHM|<reqId>|H|<página 0..83>|<días 1|7|30>|<tipo 0..1000, 0 = todos>|<búsqueda codificada, ≤ 64>` → S→C `YHM|<reqId>|<idPersonaje>|H|ok|<desdeMs>|<más>|<filas como YHV>|<ventas>|<unidades>|<kamas>`. La búsqueda se compara con el nombre guardado (`LOCATE`).
- Mercado de un modelo: C→S `YHM|<reqId>|M|<idModelo>|<días 1|7|30>|<origen 0..2>` → S→C `YHM|<reqId>|<idPersonaje>|M|ok|<desdeMs>|<hastaMs>|<inicio>~<unidades>~<kamas>~<últimaMs>!…`. Cubetas de **1 h** con 1 día y de **1 día** con 7 o 30.
- **Origen VERIFICADO** (`HdvSaleStore.java:177`): `0` = jugadores, `1` = HDV automático, `2` = ambos. Esto corrige lo INFERIDO en D §3.3 (0 = todos).
- Errores: `…|<H o M>|invalid`, `…|busy` (400 ms), `…|unavailable`. Línea ≤ 420.

### «Panoplia» `YIS` (VERIFICADO `object/ItemSetPreview.java:15-58`)

- C→S `YIS|<reqId>|<idModelo>` (línea ≤ 80).
- S→C `YIS|<reqId>|<idPersonaje>|<idModelo>|ok|<panoPedida>|<panoEfectiva>|<piezasActivas>|<mixta 0|1>|2~<efectos>!3~<efectos>…|<condicionales>`, con `<efectos> = <idHex>#<valorHex>#0#0` separados por `,` (solo valores positivos, `client/other/Stats.java:139-151`); `<condicionales>` vacío o `3~<idPM hex>#1#0#0!6~<idPA hex>#1#0#0` (panoplia 166).
- Otros: `…|none` (sin panoplia), `…|missing`, `…|busy` (menos de 200 ms).

### Filtros sobre referencias naturales (VERIFICADO (doc) `Demonis/04-Management/Web/public/docs/fm-hdv-1855.html`; datos VERIFICADOS)

- Referencia de un modelo = su `statsTemplate`: lista separada por `,` de `<idHex>#<minHex>#<maxHex>#<p3>#<dados>`. `lang.itemstats.ISTA[id]` es esa misma cadena: el ejemplo de A §5.2 `ISTA[2] = "3b1#0#0#9,3d7#258#1#64"` coincide con la fila 2 de `item_template` en `00-kit/db-1.43.7/demonis_game.sql`.
- Máximo natural de un efecto: `max > 0 ? max : min`; si el efecto aparece varias veces, el mayor (regla de `feature/rarity/ItemRarity.java:58-63`).
- Un criterio `{ efecto, mínimo, máximo? }` se cumple si `máximoNatural >= mínimo` y, si hay máximo, `máximoNatural <= máximo`. Los criterios se combinan con **Y**. Un exótico de una oferta no hace admisible al modelo.
- Nombre: comparación sin mayúsculas ni tildes (NFD y quitar marcas). Nivel por defecto 1 a 200. Panoplia = la del modelo. Tras filtrar, orden por nivel creciente y después por nombre (doc 1.8.55-h5). Espera de 250 ms tras escribir antes de recalcular.
- Grupos de efectos de la UI (ids VERIFICADOS en `fight/spells/EffectConstant.java`; los textos salen de `lang.effects.E[id].d`):

| Sección | Efectos (id decimal) |
|---|---|
| Características principales | Vitalidad 125, Sabiduría 124, Fuerza 118, Inteligencia 126, Suerte 123, Agilidad 119, PA 111, PM 128, Alcance 117, Invocaciones 182, Iniciativa 174, Prospección 176, Pods 158 (`:69-114`) |
| Características secundarias | Golpes críticos 115, Curas 178, Reenvío de daños 220, Daños de trampa 225, % daños de trampa 226, Esquiva PA 160, Esquiva PM 161 (`:72-130`) |
| Daños | Daños 112, % daños 138, Daños físicos 142, Dominio de arma 165, y daños y robos de arma 91 a 100 (`kernel/Constant.java:497`) |
| Resistencias | % tierra 210, % agua 211, % aire 212, % fuego 213, % neutra 214; fijas, según el texto del lang `es`/`fr` que ve el jugador: tierra 240, agua 241, aire 242, fuego 243, neutra 244 (el Java del servidor las trata en otro orden, ver la trampa); PvP % 250 a 254 y PvP fijas 260 a 264 en el mismo orden que las % (`:118-155`) |
| Panoplias | Lista de `lang.itemsets.IS` con modelos en la categoría actual |

Ojo con las resistencias fijas 240 a 244: el lang (`es`/`fr`) las rotula 240 tierra, 241 agua, 242 aire, 243 fuego, 244 neutra, y la UI usa el lang. El Java del servidor las trata como 240 fuego, 241 neutra, 242 tierra, 243 agua, 244 aire (`EffectConstant.java:131-135`, `Formulas.java:843` y `:869`, `Player.java:2873-2885`): posible fallo de upstream anotado en `docs/server-issues.md` (7); no se toca el servidor.

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/hdv/*.jsonl` | Capturas (T1) |
| `fixtures/scenarios/sprint25-hdv.jsonl` | Escenario de réplica para capturas |
| `packages/protocol/src/packets/hdv.ts` | Parsers y emisores `EH*`, `YHV`, `YHM`, `YIS` |
| `packages/game-core/src/hdv/{models,filters,groups}.ts` | Índice de modelos, motor de filtros y grupos de efectos |
| `packages/game-core/src/state/hdv.ts`, `intents/hdv.ts` | Estado, correlación por `reqId` e intenciones |
| `tools/pipeline/src/stages/itemstats-extra.ts` | Solo si T3 lo necesita |
| `packages/ui/src/panels/hdv/*` | Ventana del HDV |
| `packages/ui/test/hdv/*.test.tsx`, `apps/desktop/e2e/visual/sprint25-*.spec.ts` | Componentes y capturas |
| `tools/bot/e2e/sprint25-hdv.e2e.ts` | E2E con dos cuentas |
| `sprints/reports/sprint-25.md` | Informe |

## Tareas

### T1: capturas del HDV nativo y de los paquetes Demonis (SONNET, captura con el oráculo y el bot)

- **Lectura:** `tools/oracle-proxy/CAPTURAS.md`; C9; este sprint, tablas de paquetes.
- **Pasos:**
  1. Elige en la BD local un HDV de recursos y uno de equipamiento accesibles (mapa, celda, id) y anótalos; con la consola admin, da kamas y dos objetos a `dctest1` (`ITEM <plantilla> <cantidad>`, `command/CommandAdmin.java:2159`).
  2. Graba en `fixtures/golden/hdv/`: `buy-browse.jsonl` (apertura `ECK11`, `EHT`, `EHL`, `EHl`, `EHP`, `EHM-`), `buy.jsonl` (`EHB` con `dctest2` sobre la oferta de `dctest1`: `EHm-`, `EHm+`, `As`, `Ow`, `Im068`), `buy-error.jsonl` (`Im172` o `cs`), `search.jsonl` (`EHS` encontrado y no encontrado), `sell.jsonl` (`ECK10`, lo que llega al abrir, `EMO+` con lote y precio, respuesta, `EMO-`, respuesta), `souls.jsonl` (`EHl` de una categoría de almas si existe), `history.jsonl` (`YHV` páginas 0 y 1, `busy`), `market.jsonl` (`YHM … H` y `YHM … M` con origen 0, 1 y 2 y días 1, 7 y 30; `invalid`), `itemset.jsonl` (`YIS` de un modelo con panoplia, uno sin panoplia, `busy`).
  3. En el informe, tabla con el formato **exacto** de: lo que llega al abrir el modo venta, la respuesta a `EMO+`/`EMO-` en venta, y el `EHl` de almas, con su método Java. T2 no implementa esos tres sin la tabla.
  4. Deja inventarios y kamas como estaban.
- **Checks nombrados:** ficheros con líneas `in`; `oracle-proxy lint fixtures` en verde; tabla de formatos en el informe.
- **Test primero:** no.

### T2: parsers y emisores del HDV (SONNET, formatos cerrados con goldens)

- **Lectura:** este sprint, tablas «HDV nativo», «Mis ventas», «Estadísticas» y «Panoplia»; tabla de T1; `packages/protocol/src/items/itemString.ts` (sprint 21); C3.
- **Pasos:**
  1. `ECK10`/`ECK11` → `HdvInfo = { mode:"buy"|"sell", lots:[1,10,100], types:number[], tax:number, levelMax, maxAccountItems, sellHours }`.
  2. `EHL` → `{ type, templates:number[] }`; `EHl` → `{ templateId, lines:[{ lineId, effects: ItemEffect[], rarity, prices:[p1|null, p10|null, p100|null] }] }` (rareza sacada de `f186`); `EHP` → `{ templateId, average }`; `EHm` → `{ op:"-", lineId } | { op:"+", line }`; `EHM` → `{ op, templateId }`; `EHS`/`EHSK` → `{ found }`.
  3. `YHV` → `{ reqId, playerId, page, status:"ok"|"busy"|"unavailable", since?, more?, rows?:[{ templateId, name (decodificado), quantity, kamas, at }] }`; `YHM` → con `mode:"H"` (más `sales`, `units`, `kamas`) o `mode:"M"` (`since`, `until`, `buckets:[{ start, units, kamas, last }]`) y `status ∈ ok|busy|invalid|unavailable`; `YIS` → `{ reqId, playerId, templateId, status:"ok"|"none"|"missing"|"busy", requestedSet?, effectiveSet?, active?, mixed?, tiers?:[{ pieces, effects }], conditional?:[{ pieces, effects }] }`.
  4. Emisores: `hdvTypes(type)` `EHT`, `hdvLines(id)` `EHl`, `hdvPrice(id)` `EHP`, `hdvBuy(lineId, lot, price)` `EHB`, `hdvSearch(type, id)` `EHS`, `hdvSell(guid, lot, price)` `EMO+`, `hdvWithdraw(offerId, qty)` `EMO-`, `hdvHistory(reqId, page)`, `hdvSales(reqId, page, days, type, search)` (búsqueda con `encodeURIComponent`, ≤ 64), `hdvMarket(reqId, template, days, source)`, `itemSet(reqId, template)`. Lanzan si un argumento sale de su rango (días ∉ {1,7,30}, origen ∉ 0..2, página fuera de rango, línea más larga que el límite del servidor).
- **Checks nombrados:** `parses EHl lines with empty lot prices`, `strips f186 from EHl effects`, `parses EHm plus and minus`, `parses YHV rows with encoded names`, `parses YHV without rows`, `parses YHM market buckets`, `parses YHM sales totals`, `parses YIS tiers and conditionals`, `parses YIS none and busy`, `hdvMarket rejects source 3`, golden `hdv/*` en verde.
- **Test primero:** no (spec cerrada; goldens primero por la regla 9).

### T3: índice de modelos y cobertura de referencias (SONNET, datos con salida determinista)

- **Lectura:** este sprint, «Filtros sobre referencias naturales»; A §5.2 (filas `items`, `itemstats`, `itemsets`); `Demonis/00-kit/db-1.43.7/demonis_game.sql` (solo la tabla `item_template`, con `grep`); `packages/game-core/src/items/` (sprint 21).
- **Pasos:**
  1. Script `tools/bot/scripts/check-itemstats.ts`: compara `ISTA` del lang `es` con `item_template.statsTemplate` del volcado. Informe: modelos con referencia en el volcado y sin `ISTA`, diferencias de contenido, y recuento por tipo. Salida en el informe del sprint.
  2. Si faltan modelos (por ejemplo Frigost o clases modernas), etapa `itemstats-extra` del pipeline que escribe `assets-out/demonis/itemstats-extra.json` solo con los que faltan (orden por id, determinista) y la fusiona `@dc/assets-runtime` al cargar lang. Si no falta ninguno, no se crea y se anota.
  3. `hdv/models.ts`: `buildModelIndex(lang, types)` → por modelo `{ id, name, nameKey (sin tildes ni mayúsculas), type, level, setId|null, conditions (de I.u, campo a confirmar en este paso), refs: Map<efecto, { min, max, natMax }> }`. Construcción perezosa por tipo y en caché.
- **Checks nombrados:** `check-itemstats` sin diferencias de contenido (o con la lista explicada en el informe); `buildModelIndex: natMax uses max when positive`, `buildModelIndex: duplicated effect keeps highest`, `buildModelIndex: nameKey strips accents`, `buildModelIndex: same output twice`.
- **Test primero:** no.

### T4: motor de filtros (SONNET, reglas con tabla de casos)

- **Lectura:** este sprint, «Filtros sobre referencias naturales»; `packages/game-core/src/hdv/models.ts` (T3).
- **Pasos:**
  1. Tests primero (tabla de al menos 20 casos con modelos sintéticos y 5 con modelos reales del lang), salida en rojo en el informe.
  2. `hdv/groups.ts`: los cinco grupos de la tabla del contexto con sus ids.
  3. `filterModels(index, templatesEnVenta, criteria)` con `criteria = { text, levelMin=1, levelMax=200, effects:[{ effectId, min, max? }], setId? }`: solo modelos presentes en el `EHL` actual; reglas exactas del contexto; orden por nivel creciente y nombre. `min` vacío = 1.
  4. `validateCriteria(criteria)`: `min` y `max` enteros ≥ 0, `max ≥ min`, un efecto como mucho una vez, como mucho 12 efectos; si falla, `{ ok:false, field, reason }` en español.
- **Checks nombrados:** `filterModels: effects are AND`, `filterModels: max natural must reach min`, `filterModels: optional max caps natural max`, `filterModels: exotic offer does not qualify model`, `filterModels: name without accents`, `filterModels: level range inclusive`, `filterModels: set filter uses model set`, `filterModels: sorted by level then name`, `validateCriteria: rejects max below min`.
- **Test primero:** sí (interpreta la regla de filtrado y toca aritmética de rangos).

### T5: estado del HDV, correlación y límites de frecuencia (SONNET, reducer e intenciones con spec cerrada)

- **Lectura:** este sprint, tablas de paquetes; `packages/game-core/src/state/exchange.ts` (sprint 22); C4; parsers de T2.
- **Pasos:**
  1. `HdvState = { info: HdvInfo, type: number|null, templates: number[], selected: number|null, lines: Map<lineId, HdvLineView>, average: number|null, pendingBuy: { lineId, lot, price } | null, lastMessage: string|null, sell: { offers: … (formato de T1) } }`. `EHL` sustituye `templates`; `EHl` solo se aplica si su `templateId === selected` (las respuestas de otro modelo se ignoran, doc 1.8.55-h2); `EHM-` del seleccionado vacía `lines` y lo quita de `templates`; `EHm` actualiza.
  2. `demonis.hdv`: respuestas por `reqId` (contador por sesión desde 1); solo se acepta la respuesta del último `reqId` pedido de cada clase (historial, ventas, mercado, panoplia).
  3. Límites locales: `YHV` y `YHM` como mucho uno cada 400 ms por sesión, `YIS` uno cada 200 ms; si llega `busy`, se reintenta **una sola vez** pasado el plazo (es una lectura sin efectos); el resto, sin reintentos.
  4. Intenciones: `hdvOpenType{type}`, `hdvSelect{templateId}` (manda `EHl` y `EHP` y, si el modelo tiene panoplia, `YIS`), `hdvBuy{lineId, lot}` (precio tomado de la línea; rechaza local si kamas < precio o si ya hay `pendingBuy`), `hdvSearch{type, templateId}`, `hdvSell{guid, lot, price}` (lote permitido por la cantidad del objeto; precio 1 a 2 000 000 000), `hdvWithdraw{offerId}`, `hdvHistoryPage{page}`, `hdvSalesQuery{page, days, type, search}`, `hdvMarketQuery{templateId, days, source}`.
- **Checks nombrados:** `ignores EHl of another template`, `EHM minus removes selected template`, `buy refused locally without kamas`, `only latest reqId is applied`, `busy retries once after window`, `YIS sent only for models with set`.
- **Test primero:** no.

### T6: ventana del HDV, modo compra (OPUS, UI densa con muchos estados y referencia `hdv-moderne.png`)

- **Lectura:** `Demonis/docs/screenshots/hdv-moderne.png`; `docs/design-system.md`; este sprint, «Filtros» y tabla de grupos; selectores y estado de T3 a T5.
- **Pasos:**
  1. **Ventana** `<Window id="hdv" title="Hotel de venta (nivel máximo: N)">` de 1040×600 unidades, en dos columnas de 480 y 520 con 16 de separación, y una franja inferior de 48.
  2. **Columna izquierda**: cabecera «Objetos en venta» con «Niv.» y dos `NumberInput` de 56 (1 a 200 por defecto); `Select` «Categoría» (tipos del `ECK11` con nombre de `I.t`); lista virtualizada de modelos (filas de 32: icono 28, nombre en `--c-accent` y nivel a la derecha; la seleccionada con fondo `--c-accent`); debajo, búsqueda de 300 con botón «Restablecer» (borra filtros, conserva categoría) y botón «Plegar» (pliega las secciones para agrandar la lista; conserva criterios). Cinco secciones plegables («Características principales», «Características secundarias», «Daños», «Resistencias», «Panoplias»), cada una con el botón «Añadir un efecto» (abre un `Select` de los efectos del grupo) y, por criterio, una fila: nombre del efecto, `NumberInput` mínimo, `NumberInput` máximo opcional y botón quitar. Error de `validateCriteria` bajo la fila en `--c-danger`.
  3. **Columna derecha**: cabecera con nombre del modelo y «Niv. N»; icono de 96 y pods; `Tabs` «Efectos» (referencias del modelo con `formatEffect`), «Condiciones», «Panoplia» (respuesta `YIS`: bonus por número de piezas, piezas activas y la marca «mixta»; condicionales aparte con su nota). Tabla de ofertas con columnas x1, x10 y x100 (precio con separador de miles o «-») y botón «Comprar» por precio; clic en «Comprar» abre un `Dialog` de confirmación con lote, precio y kamas restantes. Debajo, «Precio medio: N».
  4. **Franja inferior**: «Monedero: N» con icono de kamas, barra de pods, y botones «Modo venta», «Estadísticas» (deshabilitado sin modelo seleccionado) y «Cerrar».
  5. **Estados**: cargando categoría (lista con 6 filas esqueleto), lista vacía por filtros («Ningún objeto cumple los filtros» con botón «Restablecer»), modelo sin ofertas («No hay ofertas para este objeto»; la ficha sigue visible), compra pendiente (botones bloqueados), compra hecha (aviso 2 s), error de compra (franja `--c-danger`), sin kamas (botón «Comprar» deshabilitado con tooltip), panoplia `none` (pestaña deshabilitada) y `busy` (indicador).
  6. Interacciones: la lista conserva selección y scroll al refiltrar; flechas arriba y abajo mueven la selección; `Enter` en la búsqueda selecciona el primero; no se manda ninguna petición al reordenar.
- **Checks nombrados:** `HdvWindow filters keep selection and scroll`, `HdvWindow reset keeps category`, `HdvWindow add effect validates min max`, `HdvWindow buy asks confirmation`, `HdvWindow no offers keeps sheet`, `HdvWindow ignores reorder requests`; capturas `sprint25-hdv-buy.png`, `sprint25-hdv-filters.png`, `sprint25-hdv-set.png` aprobadas (umbral 1 %), comparadas con `hdv-moderne.png` y con las diferencias aceptadas anotadas en el informe.
- **Test primero:** no.

### T7: modo venta, «Mis ventas» y «Estadísticas» (OPUS, paneles con gráficas y paginación)

- **Lectura:** `docs/design-system.md`; este sprint, «Mis ventas» y «Estadísticas»; tabla de T1 (modo venta); estado de T5.
- **Pasos:**
  1. **Modo venta** (misma ventana, columna izquierda sustituida): inventario vendible filtrado por los tipos del HDV (rejilla de `ItemSlot` de 48), y a la derecha formulario: lote (x1/x10/x100 según cantidad), precio con `NumberInput`, tasa calculada (`precio × tasa / 100`, redondeo hacia arriba, comprobar con el código de `Hdv` en T1), «Poner a la venta»; lista de ofertas propias (formato de T1) con «Retirar». Límite `máxObjetosCuenta` visible («N / M objetos en venta»).
  2. **«Mis ventas»** (pestaña en la franja inferior del modo venta): tabla paginada de 12 filas (objeto con icono, cantidad, kamas, fecha local `dd/mm/aaaa hh:mm`), botones «Anterior» y «Siguiente» (este según `more`), nota «Historial disponible desde <fecha>».
  3. **«Estadísticas»** (`Dialog` de 640×420 del modelo seleccionado): selector de periodo (24 h, 7 días, 30 días) y de origen (Jugadores, Automático, Ambos; por defecto Ambos = `2`); gráfica de barras de unidades por cubeta y línea del precio medio por unidad (`kamas / unidades`), con eje de tiempo (horas o días) y tooltip por cubeta; totales del periodo. Gráfica en SVG propio sin librería nueva; colores de tokens.
  4. **Estados**: sin ventas («Aún no has vendido nada»), `busy` (reintento automático visible «Actualizando…»), `unavailable` («El historial no está disponible ahora»), `invalid`, cargando, normal.
- **Checks nombrados:** `SellPanel computes tax`, `SalesHistory pages with more flag`, `MarketStats defaults to both sources`, `MarketStats hourly buckets for one day`, `MarketStats shows unavailable state`; capturas `sprint25-hdv-sell.png`, `sprint25-hdv-history.png`, `sprint25-hdv-stats.png` aprobadas.
- **Test primero:** no.

### T8: e2e del HDV con dos cuentas (SONNET, test contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot; informe de T1 (HDV elegido).
- **Pasos:** `tools/bot/e2e/sprint25-hdv.e2e.ts`: `dctest1` pone a la venta 1 objeto (x1) a un precio alto y único; `dctest2` abre el HDV, filtra con `filterModels` por el efecto principal del modelo (mínimo 1) y comprueba que el modelo aparece; selecciona, recibe la línea y compra; `dctest1` recibe la venta en `YHV` página 0 (fila con la plantilla y las kamas) y en `YHM … H` (totales ≥ 1); `YHM … M` del modelo con origen 0 tiene al menos una cubeta; `YIS` de un modelo con panoplia responde `ok`. Deja kamas e inventarios como estaban.
- **Checks nombrados:** `pnpm test:e2e -- sprint25` con `1 passed`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parses EHl *`, `parses YHV *`, `parses YHM *`, `parses YIS *` | `packages/protocol/test/packets/hdv.test.ts` | Formatos |
| Golden `hdv/*` | `packages/protocol/test/golden` | Ida y vuelta |
| `buildModelIndex: *` | `packages/game-core/test/hdv/models.test.ts` | Referencias naturales |
| `filterModels: *`, `validateCriteria: *` | `packages/game-core/test/hdv/filters.test.ts` | Regla de filtrado |
| `ignores EHl of another template`, `only latest reqId is applied`, `busy retries once after window` | `packages/game-core/test/state/hdv.test.ts` | Estado y límites |
| Componentes T6 y T7 y capturas `sprint25-*.png` | `packages/ui/test/hdv`, `apps/desktop/e2e/visual` | UI |
| `sprint25 hdv flow` | `tools/bot/e2e/sprint25-hdv.e2e.ts` | Venta y compra reales |

## Criterios de aceptación

```bash
pnpm check
pnpm test:ui -- sprint25       # 6 capturas aprobadas
pnpm test:e2e -- sprint25      # 1 passed
```

El informe incluye la salida de `check-itemstats`, la salida en rojo de T4 y la tabla de formatos de T1.

## Fuera de alcance

- HDV automático (bot del servidor) y su panel de ajustes de administrador: solo servidor y backlog.
- Tienda de Rachet & B(l)ank y vendedores de piedras (D §3.4): sprint 22 (tienda de PNJ) y backlog.
- Filtrar por las tiradas de las ofertas (exóticos): no existe en Demonis.
- Mercaderes y tienda de jugador (`ER4`, `ER6`): backlog.

## Trampas conocidas

- **`EHl` de otro modelo**: si el jugador cambia rápido de selección, llegan respuestas viejas; se ignoran por `templateId`.
- **`f186` en los efectos de `EHl`/`EHm`**: no es un efecto, es la rareza (sprint 21).
- **Origen de `YHM … M`**: `0` son jugadores, no «todos». Por defecto la UI pide `2`.
- **Cubetas**: 1 h con 1 día, 1 día con 7 o 30; el inicio va en ms desde 1970 (UTC).
- **`busy` es silencioso en coste pero no en datos**: no confundir `busy` con «sin datos».
- **Resistencias fijas 240 a 244**: el lang y el Java del servidor discrepan en el elemento de cada id (ver la tabla de grupos). El cliente muestra el texto del lang.
- **Nombres en `YHV`** van con `URLEncoder` y `+` sustituido por `%20`: decodificar con `decodeURIComponent`.
- **El modo venta y el de compra son dos intercambios distintos** (`ECK10`/`ECK11`): cambiar de modo cierra uno y abre otro en el servidor (`GameClient.java:5576, 5647`).

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Se acepta que el pipeline lea `00-kit/db-1.43.7/demonis_game.sql` para completar referencias que falten en `ISTA` (D §6.5)? | Bajo | Sí, solo la columna `statsTemplate`, generado offline y con hash en el manifest; solo si T3 encuentra huecos |
| 2 | Formato de la lista de ofertas propias en modo venta (el envío estaba vacío en `SocketManager.java:2470-2471`) | Resuelta (revisión final, 24-oct-2026) | El Java 1.8.102 sí manda `EL` (`SocketManager.java:2470-2486`); llegaba vacío por un fallo del servidor Kotlin, arreglado en `91cc0460`, y el formato está capturado tras el arreglo. La UI muestra lo que manda el servidor |
| 3 | Fórmula exacta de la tasa en la vista previa | Resuelta (revisión final, 24-oct-2026) | La tasa del `ECK10`/`ECK11` se aplica truncada, como el servidor (`GameClient.java:4774`); la vista previa calcula igual |
| 4 | Gráfica de estadísticas con librería (por ejemplo una de gráficas) o SVG propio | Bajo | SVG propio, para no añadir dependencias |
| 5 | El filtro del HDV usa las referencias `ISTA` del lang, no el `statsTemplate` del servidor, y difieren en 1680 modelos (19 %) | Medio | Mantener `ISTA`, como dice el sprint; no bloquea. Pendiente de firma del usuario |
| 6 | Etiqueta de las resistencias fijas 240 a 244: el lang (`es`/`fr`) dice tierra, agua, aire, fuego, neutra y el Java del servidor las trata como fuego, neutra, tierra, agua, aire | Medio | Usar el texto del lang, que es lo que ve el jugador; el posible fallo de upstream está en `docs/server-issues.md` (7) y no se toca el servidor |
