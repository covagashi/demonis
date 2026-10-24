# Sprint 25, T1: capturas del HDV nativo y de los paquetes `YHV`, `YHM` e `YIS`

Estado: **HECHO**. La primera pasada no pudo capturar la compra correcta ni el retiro porque el servidor Kotlin tenía los fallos 1 a 4;
se arreglaron en `91cc0460` y las capturas se regrabaron (anexo «Tras el arreglo del servidor (91cc0460)» al final). Ejecutor: Sonnet 5.5. Fecha: 24-oct-2026.

Las líneas del Java son las de `Demonis/02-game/src` actual (1.8.102), no las de la 1.8.60 que cita el texto del sprint.

## Cómo se grabó

- Script: `tools/bot/scripts/record-sprint25.ts` (pasos `sell`, `buy-browse`, `buy`, `buy-error`, `search`, `souls`, `history`, `market`,
  `itemset`, y `probe` que no graba). Se lanza desde `client/` con
  `pnpm exec tsx tools/bot/scripts/record-sprint25.ts [paso ...] [--no-restore] [--snap-file=<ruta>] [--restore-only]`.
  Sin pasos corre todos en este orden: `sell`, `buy-error`, `search`, `souls`, `buy-browse`, `itemset`, `buy`, `history`, `market`. El orden
  importa: `sell` va primero para que el `EL` de la apertura salga sin ofertas (los `seedWheat` de los demás pasos dejan ofertas de Dcuno a 5 kamas, que
  `restoreWorld` borra) y `history` y `market` leen el recibo que deja `buy`.
- `tools/bot/src/flows/worldSnapshot.ts` ampliado (parte `hdv` de la huella): ofertas de las cuentas de la foto
  (`demonis_game.hdvs_items` por `ownerGuid`), recibos de venta (`demonis_hdv_sales` por vendedor o comprador) y `sold` y `avgPrice` de las
  plantillas que se venden (`snapshotWorld(names, hdvTemplates)`, aquí 289 y 2475; el HDV automático reescribe `item_template` de las demás, por
  eso no se guardan todas). Las kamas de banco (`demonis_game.banks`) ya estaban. Las filas de oferta se borran antes que los objetos nuevos, para que éstos dejen de estar referenciados. Comprobado tras la corrida completa: Dcuno 2992 kamas, Dcdos 0, 0 ofertas de las cuentas, 21 recibos (como antes),
  banco 0 y 0, `item_template` 289 y 2475 con sus `sold`/`avgPrice` de antes; `restoreWorld` no encontró diferencias.
- Cuentas: `dctest1`/Dcuno (GM, vendedor y consola admin `BA<cmd>`) y `dctest2`/Dcdos (comprador). Admin usada: `ITEM`, `KAMAS`.
- Salida del lint: `pnpm --filter @dc/oracle-proxy start lint fixtures` da `OK 117 ficheros, 4899 registros`. `pnpm check` en verde
  (317 ficheros de test, 2470 tests). En un worktree hace falta enlazar `assets-out` del checkout principal (el test `worldMap` lee
  `assets-out/lang/es/maps.json`).
- `packages/protocol/test/golden/harness.ts`: `KNOWN_MALFORMED` con `hdv/sell.jsonl` para el `EmK+` (el parser actual de `EmK` solo conoce los
  signos del intercambio entre jugadores); T2 lo implementa y quita la excepción. El snapshot de goldens del protocolo recoge los nuevos ficheros.

## HDV elegidos

El servidor de pruebas corre con `mode.hdvGlobal = true` (`server/docker/game.config.properties:63`), así que `ER10`/`ER11` abren el **HDV global**
desde cualquier mapa y no hay mapa ni celda que elegir (el Java usa `World.getHdv(-1)`, `GameClient.java:5636-5641` y `:5707-5712`).

