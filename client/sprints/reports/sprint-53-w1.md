# Sprint 53, w1: H81, H83, H85, E6, E7, E10, E11 y E14 (`s53_w1`)

Fecha: 11-nov-2026. Ejecutor: `s53_w1` (Sonnet, high). Rama `worktree-agent-a24bc098c3695d8bf`. Sin Docker ni Flash;
capturas de `test:ui` en modo réplica con puerto propio (5188) y `dist-test-w1`, para no pisar el 5176 de otros agentes.

## Qué se hizo

| Id | Cambio | Ficheros |
|---|---|---|
| E10 | `describeItemEffects` salta los efectos cuya plantilla es `"null"` (971 a 975 y otros 29 del lang). | `packages/game-core/src/items/effectText.ts` |
| H81 | Selector puro `livingItemInfo` (estado 971, apariencia 972, XP 974, número de apariencias 975, nivel con `LEVEL_STEP`) y bloque «Estado / Nivel / Experiencia» con `Gauge` en la ficha del inventario (`data-testid="living-info"`). | `packages/game-core/src/items/living.ts` (nuevo, exportado en `index.ts`), `packages/ui/src/panels/inventory/InventoryPanel.tsx` y `.module.css`, claves `inventory.living.*` |
| E11 | `feedCandidates`: alimentar ofrece solo objetos del mismo tipo (efecto 973 si existe), sueltos, no vivos (sin 972) e intercambiables (sin 983). Apariencia: máximo = nivel del objeto vivo. | `living.ts`, `InventoryPanel.tsx` |
| H83 | Botón «Recetas» en el taller con cliente; abre una ventana con el libro de la habilidad del `ECK13`. El panel se extrajo de `CraftWindow` a `panels/craft/RecipesPane.tsx` (genérico, el recuento «×N posibles» es opcional). | `RecipesPane.tsx`, `CraftWindow.tsx`, `SecureCraftWindow.tsx`, clave `secureCraft.recipes` |
| H85 | Cada artículo de la tienda de mercante (propia y ajena) lleva su icono (`ItemSlot`) y abre la ficha con los efectos del ejemplar (`parseItemEffects(entry.effects)`); en la propia, también los de la bolsa. `MerchantHost` pasa `iconFor`. | `MerchantWindow.tsx`, `apps/web/src/renderer/panels/MerchantHost.tsx`, `main.tsx` |
| E14 | `merchant.stock` pasa a `merchant.stock_one` / `merchant.stock_other` con `count`. | `es.json`, `fr.json`, `MerchantWindow.tsx` |
| E6 | Claves `panels.storage.kamasCollector` y `kamasMount`; la nota del coste solo con `kind === "bank"`; «Transferir todo →» deshabilitado en el recaudador (el Java no deja meter objetos en él, igual que ya hacía `move`). | `StorageWindow.tsx`, `es.json`, `fr.json` |
| E7 | `selectBankCraftView` solo lista recetas con `cases <= slots` (`DoAction_63.as:305-316`). | `packages/game-core/src/selectors/bankCraft.ts` |

## Test primero (salida en rojo)

```
E10  FAIL test/items/effectText.test.ts > efectos null (E10)
     AssertionError: expected [ '+1 PA', 'null', 'null' ] to deeply equal [ '+1 PA' ]
H81  FAIL test/items/living.test.ts  (no existía src/items/living)
E11  TypeError: (0 , feedCandidates) is not a function
E7   FAIL sprint48.test.ts > E7: solo lista las recetas que caben en las casillas del taller
     AssertionError: expected 24 to be 3 // Object.is equality
H81/E11 (UI)  × la ficha enseña estado, nivel y XP -> Unable to find an element by: [data-testid="living-info"]
              × la apariencia llega como mucho al nivel del objeto -> expected "spy" to be called with arguments [... skin: 2]
H85/E14 (UI)  × «1 disponible» -> Unable to find an element with the text: /\b1 disponible\b(?!s)/
              × cada artículo lleva su icono -> Unable to find an accessible element with the role "button" and name "Pan de Amakna"
E6   × el recaudador usa sus textos -> Unable to find an element with the text: Kamas del recaudador
H83  × el botón abre el libro ... -> Unable to find an accessible element with the role "button" and name "Recetas"
```

