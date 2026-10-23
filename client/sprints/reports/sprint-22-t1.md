# Sprint 22, T1: capturas de diálogo, tienda, intercambio y banco

Estado: HECHO. Ejecutor: Sonnet 5.5.

## Cómo se grabó

- Script versionado: `tools/bot/scripts/record-sprint22.ts` (pasos `dialog`, `shop`, `bank`, `trade`), con las
  utilidades de `sprint20-lib.ts`. Se lanza desde `client/` con `pnpm exec tsx tools/bot/scripts/record-sprint22.ts [paso ...]`
  (sin argumentos, todos). `dctest1`/Dcuno (la única cuenta GM) hace de administrador y de jugador del banco y la tienda;
  `dctest2`/Dcdos y `dctest3`/Dctres (sin rango) hacen el intercambio. Sin `YHQE1` (no hay Héroes en estas capturas).
- Preparación por consola admin (sintaxis en `server/game/src/command/CommandAdmin.kt`): `ITEM <plantilla> <cantidad> [nombre]`
  (:2123), `KAMAS <n> [nombre]` (:2051), `TP <mapa> <celda> [nombre]`. Las líneas del Java de referencia son de la 1.8.102
  (`Demonis/02-game`): `GameClient.request` :5448, rama `ER19` :5674-5684, `ER0` :5745, comprobación de «ya en intercambio»
  :5740-5743; `Player.openBank` :4478-4515 (`Im020` solo si el coste es > 0), `Player.getBankCost` :4469; `Action.java` :303
  (acción -1 = abrir banco; exige que el PNJ sea de gfx 9048).
- Restauración: foto de los tres personajes con `snapshotWorld` al empezar y `restoreWorld` al terminar (para el game, aplica el
  SQL y lo arranca). **`worldSnapshot.ts` ampliado** para guardar y comparar también el banco de la cuenta
  (`demonis_game.banks`, id = cuenta): antes un depósito en el banco no se deshacía. Comprobado después: Dcuno nivel 9, XP
  16116, kamas 2254, mapa 10298 celda 314, hechizos iguales; Dcdos y Dctres nivel 1, 0 kamas; `banks` de las cuentas 16, 17 y
  18 vacío y con 0 kamas; el mayor id de `world.entity.objects` vuelve a la foto.
- Los guid van en decimal en los envíos (`EMO`, `ES`) y en hex en `OAKO`. Las pilas dadas por `ITEM` son de plantillas que el
  personaje no tiene (si no, se funden con una pila existente y la restauración no las deshace).

## PNJ elegidos (paso 1)

| Uso | Mapa | Celda | Plantilla | Id de actor | Pregunta | Notas |
|---|---|---|---|---|---|---|
| Diálogo con argumentos | 10298 (Incarnam, [-1,2]) | 364 | 875 | -1 | 3766 `[name]` | `DQ3766;<nombre>\|3397`; la 3397 es acción `DV` |
| Diálogo simple | 10302 (Incarnam, [3,3]) | 220 | 848 | -1 | 3588 | sin respuestas ni argumentos |
| Banquero | 1674 (Amakna, [2,-2]) | 166, 226 y 286 | 100 (gfx 9048) | -3 en la captura | 318 `[bankCost]` | respuestas 259 (abrir banco, acción -1) y 329 (enlaza la pregunta 410) |
| Tendero | 464 (Amakna, [2,-1]) | 116 | 464 (gfx 1207) | -1 | 1930 | `ventes` = 6857, 311, 6765, 17122, 17121 |
| Rachet & B(l)ank | 7411 (Astrub, [4,-19]) | 192 | 3001 | -2 | 19999 | ver «Rachet» |

No hay ningún mapa con banquero y tendero a la vez; el banco y el tendero están en mapas contiguos ([2,-2] y [2,-1]). Las
bocas de entrada reales de la BD: la plantilla 3001 solo está en el mapa 7411; **no está en [2,-2]** como dice D §3.4 (en
[2,-2] el mapa 40 tiene al pintor Ali Akelle y el 1674 los banqueros).

## Ficheros grabados