| HDV | Fila de `hdvs` | Mapa | Tasa | Nivel máx. | Máx. objetos por cuenta | Horas | Tipos |
|---|---|---|---|---|---|---|---|
| Global (el de las capturas) | `id 58` | `-1` (alcanzable desde cualquier mapa) | `1.0` | 2000 | 400 | 1500 | `1,2,3,4,9,5,6,7,8,10,11,19,20,21,22,23,13,25,73,75,76,15,35,36,46,47,48,53,54,55,56,57,58,59,65,68,103,104,105,106,107,109,110,111,84,93,112,114,38,95,96,98,108,87,41,49,62,78,16,17,81,83,85,63,64,69,33,42,34,52,60,39,40,50,51,88,12,14,26,43,44,45,66,70,71,86,18,72,77,90,97,113,116,82,124,125` (el Java quita los repetidos, `Hdv.java:70-74`) |
| Por mapa, resto de la tabla `hdvs` (no se usan con `hdvGlobal`) | `1` a `57` | por ejemplo 4262 (recursos, id 16), 4216 (bisutería, id 1), 4287 (carnicería, id 5), 10129 (almas, id 20) | 1 (ids 1 a 39) o 5 (40 a 57) | 2000 o 35 | 200 | 1500 o 720 | cada uno sus categorías |

Cómo se abre: `ER10` (venta) y `ER11` (compra), argumentos ignorados (`GameClient.java:5694` y `:5627`), que son las acciones 5 y 6 del menú de PNJ (sprint 22,
`sprints/reports/sprint-22.md:90`); además el comando de chat `.hdv` manda `ECK11` directamente (`command/CommandPlayer.java:739-759`).

Modelos usados: Blé (289, tipo 34, sin efectos), Anillo de la Aventurera (2475, tipo 9, panoplia 5, con efectos y rareza), Dofus Pourpre (694, panoplia 166,
solo para `YIS`), una captura de jefe (monstruo 289 en el tipo 124, solo para almas).

## Goldens (`fixtures/golden/hdv/`)

| Fichero | Líneas | `in` | Contenido |
|---|---|---|---|
| `buy-browse.jsonl` | 24 | 12 | `ER11`, `EHT34`, `EHl289`, `EHP289`, `EHT9`, `EHl2475`, `EHP2475`, `EHT999` (tipo que el HDV no tiene), `EHl999999` (`EHM-`), `EHP999999`, `EHl1000`, `EV` |
| `buy.jsonl` | 21 | 15 | Dcdos compra el lote x1 de Dcuno: `ER11`, `EHT34`, `EHl289`, `EHB38209\|1\|5`, `Ow`, `As`, `ZPR`, `OAKO`, `EHm-`, `EHm+`, `Im068`, `EHl289`, `EV`; la sesión `h1` (Dcuno, vendedor) recibe `Im065` |
| `buy-error.jsonl` | 25 | 12 | `Im172` (sin kamas), `cs` de precio que no existe, `cs` de línea inexistente, `EHB` con lote 4 (sin respuesta), `cs` al comprar la propia oferta |
| `search.jsonl` | 20 | 13 | `EHS34\|289` (`EHSK`, `EHL`, `EHP`, `EHl`), `EHS` no encontrado (3 casos), `EHS9\|2475` encontrado |
| `sell.jsonl` | 74 | 56 | `ECK10`, `EL` vacío, cuatro `EMO+` (x1, x10, x100, anillo) con su `EmK+` y `EL`, `EMO-` correcto del anillo, errores de `EMO+`, `Im176`, reapertura con `EL` de ofertas, `EMO-` del lote x1, x10 y x100 y `EMO-` de id desconocido (`cs`) |
| `souls.jsonl` | 18 | 10 | `EHT85` (vacío), `EHT124`, `EHl`, `EHP`, `EHS124`, `EHT125` (vacío) |
| `history.jsonl` | 10 | 4 | `YHV` páginas 0 y 1, `busy`, y dos peticiones mal formadas sin respuesta |
| `market.jsonl` | 48 | 23 | `YHM … H` (varios filtros), `YHM … M` con origen 0, 1 y 2 y días 1, 7 y 30, `invalid`, `busy`, silencios |
| `itemset.jsonl` | 21 | 13 | `YIS` ok (anillo con 1 pieza activa), `none`, panoplia 166 con condicionales, `busy`, mal formado, `OM` de equipar y quitar el anillo |

