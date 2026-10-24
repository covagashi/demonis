# Sprint 28, T3: equipamientos rápidos en el núcleo

Fecha: 24-oct-2026. Ejecutor: `s28_t3` (Sonnet). Estado: HECHO.

## Qué se hizo

- Protocolo (`packages/protocol`):
  - Parsers `item.quickSet` (`xC<n>|<icono>|<nombre>`, `removed` si icono 0) e `item.quickSetsLegacy`
    (`Os<n>|<nombre>|<icono>|<guid>,<pos>;…*`, guid decimal). El parser de `Os` descarta toda entrada con
    guid 0 (la piedra de alma `0,17` que el servidor añade siempre) y el bloque vacío final. Ambos validan
    el hueco 0..9. No existía ningún `Os` ni `xC` en `PACKET_TABLE`; el `Os` del cliente (obvijevan) no
    es un paquete de servidor, así que no hay choque. `OS+`/`OS-` siguen intactos (test).
  - Emisores `out.item.quickSetEdit(n, icon, name)`, `quickSetSave(n)`, `quickSetLoad(n)`,
    `quickSetDelete(n)` (`xE`, `xS`, `xL`, `xD`).
  - Casos de reemisión en `test/golden/emit-cases.ts` y snapshot golden solo de `item/quickset-{cycle,login,errors}`.
- Núcleo (`packages/game-core`):
  - `rules/quickSets.ts`: `validateQuickSetName`, `validateIcon`, `validateQuickSetIndex`, `quickSetBlocked`,
    constantes (`GLADIATROOL_MAPS`, `QUICK_SET_BLOCKED_MAP`).
  - `state/quickSets.ts`: tipos, reducers y `selectQuickSets`.
  - `InventoryState` gana `quickSets`, `quickSetError` y `quickSetPending`.
  - `intents/quickSets.ts`: 6 intenciones nuevas.
  - El acceso rápido `{ kind: "quickSet", index }` de `selectQuickBar` ahora trae `set` (hueco `index - 1`)
    cuando el conjunto se conoce; si no, queda como antes.

## Test primero (rojo)

Antes de implementar `rules/quickSets.ts`:

```
$ pnpm exec vitest run test/rules/quickSets.test.ts   (en packages/game-core)
Caused by: Error: Failed to load url ../../src/rules/quickSets ... Does the file exist?
 Test Files  1 failed (1)
      Tests  no tests
```

Antes de los parsers (`item.test.ts`): `× quick sets (sprint 28 T3) > parses xC create with icon first and name second`,
`parses xC delete as removal`, `rejects malformed xC` y el resto de la sección en rojo. Después: 15 pasan en `item.test.ts`.

## Checks nombrados (todos en verde)

- `parses xC delete as removal`, `parses legacy Os blocks with decimal guids`: `protocol/test/packets/item.test.ts`.
- `validateQuickSetName rejects star and angle brackets`: `game-core/test/rules/quickSets.test.ts`.
- `quick set keeps items on rename`, `save fills items from equipped`: `game-core/test/state/quickSets.test.ts`.
- `quickSetEquip refused on map 12277`, `setQuickSetShortcut emits negative index plus one`: `game-core/test/intents/quickSets.test.ts`.
- Goldens `item/quickset-{cycle,login,errors}`: sin `malformed`, sin `unknown` en prefijos registrados, reemisión byte a byte de `xE/xS/xL/xD/OrA/OrM`, snapshot.

## Decisiones

- `QuickSet.items`: `null` si solo hubo `xC`; `Os` los rellena. Un `xC` tras `quickSetCreate` o `quickSetSave`
  pendientes fija `items` con lo equipado (inventario local, posiciones 0..16); tras `quickSetRename` o sin pendiente
  conserva los que había. Borrar (`xC<n>|0|`, también de uno inexistente) quita la entrada y su pendiente.
- Textos `cs` (reales de T1 y sus originales franceses): un rechazo («Nombra primero este conjunto.», «Conjunto inválido …»,
  «Este conjunto está vacío.», «Equipamiento rápido : …») va a `quickSetError` y cancela todo lo pendiente; «Tu equipo rápido
  '…' ha sido equipado» cierra el `equip` pendiente. El texto sigue yendo al chat. Un `xC` o una acción nueva limpian el error.
- «Muerto» en `quickSetBlocked` se aproxima con energía 0 (con `max > 0`); el cliente no guarda otro indicador de fantasma.
- Las intenciones de crear, guardar, renombrar y borrar no comprueban combate (la spec solo lo pide en `xL`); el servidor las
  rechaza con `cs` y llegará a `quickSetError`.
- `QuickSet` choca de nombre con el de Héroes en `index.ts`: el del inventario se exporta como `InventoryQuickSet`.
- `QuickSetItem` se define en game-core en vez de reutilizar el tipo del protocolo.

## Comandos

```
cd client && pnpm install
pnpm check      # biome, check-tokens, tsc, depcruise, knip, vitest: 354 ficheros, 2984 tests, todo verde
```

Notas de entorno:
- `pnpm check` ejecuta `protocol-golden/golden.test.ts`, que escribe snapshots de los goldens nuevos de T1 (incluidos
  `demonis/dualclass-*` y `prestige-*` como `unknown`, de T2) y reescribe el resto. No se commitea esa reescritura: se
  regeneró el snapshot solo para `quickset` con `-t quickset -u`. Quien integre con T2 debe fusionar ambos bloques del `.snap`.
- `bot-enter.test.ts.snap` gana los tres campos nuevos del inventario. `bot-enter.golden.test.ts.snap` ya estaba desfasado
  antes de esta tarea (chat y canales) y no se toca; se excluye de `pnpm check`.
- `coverage.golden.test.ts` falla por `AlE` (anterior a T3, fuera de `pnpm check`).

## Pendiente para T8 (UI)

Nada bloqueante. El texto de «bloqueado» en la UI puede pedir el motivo exacto con `quickSetBlocked(state)`
(`"fight" | "exchange" | "dead" | "gladiatrool" | "map12277"`), porque la intención solo devuelve `fight`, `busy`, `dead`
o `unavailable`.