Todos con líneas `in` (> 0). `oracle-proxy lint fixtures`: `OK 77 ficheros, 3926 registros`.

| Fichero | Líneas | `in` | Contenido |
|---|---|---|---|
| `fixtures/golden/dialog/simple.jsonl` | 5 | 3 | `DC-1`, `DCK-1`, `DQ3588` (sin `\|` ni argumentos), `DV` de ida y `DV` de vuelta |
| `fixtures/golden/dialog/args.jsonl` | 5 | 3 | `DQ3766;Dcuno\|3397`, `DR3766\|3397`, el servidor cierra con `DV` |
| `fixtures/golden/dialog/chain.jsonl` | 7 | 4 | banquero: `DCK-3`, `DQ318;0\|259;329`, `DR318\|329`, `DQ410` (pregunta sin respuestas), `DV` |
| `fixtures/golden/exchange/npc-shop-buy-sell.jsonl` | 33 | 27 | `ER0\|-1`, `ECK0\|-1`, `EL...`, `EB311\|5`, `EB6857\|2`, `ES<guid>\|3` (parcial), `ES<guid>\|2` (total), `EV` |
| `fixtures/golden/exchange/npc-shop-errors.jsonl` | 10 | 5 | `EBE` (plantilla no vendida), `ESE` (guid inexistente), `EB6857\|999999` sin respuesta |
| `fixtures/golden/exchange/npc-shop-rachet.jsonl` | 5 | 3 | `ER0\|-2`, `ECK0\|-2`, `EL` vacío, `EV` |
| `fixtures/golden/exchange/npc-shop-rachet-sell.jsonl` | 22 | 18 | extra: `ER19\|-2` -> `ECK2\|-2` y `EREO` espurio; `EMO+`, `EmKG1080`, `EK`, `OR`, `cs` «Has vendido por 1080 kamas», `EVa` |
| `fixtures/golden/exchange/bank-open.jsonl` | 11 | 9 | segunda apertura (banco con una pila y 3000 kamas): `DCK`, `DQ318;1\|259;329`, `DR`, `DV`, `Ow`, `As`, `Im020;1`, `ECK5`, `ELO855e0~173~7~~~100;;G3000` |
| `fixtures/golden/exchange/bank-move.jsonl` | 39 | 29 | primera apertura (banco vacío: `ECK5`, `EL` sin nada) y `EMO+` parcial, `EMO+` del resto, `EMO+` total de otra pila, `EMO-` parcial y total, `EMG5000`, `EMG-2000`, `EV` |
| `fixtures/golden/exchange/bank-burst.jsonl` | 80 | 60 | 20 `EMO+<guid>\|1` seguidos sin esperar (paso 4) |
| `fixtures/golden/exchange/bank-burst-out.jsonl` | 80 | 60 | extra: los 20 `EMO-` seguidos de vuelta (para el ejecutor inverso) |
| `fixtures/golden/exchange/trade-full.jsonl` | 64 | 54 | dos cuentas: `ER1`, `ERK39\|40\|1`, `EA`, `ECK1`, `EMO+` y `EMG` de cada lado, `EK`, cambio de oferta con uno ya listo, `EK` de los dos, `EVa` y los `OAKO`/`OR`/`Ow`/`As` posteriores |
| `fixtures/golden/exchange/trade-cancel.jsonl` | 19 | 14 | `EMO+`, `EK` del otro y `EV` (cancelado, sin `EVa`) |
| `fixtures/golden/exchange/request-error.jsonl` | 9 | 5 | `EREE` (jugador inexistente) y `EREO` (el otro está en un diálogo) |

`fixtures/golden/INDEX.md` lleva las 14 filas nuevas añadidas a mano (regenerarlo entero reescribe filas ajenas).
`pnpm check`: biome, `tsc`, `dependency-cruiser` y `knip` en verde. Los tests de Vitest dieron entre 1 y 41 fallos distintos por
ejecución, todos por «Test timed out» (la máquina tenía la carga en 27 a 34 por otros agentes). Con
`--testTimeout=60000 --maxWorkers=6`: 273 ficheros pasan y queda 1 test (`HeroesPanel: add account disabled at 8 sessions`)
que también agotó 20 s por la carga y pasa suelto (5 de 5). `pnpm check` reescribe el snapshot
`golden.test.ts.snap` (14 snapshots nuevos): se descartó con `git checkout`; lo regenera quien tenga los parsers.
`coverage.golden.test.ts` (excluido de `pnpm check`) sigue fallando con `AlE`, como antes de este sprint.