Todos con líneas `in` y anonimizados (`anonymizeRecord`). Las 9 filas están en `fixtures/golden/INDEX.md`.

## Tabla de formatos

### Apertura del modo venta (`ER10`)

| # | Dir | Paquete | Formato exacto | Observado | Método Java |
|---|---|---|---|---|---|
| 1 | C→S | `ER10` | `ER10` (cualquier cosa detrás se ignora) | `ER10` | `GameClient.java:5694-5738` (`request`, rama `"10"`; la rama de `ER11` abre el modo compra y viceversa, cerrando el otro con `leaveExchange`, `:5628` y `:5695`) |
| 2 | S→C | `ECK10` | `ECK10\|1,10,100;<tipos separados por coma>;<tasa con punto, un decimal>;<nivelMax>;<máxObjetosCuenta>;-1;<horasDeVenta>` | `ECK10\|1,10,100;1,2,3,4,9,…,124,125;1.0;2000;400;-1;1500` | `GameClient.java:5716-5717`; `SocketManager.java:1426-1432`; tasa `Hdv.java:262-264` (`DecimalFormat("0.0")`); tipos `Hdv.java:70-74` |
| 3 | S→C | `EL` | `EL` + ofertas propias en este HDV separadas por `\|`; cada una `<idLínea>;<cantidad 1\|10\|100>;<idModelo>;<efectos>;<precio del lote>;350` (350 fijo, «horas restantes») | **`EL` a secas** aunque haya ofertas en la BD (fallo 3). Con el Java correcto sería p. ej. `EL0;1;289;;1000;350` | `GameClient.java:5727`; `SocketManager.java:2470-2486`; `HdvEntry.java:74-80`. Se saltan las ya compradas (`curEntry.buy`) |

Nada más llega al abrir. El texto del sprint decía que `GAME_SEND_HDVITEM_SELLING` estaba vacío (`SocketManager.java:2470-2471` de la 1.8.60): en la 1.8.102 **está
implementado** (`:2470-2486`); el problema es del Kotlin, que lo manda vacío siempre.

### Respuesta a `EMO+` (poner a la venta)

C→S `EMO+<guid decimal>|<lote 1\|2\|3>|<precio del lote>` (`GameClient.java:4740-4763`). El precio es **del lote** (no por unidad). Respuestas, en el orden observado:

| # | Paquete | Formato | Observado | Método Java |
|---|---|---|---|---|
| 1 | `Ow` | pods | `Ow522\|10099` | tras `addKamas(-tasa)` y `refreshStats` |
| 2 | `As` | stats con las kamas ya sin la tasa | `As19709,…\|4990\|…` | `GameClient.java:4793-4794` |
| 3 | `ZPR` | (aviso de Demonis) | `ZPR\|S\|38\|Dcuno\|…` | no es del HDV |
| 4 | `OQ<guid>\|<cantidad restante>` si queda pila, o `OR<guid>` si se vendió entera | `OQ563729\|116`, `OR563837` | `GameClient.java:4805-4809` |
| 5 | `EmK+<idLínea>\|<cantidad 1\|10\|100>\|<idModelo>\|<efectos>\|<precio>\|350` | `EmK+0\|1\|289\|\|1000\|350`; anillo: `EmK+0\|1\|2475\|76#1#0#0#0d0+1,…,f186#64#0#0#0d0+0\|50000\|350` | `GameClient.java:4817`; `SocketManager.java:1633-1640`; `HdvEntry.java:82-89`. El `<idLínea>` es siempre `0` (fallo 2) |
| 6 | `EL…` | ver tabla anterior | `EL` a secas | `GameClient.java:4820` |