Después de implementar: `pnpm exec vitest run packages/game-core/test/items packages/game-core/test/state/sprint48.test.ts
packages/ui/test/panels` en verde (245 tests de paneles); pruebas nuevas en `packages/game-core/test/items/living.test.ts`,
`effectText.test.ts`, `test/state/sprint48.test.ts` y `packages/ui/test/panels/Sprint53W1.test.tsx`.

## Comandos y salida

- `pnpm check`: ver la última sección («Resultado de `pnpm check`»).
- `DC_UI_ORIGIN=http://127.0.0.1:5188 pnpm exec playwright test -c <config con puerto 5188> e2e/visual/sprint53-w1.spec.ts
  --update-snapshots` desde `apps/web`: 3 passed (config temporal, borrada; el spec es `apps/web/e2e/visual/sprint53-w1.spec.ts`).
- No cambia el estado de la sesión, así que no se regeneran instantáneas de `game-core/test/scenarios`.

## Capturas (`apps/web/e2e/visual/sprint53-w1.spec.ts-snapshots/`, sufijo `-ui-linux`, revisadas leyendo cada png)

- `sprint53-w1-merchant`: tienda de un mercante con icono por artículo, «3 disponibles» y «1 disponible».
- `sprint53-w1-merchant-sheet`: ficha del anillo con «+20 a la fuerza» y «+1 PA» (los del `EL`, no los de la plantilla).
- `sprint53-w1-collector`: botín del recaudador con «Kamas del recaudador», sin la nota del banco y «Transferir todo →» apagado.
- `sprint53-w1-living`: ficha del amuleto vivo con Estado «Colmado», Nivel «2 / 20» y barra «15 / 21», sin líneas «null».

## Desviaciones

- H83: el libro del taller con cliente es de solo lectura también para el artesano (un clic abre la ficha del objeto, que
  trae «Recetas asociadas»). No coloca ingredientes: en este taller la mesa es del cliente y cada colocación manda `EMO`
  con guids concretos de la bolsa del otro, lo que no se sabe desde el libro. Se anota como mejora opcional.
- H85: el clic abre la ficha de un objeto suelto (cantidad 1); la cantidad a comprar sigue en el selector de la fila.
- E11: el texto de la lista de alimentar sigue siendo de botones de texto (el cambio a cuadrícula con iconos es el punto 7 de
  «`diseño` que conviene enseñar al usuario» y no se hizo).
- E6: se deja «← Transferir todo» (sacar del recaudador) activo; solo se apaga el sentido bolsa a recaudador, que el Java no admite.
- `ECK4` del spec usa un id de mercante cualquiera (38, el propio personaje) porque en réplica solo importa el título.

## Pendiente

Nada propio. Las capturas son solo `-linux`; Windows y macOS las generarán sus máquinas.

## Líneas para el backlog

- RESUELTO (11-nov-2026, sprint 53; `game-core/test/items/living.test.ts`, `ui/test/panels/Sprint53W1.test.tsx`, captura `sprint53-w1-living`) H81 (P2)
- RESUELTO (11-nov-2026, sprint 53; `ui/test/panels/Sprint53W1.test.tsx` «taller con cliente: Recetas») H83 (P2)
- RESUELTO (11-nov-2026, sprint 53; `ui/test/panels/Sprint53W1.test.tsx`, capturas `sprint53-w1-merchant` y `-merchant-sheet`) H85 (P1)
- RESUELTO (11-nov-2026, sprint 53; `ui/test/panels/Sprint53W1.test.tsx`, captura `sprint53-w1-collector`) E6 (P2)
- RESUELTO (11-nov-2026, sprint 53; `game-core/test/state/sprint48.test.ts` «E7») E7 (P2)
- RESUELTO (11-nov-2026, sprint 53; `game-core/test/items/effectText.test.ts` «efectos null») E10 (P2)
- RESUELTO (11-nov-2026, sprint 53; `game-core/test/items/living.test.ts` feedCandidates, `ui/test/panels/Sprint53W1.test.tsx`) E11 (P2)
- RESUELTO (11-nov-2026, sprint 53; `ui/test/panels/Sprint53W1.test.tsx` «E14») E14 (P2)

## Resultado de `pnpm check`

`pnpm check` (biome, check-tokens, check-i18n, tsc, dependency-cruiser, knip, vitest): salida 0, 493 ficheros y 4144 tests en verde.
