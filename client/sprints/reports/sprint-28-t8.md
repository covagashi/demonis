# Sprint 28, T8: tira de conjuntos en el inventario

Fecha: 24-oct-2026. Ejecutor: `s28_t8` (Sonnet). Estado: HECHO.

## Qué se hizo

- `packages/ui/src/panels/quick-sets/`:
  - `QuickSetStrip`: 10 botones de 36 (separación 4) con el icono del conjunto y su índice en la esquina; hueco libre con borde punteado y `+`; conjunto en uso con borde `--c-accent`. Clic equipa, clic en hueco libre o clic derecho abre el diálogo, arrastrar pone el dato `application/x-dc-quickset` (hueco 0..9).
  - `QuickSetDialog`: `Dialog` de 420 con campo «Nombre» (3 a 20, contador), rejilla 6×5 de iconos de 40 (`radiogroup`), «Guardar equipo actual», «Equipar», «Borrar» (confirmación en línea) y «Aceptar» (`quickSetCreate` o `quickSetRename`). Si la intención se rechaza en local, el motivo sale dentro del diálogo y no se cierra.
  - `QuickSetIcon` / `quickSetIconUrl`: usa `icons/emblems/customset/<n>.svg` (pregunta abierta 1 resuelta por T4); si falta el fichero, el número sobre `--c-parch-300`.
  - `useQuickSetSlots`: `selectQuickSets(state, now)` con un temporizador que reevalúa al caducar el pendiente (3 s).
- `InventoryPanel`: la tira va en una segunda fila de la rejilla bajo muñeco y mochila (ver desviaciones). Nuevas props opcionales `quickSetIconFor` y `now`. El `quickSetError` se muestra en la franja de error del Inventario; un rechazo local de equipar muestra el motivo de `quickSetBlocked`.
- `QuickBar`: acepta soltar `application/x-dc-quickset` en la pestaña «Objetos» (emite `setQuickSetShortcut { position, index }`); el hueco de conjunto muestra su icono con «QS», su nombre en el `aria-label` y el tooltip, y el clic emite `quickSetEquip { index: index - 1 }`. Props nuevas `quickSetIcon` y `quickSetBlock`; con bloqueo: opacidad 0,6, `aria-disabled` y tooltip con el motivo.
- Hosts del escritorio: `InventoryPanels` (icono y reloj de sesión), `ActiveHud` (icono y `quickSetBlocked`), y un atributo `now` en `main.tsx`.
- Textos en `es.json`: `inventory.quickSets.*`, `inventory.error.{occupied,busy,dead,unavailable}`, `hud.quickBar.quickSetNamed`.

## Estados

- Vacío: 10 huecos con `+`. Normal: icono e índice. En uso: borde naranja. Deshabilitado: opacidad 0,6, `aria-disabled` y tooltip con el motivo en español, sin llamar a la intención. Pendiente: opacidad 0,5 y sin clics durante 3 s o hasta el `xC`. Error: franja roja del Inventario con el `cs` de rechazo.

## Checks nombrados (todos en verde)

- `QuickSetStrip equips on click`, `QuickSetDialog validates name length`, `QuickSetStrip drag to quick bar calls setQuickSetShortcut` (tira y barra montadas juntas, dragstart, dragover y drop): `packages/ui/test/panels/QuickSets.test.tsx`.
- `QuickBar quick set slot equips` (y `... is disabled while blocked`): `packages/ui/test/hud/QuickBar.test.tsx`.
- Además: huecos libres y clic derecho, deshabilitado y pendiente, edición completa del diálogo con borrado confirmado, rechazo local, y `quickSetError` en la franja (`InventoryPanel.test.tsx`).

## Capturas

`apps/desktop/e2e/visual/sprint28-quicksets.spec.ts` (réplica de `sprint28-classes.jsonl`; la primera copia del escenario añade `OrA1;-2;QS` para ver el acceso en la barra):

- `sprint28-quicksets-ui-linux.png`: Inventario con la tira (conjunto 2 «Otro» en uso, 9 huecos libres, el anillo equipado) y el acceso con icono y «QS» en la pestaña «Objetos».
- `sprint28-quickset-dialog-ui-linux.png`: diálogo «Conjunto 2» con nombre «Otro», icono 3 resaltado y los cuatro botones.

Generadas con `electron-vite build` y `playwright test --project=ui sprint28-quicksets --update-snapshots` (PNG borradas antes), y vueltas a pasar sin `--update-snapshots`. Las dos se han mirado. Los iconos reales de `emblems/customset` se ven.

`sprint21-inventory` sigue pasando sin cambios en su captura (la fila nueva cabe en el hueco de la silueta y la mochila solo pierde un poco de alto, con scroll). `hud.spec` y `fightHud.spec` fallan en local; el diff solo señala el chat y los botones del menú (zonas que esta tarea no toca), pero no se ha contrastado con `main`.

## Comandos

```
cd client && pnpm check     # 355 ficheros, 2994 tests, verde
```

El snapshot `golden.test.ts.snap` se reescribió por los goldens `unknown` de T2 y se descartó.

## Desviaciones

- La spec dice «fila de 10 botones bajo la silueta», pero la silueta mide 270 y 10 botones de 36 con 4 de separación suman 396. La tira ocupa una segunda fila de la rejilla del Inventario bajo silueta y mochila (columnas 1 y 2), con la columna de detalle ocupando las dos filas.
- `selectQuickBar` entrega el índice 1..10 del acceso; la intención `quickSetEquip` usa el hueco 0..9 (`index - 1`).
- Los pendientes de la barra reutilizan el mecanismo de 3 s de la barra de accesos; el `quickSetPending` del núcleo solo se usa en la tira y el diálogo.
- Un `quickSetError` se queda en la franja hasta que llegue un `xC` o una acción nueva (el reducer lo limpia); no caduca por tiempo.

## Dudas abiertas

Ninguna.