Errores de `EMO+`:

| Caso | Respuesta | Línea Java |
|---|---|---|
| Precio ≤ 0 o lote ≤ 0 | silencio | `:4765` |
| Lote (campo 2) mayor que 127 | `cs` «Vous avez atteins la limite maximum…» | `:4741-4744` |
| Campo ausente o no numérico | `cs` «Une erreur s'est produite…» | `:4759-4763` |
| Guid que el jugador no tiene | silencio | `:4788` |
| Cuenta con `máxObjetosCuenta` ofertas en este HDV | `Im058` | `:4781-4784` |
| Kamas menores que la tasa | `Im176` (observado) | `:4785-4788` |
| Objeto ligado (`isAttach`) | silencio | `:4791` |
| Lote mayor que la cantidad de la pila | **silencio y la tasa ya se ha cobrado** (observado 3390 a 3380 con precio 1000) | tasa `:4793`, comprobación `:4798` |

### Respuesta a `EMO-` (retirar)

C→S `EMO-<idOferta>|<cantidad>` (`GameClient.java:4709-4739`; `cantidad` ≤ 0 se ignora sin respuesta, `:4720`). Formato del Java correcto:
`EmK-<idOferta>` (`:4724`, `SocketManager.java:1633-1640`) seguido de `EL…` con la lista nueva (`:4732`); el objeto vuelve al inventario con el `OAKO`/`OQ` habitual
(`Account.java:547-598`, `recoverItem`). **Observado**: la oferta no se encuentra (fallo 3) y llega `cs` «Se ha detectado un error durante el proceso, informa
del problema en la sección 'Soporte'|'Bug' de Discord» (`GameClient.java:4737`), tanto con `EMO-0\|1` (el id que dio `EmK+`) como con un id inexistente. No hay
captura de un retiro correcto.

### `EHl` de almas (tipos 85, 124 y 125)

Los tres tipos son «almas llenas» (`AutoHdvRules.fullSoul`, `AutoHdvRules.java:88`). `EHT` devuelve **ids de monstruo**, no de objeto
(`Hdv.java:200-210`, `soulListingMonsters` `:225-234`), y `EHl` va por `parseSouls` (`GameClient.java:3622-3628`):

| Dir | Formato | Observado | Java |
|---|---|---|---|
| C→S | `EHT<tipo>` | `EHT124` | `GameClient.java:3658-3695` |
| S→C | `EHL<tipo>\|<idMonstruo>;<idMonstruo>;…` (vacío si no hay) | `EHL124\|289`, `EHL85\|`, `EHL125\|` | `SocketManager.java:2451-2460` |
| C→S | `EHl<idMonstruo>` | `EHl289` | |
| S→C | `EHl<idMonstruo>\|<línea>\|<línea>…`, `<línea> = <idLínea>;<efectos de la piedra>;<p1>;<p10>;<p100>;<idModelo de la piedra>` | `EHl289\|0;274#5#0#121,274#5#0#337,274#5#0#338,274#5#0#339;4380744;;;10417` | `Hdv.java:236-246`; `HdvLine.java:134-141` |
| C→S | `EHP<idMonstruo>` | | |
| S→C | `EHP<idMonstruo>\|0` (siempre 0 en almas) | `EHP289\|0` | `GameClient.java:3651-3657` |
| C→S | `EHS<tipo>\|<idMonstruo>` | `EHS124\|289` | |
| S→C | `EHSK`, `EHL<tipo>\|<idMonstruo>`, `EHl…` (sin `EHP`) | ver `souls.jsonl` | `GameClient.java:3725-3731` |

