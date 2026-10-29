# Sprint 33, T4a: errores E1 y E4 (interfaz)

Fecha: 29-oct-2026. Ejecutor: `s33_t4a` (Sonnet). Estado: HECHO.

## Qué se hizo

- E1: la pestaña de objetos de misión (supertipo 14) del inventario y la categoría del banco se llaman «Misión» en vez de «Búsqueda»
  (`packages/ui/src/i18n/es.json`, claves `inventory.tab.quest` y `panels.storage.category.quest`; comentarios de `slots.ts` y
  `StorageWindow.tsx`). Se eligió «Misión» y no «Objetos de misión» porque cabe en la pestaña.
- E4: en `ParkWindow.tsx`, las insignias «equipada» y «fecundable» van ahora en un contenedor `.badges` apilado en vertical, con lo
  que el nombre conserva ancho; la segunda línea («♀ · nivel N») no se parte (`nowrap` y elipsis) en `ParkWindow.module.css`.
- `client/docs/parity/review.md`: filas E1 y E4 de «Errores (T4)» en «Arreglado (test ...)».

## Test primero (salida en rojo)

```
 FAIL  |ui| test/panels/InventoryPanel.test.tsx > quest tab is labelled as quest items, not search
AssertionError: expected <button type="button" …(3)></button> to be null
 FAIL  |ui| test/panels/StorageWindow.test.tsx > quest category is labelled as quest items, not search
AssertionError: expected <option value="quest"></option> to be null
 Tests  2 failed | 12 passed (14)

[ui] ParkWindow shows the mount name with equipped and fecund badges (sprint24-mount.spec.ts)
Expected: > 40
Received:   0        (ancho del nombre de la montura)
```

Tras el arreglo: los tres en verde.

## Comandos ejecutados

- `pnpm exec vitest run` de los dos ficheros: 14 de 14.
- `pnpm build` (apps/desktop) y `xvfb-run -a pnpm exec playwright test --project=ui e2e/visual/sprint24-mount.spec.ts -g badges`: verde. Captura nueva
  `sprint33-park-row-badges-ui-linux.png` revisada con Read: nombre «Trotapavo» visible, «♀ · nivel 34» en una línea, insignias apiladas.
- Proyecto `ui` completo: 129 pasan, 1 saltado y 13 fallos. Ninguna captura aprobada cambió. Los fallos son de lanzamiento de la
  aplicación (la primera pasada pasó por un `out/main` no disponible un momento); repetidos sueltos, 8 de ellos pasan y quedan 5
  (`sprint15`, `sprint18-fight`, `sprint19`, `sprint20`, `sprint30`) que necesitan el Docker de `server/` (login real, «Conectar»
  no llega a `serverPick`) y que no estaba en marcha. No tocan nada de lo mío.
- `pnpm check`: verde (460 ficheros, 3720 tests).
- `git merge main`: ya al día.

## Desviaciones y decisiones

- El test de E1 del banco usa `option` (es un `select`), no `tab`.
- El test de E4 es de Playwright (en `sprint24-mount.spec.ts`), no de vitest: jsdom no calcula el diseño.

## Dudas

- Los 5 e2e con servidor real quedan sin ejecutar en esta tarea por no haber Docker.

## Para las tareas siguientes

Sin interfaces nuevas. Claves de i18n sin cambio de nombre; solo el texto en español.
