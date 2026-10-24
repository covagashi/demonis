# Sprint 25, T8: e2e del HDV con dos cuentas

Estado: HECHO. Ejecutor: Sonnet 5.5. Fecha: 24-oct-2026.

## Qué se hizo

- `tools/bot/e2e/sprint25-hdv.e2e.ts`, test `sprint25 hdv flow`, contra el Docker con el servidor arreglado (`91cc0460`). `dctest1`/Dcuno (MJ) prepara y vende; `dctest2`/Dcdos filtra y compra. Todo va por las intenciones y el estado de `@dc/game-core`; solo se mandan a mano `ER10` y `ER11` (ninguna intención abre el HDV; el servidor corre con `hdvGlobal=true`, así que se abre desde cualquier mapa) y los comandos admin `ITEM` y `KAMAS`.
- Flujo:
  1. Dcuno recibe un Anillo del Aventurero (modelo 2475, tipo 9, panoplia 5) y lo pone con `hdvSell` x1 a 7 777 777 kamas (precio único); espera la oferta en `sell.offers` y que la pila salga del inventario.
  2. Dcdos abre el HDV, `hdvOpenType` 9, construye `buildModelIndex` con el lang `es` de `assets-out`, filtra con `filterModels` por el primer efecto principal del modelo (124, Sabiduría, mínimo 1 por defecto) y por texto sin tildes, y comprueba que el modelo aparece. `hdvSelect` trae la línea con el precio, `EHP` y `YIS` (`itemSet.status` = `ok`).
  3. `hdvBuy` de esa línea: `pendingBuy` se cierra, las kamas bajan exactamente el precio, el anillo llega al inventario y `lastMessage` = `bought`.
  4. Dcuno: `hdvHistoryPage(0)` con la fila de la plantilla 2475, cantidad 1 y kamas = precio; `hdvSalesQuery` (H, 30 días) con ventas, unidades y kamas >= precio; `hdvMarketQuery` (M, origen 0) con al menos una cubeta. Entre lecturas `YHV`/`YHM` espera 450 ms por la ventana del servidor.
  5. `restoreWorld` (foto de Dcuno y Dcdos, con el precio medio de la plantilla 2475) y `worldChanged` = false: kamas, inventarios, ofertas y recibos como estaban.
- `tools/bot/scripts/sprint20-lib.ts`: `openTeam` acepta `lang` opcional y lo pasa a `createBotSession`, necesario para que `hdvSelect` sepa que el modelo tiene panoplia y pida `YIS`.

## Salida

Primera ejecución (`pnpm test:e2e sprint25`):

```
 ✓ |e2e| tools/bot/e2e/sprint25-hdv.e2e.ts (1 test) 45216ms
   ✓ sprint25 > sprint25 hdv flow  45215ms
 Test Files  1 passed (1)
      Tests  1 passed (1)
```

Segunda ejecución seguida (tras esperar al puerto 15555, porque `restoreWorld` reinicia `demonis-game`):

```
 ✓ |e2e| tools/bot/e2e/sprint25-hdv.e2e.ts (1 test) 60069ms
   ✓ sprint25 > sprint25 hdv flow  60068ms
 Test Files  1 passed (1)
      Tests  1 passed (1)
```

`pnpm check` en verde (326 ficheros, 2603 tests). Sin fallos del servidor nuevos: `docs/server-issues.md` no se toca.

## Notas

- Dcuno necesita kamas para la tasa (1 %): el test le deja 200 000 y a Dcdos precio + 1000; `restoreWorld` lo devuelve todo.
- Tras `leaveExchange` el estado queda en `phase: "closing"` (no `null`), igual que en el e2e del sprint 24.