El `<idModelo>` del final es la piedra de captura (10417), no el monstruo. Los efectos son `274#<grado hex>#0#<monstruo decimal>` repetidos, uno por criatura capturada
(en el ejemplo, los cuatro guardianes con grado 5). El id de modelo de `EHl` de almas es el del **monstruo**, así que la clave de `EHl` en el estado de T5 no es siempre una plantilla
de objeto.

### Resto de paquetes nativos (comprobados contra el sprint)

| Paquete | Formato observado | Java | Diferencia con el sprint |
|---|---|---|---|
| `ECK11` | igual que `ECK10` | `GameClient.java:5644-5645` | ninguna |
| `EHT<tipo>` → `EHL<tipo>\|<ids>` | `EHL34\|289;2018;2021;…`; tipo sin categoría: `EHL999\|` | `:3658-3695`; `SocketManager.java:2451-2460` | ninguna |
| `EHl<id>` → `EHl<id>\|<línea>` | `EHl289\|0;;5;10000;3902;289`, `EHl2475\|0;<efectos con f186>;50000;;;2475` | `Hdv.java:185-198`; `HdvLine.java:134-141` | ninguna. Con varias ofertas de un mismo modelo y efectos distintos habría una línea por conjunto de efectos |
| `EHl` de un modelo inexistente | `EHM-<id>` | `:3641-3650` | el modelo existente sin ofertas nunca salió: el HDV automático tiene ofertas de casi todo |
| `EHP<id>` → `EHP<id>\|<precioMedio>` | `EHP289\|42`, `EHP2475\|4860`, inexistente `EHP999999\|0` | `:3651-3657`; `SocketManager.java:2433-2440` | ninguna |
| `EHS<tipo>\|<id>` | encontrado: `EHSK`, `EHL<tipo>\|<id>`, `EHP<id>\|<media>`, `EHl<id>\|…`; no encontrado, tipo sin categoría o id de otro tipo: `EHS` a secas | `:3696-3740` | ninguna |
| `EHB<idLínea>\|<lote>\|<precio>` sin kamas | `Im172` | `:3572-3620`, `Hdv.java` `buyItem` | el sprint decía «`Im172` o `cs`»: `Im172` solo es el caso sin kamas |
| `EHB` con precio que no existe en la línea | `cs` «[2 - Template '289'] … error al confirmar la compra …» (texto traducido por el Kotlin) | `:3589-3598` (`[2 - Template]` en `:3594`) | no es `Im172` |
| `EHB` con línea inexistente | `cs` «[1] Se ha producido un error al confirmar la compra …» | `:3586` | idem |
| `EHB` con lote 4 | silencio (el Java daría el `cs` `[2 - Template]` porque `doYouHave` no encuentra oferta; el Kotlin no contesta) | `:3583`, `:3589` | |
| `EHB` sobre la propia oferta | `cs` «No puedes comprar tu propio objeto.» | `:3607` | |
| `EHB` correcto | **no capturado** (fallo 1). Java: `EHm-<idLínea>`, si la línea sigue con ofertas `EHm+<idLínea>\|<idModelo>\|<efectos>\|<p1>\|<p10>\|<p100>\|<idModelo>`, `As`, `Ow`, `Im068` | `:3610-3619`; `HdvLine.java:155-161` | al vendedor, si está conectado, le llega `Im065;<precio>~<plantilla>~<plantilla>~1` (`HdvSaleRuntime.java`, `notifySale`) |

### Paquetes de Demonis