## Formatos observados (cambian o precisan la spec)

1. **`EL` de tienda de PNJ** (tipo 0): `EL<idPlantilla>;<efectos>|<idPlantilla>;|...` sin `|` final **ni precio**:
   `EL6857;6e#1#0#0#0d0+2|311;|6765;|`. Ni `17122` ni `17121` aparecen (no existen en la tabla `item_template` local, la
   lista de `ventes` los pierde). La plantilla va en decimal y la lista termina sin `|` (la spec dice «termina en `|`»: no es
   cierto con 1.8.102). El precio lo pone el cliente desde la plantilla (`prix`); sin moneda especial no hay tercer campo.
   Comprobado: `EB311|5` cuesta 5 (prix 1); `EB6857|2` cuesta 8 (prix 4); `ES` paga `prix / 10` por unidad (4 de 420 con
   prix 10: 3 vendidos, +3; 2 de 641 con prix 500: +100).
2. **Compra**: `EB<plantilla>|<cantidad>` -> `OAKO<guid>~<plantilla hex>~<cantidad>~~...`, `EBK`, `Ow`, `As`, `ZPR`, `Ow`. Si la
   plantilla ya está en la bolsa llegaría `OQ`. Orden exacto en `npc-shop-buy-sell.jsonl`. `EBE` si la plantilla no se vende;
   una cantidad que no se puede pagar (999999) **no responde nada**.
3. **Venta**: `ES<guid>|<cantidad>` parcial -> `OQ<guid>|<restante>`, `Ow`, `As`, `ZPR`, `Ow`, `ESK`; total -> `OR<guid>` y
   `ESK`. `ESE` si el guid no existe.
4. **`ECK0|<idActor>`**: el dato es el id del actor PNJ del mapa (negativo), no la plantilla.
5. **Banco** (`DR318|259`): el orden en la apertura es `DV` (el servidor cierra el diálogo antes), `Ow` y `As` (con el cobro),
   `Im020;<coste>`, `ECK5`, `EL`. Con el banco vacío no hay cobro ni `Im020` (coste 0). `DQ318;<coste>` lleva el coste actual
   (`DQ318;0` con el banco vacío, `DQ318;1` con una pila).
6. **`EL` de banco**: `EL` + `O<objeto>;` por pila (el objeto ya acaba en `;`, así que cada entrada termina en `;;`) + `G<kamas>`
   al final si hay kamas: `ELO855e0~173~7~~~100;;G3000`. Banco vacío: `EL` a secas.
7. **`EsK`** (banco): `EsKO+<guid>|<cantidad>|<plantilla>|<efectos>` (efectos vacíos aquí), `EsKO-<guid>`, `EsKG<kamas>`. Detalles:
   - un depósito parcial **crea un guid nuevo en el banco** (546172, la bolsa tiene 546170): `EsKO+546172|4|371|` y la bolsa
     recibe `OQ546170|6`; para retirar hay que usar **el guid del banco**, no el de la bolsa;
   - depositar el resto de la pila funde: `EsKO+546172|10|371|` y la bolsa recibe `OR546170`;
   - una pila entera conserva su guid (`EsKO+546171|5|372|`, `OR546171`; al retirarla, `OAKO` con el mismo guid y `EsKO-546171`);
   - retirada parcial: `OAKO<guid nuevo>~...~3` y `EsKO+<guid banco>|<restante>|<plantilla>|`;
   - cada movimiento trae `Ow` (pods) detrás; `EMG` (y `EMG-`) trae `Ow`, `As`, `ZPR` y al final `EsKG<total>`.
