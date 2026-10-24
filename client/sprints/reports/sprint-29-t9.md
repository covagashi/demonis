# Sprint 29, T9: rareza en todas las superficies

Estado: HECHO (a falta de que el usuario apruebe `sprint29-rarity-slots`).

## Qué se hizo

- `packages/game-core/src/items/rarity.ts` (nuevo, exportado desde el índice): `rarityName(tier)`,
  `rarityStyle(tier)` (devuelve `--c-rarity-common|rare|epic|legendary`, ya definidos en
  `tokens.css` por el sprint 21) y `compareByRarity(a, b)` (descendente; acepta un tier, un
  `{ tier }` o un objeto con `rarity`).
- Unificación: se eliminaron cinco copias de la tabla tier a nombre (`InventoryPanel`,
  `StorageWindow`, `TradeWindow`, `InventoriesTab`, `FmWindow`), que ahora usan `rarityName`. Los
  órdenes «por rareza» (`selectBag`, `sortView` del intercambio y el panel Héroes) usan
  `compareByRarity`, invertido para el sentido ascendente.
- `ItemSlot`: marco de 2 unidades (antes 3) y Común sin marco (antes pintaba el blanco). El nombre
  del tooltip y el enlace de chat (`f186`) ya usaban los tokens.
- Comprobación: ningún componente de `packages/ui` usa los cuatro colores literales fuera de
  `tokens.css` (grep vacío; `check-tokens` en verde).
- Tienda de PNJ (`NpcShop`): sus filas son plantillas sin instancia, no traen rareza; no se pasa.

## Checks nombrados

- `ItemSlot rarity frame per tier` (`packages/ui/test/ItemSlot.test.tsx`)
- `ItemLink colored by f186 tier` (`packages/ui/test/hud/ItemLink.test.tsx`)
- `compareByRarity orders legendary first` (`packages/game-core/test/items/rarity.test.ts`)
- `pnpm check` en verde: 362 ficheros, 3040 tests.

## Capturas

- Nueva: `apps/desktop/e2e/visual/sprint29-rarity.spec.ts-snapshots/sprint29-rarity-slots-ui-linux.png`
  (rejilla de los cuatro tiers en tamaños s, m, l; gancho `rarity-slots` añadido a
  `heroesDemo.tsx`). Revisada a ojo: Común sin marco, Rara azul, Épica morada, Legendaria naranja.
  Pasa sin `--update-snapshots`. Pendiente de aprobación del usuario.
- Regeneradas por el cambio del marco (revisadas a ojo): `heroes-inventories-ui-linux.png` y
  `heroes-inventories-progress-ui-linux.png` (heroes-ii).
- Sin cambios y en verde: sprint21 inventario y paneles, sprint22 banco, tienda e intercambio,
  sprint24 crafteo, sprint25 HDV, sprint18.

## Desviaciones y avisos

- `fightHud` (3 capturas) falla con unos 20 000 píxeles de diferencia, todos en el chat (pestañas
  y casillas de filtro), no en huecos de objeto: es ajeno a T9 y no se regeneró. Las dos capturas
  de Héroes regeneradas incluyen ese mismo cambio del chat (el chat actual es el de `main`).
- `sprint22: npc dialog` falla en `open` (espera «ready»): ajeno a T9, repetir solo.
- No se ejecutó el proyecto `ui` completo (superó el límite de tiempo de la sesión): se corrieron
  las specs que montan `ItemSlot`.