| Paquete | Formato observado | Java | Diferencia con el sprint |
|---|---|---|---|
| `YHV\|<req>\|<pág>` → `YHV\|<req>\|<idPersonaje>\|<pág>\|ok\|<desdeMs>\|<más>\|<fila>!<fila>…` | `YHV\|1\|38\|0\|ok\|1790495794103\|0\|289~Bl%C3%A9%20~1~5~1792819456798`; sin filas: `YHV\|2\|38\|1\|ok\|1790495794103\|0\|`; `YHV\|4\|38\|0\|busy` | `HdvHistoryProtocol.java:15-33`; `HdvSaleStore.java:124-135` | ninguna. Filas por fecha descendente. `unavailable` no se provocó. Con página > 10000 o `reqId` no numérico: silencio |
| `YHM\|<req>\|H\|<pág>\|<días>\|<tipo>\|<búsqueda>` → `YHM\|<req>\|<id>\|H\|ok\|<desde>\|<más>\|<filas>\|<ventas>\|<unidades>\|<kamas>` | `…\|H\|ok\|1790495794103\|0\|289~Bl%C3%A9%20~1~5~1792819456798\|1\|1\|5`; sin filas: `…\|ok\|1790495794103\|0\|\|0\|0\|0` | `HdvMarketProtocol.java:13-30`; `HdvSaleStore.java:142-171` | **con la búsqueda vacía el servidor Kotlin no contesta** (fallo 4). El tipo 34 casó, el 9 no |
| `YHM\|<req>\|M\|<modelo>\|<días>\|<origen>` → `YHM\|<req>\|<id>\|M\|ok\|<desde>\|<hasta>\|<inicio>~<unidades>~<kamas>~<últimaMs>!…` | 1 día: `…\|1792818000000~1~5~1792819456798` (cubeta de 1 h); 7 y 30 días: inicio `1792800000000` (cubeta de 1 día); origen 1 y modelo sin ventas: `…\|<hasta>\|` (lista vacía) | `HdvMarketProtocol.java:31-34`; `HdvSaleStore.java:177-196` | origen 0 = jugadores, 1 = automático, 2 = ambos, como dice el sprint |
| `YHM` errores | `…\|M\|invalid` (días 5, origen 3, modelo 999999) y `…\|H\|invalid` (días 5, página 84, tipo 1001); `…\|M\|busy`. `YHM\|22\|X\|…` y `H` con 5 campos: silencio | `HdvMarketProtocol.java:35-36` | ninguna |
| `YIS\|<req>\|<modelo>` → `YIS\|<req>\|<id>\|<modelo>\|ok\|<pedida>\|<efectiva>\|<activas>\|<mixta>\|<n>~<efectos>!…\|<condicionales>` | anillo 2475 equipado (1 pieza): `…\|ok\|5\|5\|1\|0\|2~76#a#0#0,77#a#0#0,7b#a#0#0,7c#a#0#0,7d#a#0#0,7e#a#0#0!3~…!6~…\|` ; 694: `…\|ok\|166\|166\|0\|0\|2~…!6~70#a#0#0,…!7~!8~!9~!10~!11~!12~\|3~80#1#0#0!6~6f#1#0#0` | `ItemSetPreview.java:15-58` | los escalones sin bono salen **vacíos** (`7~!8~…`), no se omiten. `none` (Blé y modelo inexistente), `busy` (segunda en < 200 ms). Mal formado: silencio. `missing` no se provocó |

## Fórmula de la tasa

`tasa = (int)(precioDelLote * (tasaDelHdv / 100))`, con `tasaDelHdv` un `float` (`Hdv.java:29`; el mismo número que llega en el campo 3 de `ECK10` como `"%.1f"`),
y **truncada** hacia cero: `GameClient.java:4774`. No se redondea hacia arriba, al contrario de lo que decía el sprint. Se cobra con `addKamas(-tasa)` antes de comprobar
la cantidad (`:4793`, `:4798`), y se comprueba con `Im176` si las kamas son menores (`:4785-4788`). Con tasa 1,0 % y precio 1000 se descuentan 10 kamas (observado);
con precio 5 la tasa es 0.

Comprobado con `Math.fround` (float de 32 bits) para precios de 1 a 2 000 000 y tasas 1,0 y 5,0: `floor(precio * tasa / 100)` da exactamente lo mismo. Para precios mayores
de unos 16 millones el producto en `float` pierde precisión y puede diferir en 1 de la división exacta: T7 debe usar `Math.floor(Math.fround(precio * Math.fround(tasa / 100)))`.