8. **Intercambio entre jugadores**: `ERK39|40|1` a los dos, `ECK1` a los dos, cada movimiento manda `EK0<id>` para cada lado
   y después `EMKO+<guid>|<cantidad>|<rareza>` (propio) o `EmKO+<guid>|<cantidad>|<plantilla>|<efectos>|<rareza>` (ajeno),
   `EMKG<kamas>`/`EmKG<kamas>`. El `EK` de uno da `EK1<id>` a los dos; un cambio de oferta con uno ya listo
   (`EMG250`) pone otra vez `EK0<id>` para los dos. Con los dos listos: `OR`/`OAKO` (los guid se conservan), `Ow`, `As`, `ZPR`,
   `EVa`. Las kamas pasan en la misma operación (`As` de ambos). Cancelar: `EV` a los dos, sin `EVa`.
9. **`ERE`**: `EREE` (jugador inexistente o en otro mapa), `EREO` (el otro está en un diálogo o intercambio; también si lo
   está quien pide).
10. **`ER19`/`ER17`/`ER20`** (venta a PNJ, resurrección de mascotas, rotura) mandan `ECK2|<actor>` **y a continuación un `EREO`**
    espurio, con el intercambio ya abierto y funcionando. Es el mismo comportamiento del Java (la rama no hace `return` y cae
    en la comprobación de «ya en intercambio»); anotado en `docs/server-issues.md`. El cliente de T3 debe ignorar un `ERE`
    si ya hay `ECK` abierto.

## Rachet & B(l)ank (paso 3)

- `ER0|-2` -> `ECK0|-2` y **`EL` vacío** (sin campos extra, sin moneda especial ni reventa). Motivo: la plantilla 3001 tiene
  `ventes` vacío en la BD; el Java no añade artículos por código, así que la «tienda de tres columnas» del D §3.4 no existe
  en el servidor local con estos datos. El EL con catálogo, si lo hay en producción, no se pudo grabar. La recompra existe y
  funciona por `ER19` (`ECK2`): `EMO+<guid>|3` -> `EmKG1080` (360 por unidad; el Coton Ancestral tiene prix 500 y avgPrice 1800,
  tarifa de `quoteRachet1843`), `EK` -> `EMKO+...`, `EK1`, `OR`, `cs` con el
  texto «Has vendido por 1080 kamas en objetos !», `EVa`. Con objetos de captura de almas el servidor contesta un mensaje
  (`GameClient.java:4490`).
- Pregunta abierta para el usuario: ¿el catálogo de Rachet debe cargarse por SQL (`npc_template.ventes`) en el servidor de pruebas
  para poder grabar el `EL` real? Sin él, T7 pintará la tienda de Rachet vacía.

## Ráfaga de 20 `EMO+` (paso 4) y consecuencias para el ejecutor de T4

- Se enviaron 20 `EMO+<guid>|1` seguidos sin esperar (20 pilas distintas, plantillas de recurso) con el banco abierto.
  Resultado: **los 20 se procesaron y confirmaron**: 20 `EsKO+` con su `OR` y `Ow`, sin pérdidas, sin `M10`, sin mensaje de
  antiflood ni ningún otro paquete extra. La ráfaga inversa (20 `EMO-`) también: 20 `EsKO-`. Las confirmaciones llegan en el mismo
  orden en que se enviaron, cada una con su guid.
- Consecuencia: el servidor no limita la ráfaga hasta 20; el ejecutor en serie con espera por confirmación de la spec
  (3000 ms por objeto) es seguro y no hace falta ritmo mínimo entre envíos. La confirmación sigue siendo el `EsKO+<guid>|` del
  mismo guid enviado (o `EsKO-` al retirar).
- No se probó más de 20 ni con el banco lleno de pilas distintas (el coste de apertura crece 1 kama por pila).

## Dudas

- Catálogo de Rachet (ver arriba).
- Un `EMO+` en el banco con una cantidad mayor que la de la pila, un guid inexistente y un objeto equipado no se grabaron.
- No se capturó el `EBE` por falta de kamas con una cantidad pagable en parte, ni `ESE` por objeto ligado.