## Hallazgos que contradicen el texto del sprint

1. **Lista de ofertas propias**: el Java 1.8.102 sí la manda (`EL…`, `SocketManager.java:2470-2486`); el Kotlin la manda siempre vacía (fallo 3). T5 no puede basarse en `EL` hoy.
2. **`EMO+` responde `EmK+`** (`EmK` con signo `+`, no `EmKO+`) y el `<idLínea>` es 0 en Kotlin.
3. **Redondeo de la tasa**: truncamiento, no «hacia arriba».
4. **`Im172`** solo para kamas insuficientes; precio o línea erróneos dan un `cs` traducido. El sprint dejaba `Im172` o `cs`.
5. **Horas de venta** (último campo de `ECK1x`): el Java nunca asigna `sellTime` (valdría 0, `Hdv.java:40-47`); el Kotlin manda 1500. Hay que usar lo que llegue.
6. **HDV global**: con `hdvGlobal` no hay HDV por mapa; el modo compra y el venta son el mismo HDV (`id 58`, `-1`), con 400 objetos por cuenta.
7. **`EHl` de almas** usa el id de **monstruo** como clave, y el `<idModelo>` del final es la piedra.
8. **Origen de `YHM … M`** y cubetas coinciden con el sprint; la búsqueda vacía de `H` no funciona (fallo 4).
9. **`EHM-`** solo se vio para un modelo inexistente; un modelo sin ofertas propias casi siempre tiene las del HDV automático.

## Fallos del servidor que bloqueaban (arreglados en `91cc0460`, ver el anexo del final; también en `docs/server-issues.md`)

1. **`EHB` correcto expulsa al comprador** (`GameObject.kt:701-705` frente a `GameObject.java:756-760`). No hay captura de `EHm-`/`EHm+`/`Im068`, el e2e de T8 y la compra de T6 no
   pueden pasar contra este servidor, y el comprador no puede volver a entrar hasta reiniciar el game. **Sin arreglo en `server/` no se puede cerrar la compra real.**
2. **`lineId` siempre 0** (`HdvTemplate.kt:25`).
3. **`EL` vacío y `EMO-` imposible** (`Account.kt:70`).
4. **`YHM … H` con búsqueda vacía sin respuesta** (`HdvMarketProtocol.kt:15`).

Los cuatro son conversiones mecánicas mal hechas; los arreglos son de una línea cada uno. Con el servidor arreglado, `record-sprint25.ts` ya graba el resto (`buy` pasa
a llamarse `buy.jsonl` y el paso `sell` incluirá el `EL` con ofertas y el `EmK-`).

## No capturado (primera pasada; la compra y el retiro correctos ya se grabaron, ver el anexo)

- Compra correcta (`EHm-`, `EHm+`, `As`, `Ow`, `Im068`) y `Im065` al vendedor: fallo 1.
- Retiro correcto con `EMO-` y `EmK-`: fallo 3.
- `Im058` (400 ofertas por cuenta) y `YHV … unavailable`, `YIS … missing`, `YIS` con panoplia de clase (`mixta = 1`): no se provocaron.
- Tipos 85 y 125 sin ofertas (solo `EHL85|` y `EHL125|` vacíos); el único dato de almas es la captura de jefe del 124.

## Tras el arreglo del servidor (91cc0460)

El orquestador arregló en `server/` (con permiso del usuario) los fallos 1 a 4: la compra ya no expulsa, `lineId` incrementa, `EL` comparte el mapa de la cuenta
y `YHV`/`YHM` conservan los campos vacíos. Se regrabaron todos los goldens con `record-sprint25.ts`; `buy-kick.jsonl` se borró y nace `buy.jsonl`. Lo observado:

| Paquete | Formato real | Notas |
|---|---|---|
| `EHB<idLínea>\|<lote>\|<precio>` correcto | en este orden: `Ow<usados>\|<máx>`, `As…`, `ZPR…`, `OAKO<guid>~<plantilla>~<cantidad>~~~<posición>;` (el objeto comprado), `Ow`, `EHm-<idLínea>`, `EHm+<idLínea>\|<idModelo>\|<efectos>\|<p1>\|<p10>\|<p100>\|<idModelo>` (solo si la línea conserva ofertas), `Ow`, `Im068` | Capturado: `EHB38209\|1\|5` → `EHm-38209`, `EHm+38209\|289\|\|5\|10000\|3902\|289`, `Im068`. `EHm-` llega **antes** que `Im068`, así que `pendingBuy` se cierra con `EHm-` de su línea y `Im068` es redundante. Los precios que faltan en `EHm+` son campos vacíos |
| `Im065;<precio>~<plantilla>~<plantilla>~<cantidad>` al vendedor | `Im065;5~289~289~1` | solo llega al vendedor conectado (sesión `h1` de `buy.jsonl`), justo antes del `Ow` del comprador. El reductor lo marca `sold` |
| `EL` | `EL` a secas sin ofertas; con ofertas `EL<idLínea>;<lote>;<idModelo>;<efectos>;<precio>;350|…` en orden de alta | `EL38209;1;289;;1000;350\|38209;10;289;;10000;350\|38209;100;289;;100000;350\|54209;1;2475;76#1#0#0#0d0+1,…;50000;350`. Llega al abrir `ER10` y tras cada `EMO+`/`EMO-`. Los lotes de un mismo modelo y efectos **comparten `idLínea`** (la línea del HDV agrupa precios x1, x10 y x100) |
| `EmK+<idLínea>\|…` | el `idLínea` ya no es 0 | tras `EmK+` siempre llega un `EL` con la lista completa |
| `EMO-<idLínea>\|<cantidad>` | `EmK-<idLínea>` precedido de `OQ<guid>\|<cantidad nueva>` (o `OAKO` si la pila ya no existía) y seguido de `EL` con la lista nueva | el servidor retira **la primera oferta con ese `idLínea`**, sea cual sea la cantidad (`EMO-38209\|1` quitó el lote x1, luego `EMO-38209\|10` el x10 y `EMO-38209\|100` el x100, y el objeto vuelve en el tamaño del lote: `OQ…\|6`, `\|16`). `cantidad` ≤ 0: silencio. Id desconocido: el mismo `cs` de error de antes. Por eso el cliente puede mandar siempre `EMO-<id>\|1` |
| `YHM\|<req>\|H\|0\|30\|0\|` (búsqueda vacía) | `YHM\|1\|38\|H\|ok\|1790495794103\|0\|289~Bl%C3%A9%20~1~5~1792822077564\|1\|1\|5` | responde con todas las ventas propias (antes, silencio). Ya está como primera petición de `market.jsonl` |
| `EHl` tras comprar | `EHl289\|38209;;5;10000;3902;289` | la línea se conserva con los precios de las ofertas que quedan |

Las ofertas viejas que aparecían en el `EL` de la primera captura (tres de Blé a 5 kamas) **no venían de la foto**: eran las `seedWheat` de `buy-error`, `search` y `buy-browse`, que
corrían antes de `sell`. Ahora `sell` va primero y su `EL` inicial está vacío. Comprobado tras la corrida completa: `restoreWorld` deja a Dcuno y Dcdos con 0 ofertas en `hdvs_items`, 0 recibos en
`demonis_hdv_sales`, sin objetos nuevos y con las mismas pilas y kamas de antes.

Siguen sin provocarse: `Im058` (400 ofertas), `YHV … unavailable`, `YIS … missing`, `YIS` con panoplia de clase, y la compra de un lote x10 o x100.
