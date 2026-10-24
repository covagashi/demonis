# Sprint 28, T9: e2e de doble clase, Prestigio y conjuntos

Fecha: 24-oct-2026. Ejecutor: `s28_t9` (Sonnet). Estado: HECHO.

## Qué se hizo

- `tools/bot/e2e/sprint28-demonis-character.e2e.ts`: un único test (`sprint28 dual class, prestige and quick sets`) con la cuenta
  `dctest1`/Dcuno contra el Docker real, solo con intenciones del núcleo y esperando paquetes reales:
  1. Doble clase: `dualClassQuery` y `YDC` (principal 8, secundaria 0); `dualClassChoose` con el primer id permitido (1) y espera de
     `YDC` con esa secundaria y de un `SL` (12 hechizos); `dualClassRemove` y espera de `YDC` con 0, de `As` (`stats.full`) y de un
     `SL` con menos hechizos (6). Si la secundaria inicial no fuese 0, quita primero.
  2. Prestigio: `LEVEL 200` por la consola de admin (solo `dctest1` es GM, así que no se usa `dctest7`), `prestigeOpen` y espera de
     `PrestigeState` con `tiers.length === max` (10 de 10).
  3. Conjuntos: `quickSetCreate` (`xC0|1|Prueba`), `quickSetSave`, `setQuickSetShortcut` (`OrA5;-1;QS`), `quickSetEquip` (`cs` «ha sido
     equipado»), `quickSetDelete` (`OrR5` y `xC0|0|`); comprueba las cuatro líneas crudas y que el mapa `quickSets` queda sin el hueco 0.
  4. Cierre con `closeTeam` (resetCharacter) y `restoreWorld`; el test acaba con `expect(worldChanged(snap)).toBe(false)`.
- Desviación del sprint: nivel 200 sobre `dctest1` y restauración por SQL (nivel, XP y columnas de Prestigio, ampliadas por T1), igual que T1.
- Sin fallos del núcleo: el e2e pasó a la primera, no hubo cambios en `packages/`.

## Salida

```
pnpm test:e2e sprint28
sprint28: YDC inicial principal 8 secundaria 0 permitidas 1,2,3,4,5,6,7,9,10,11,12,21,22,23,24,25,26,27
sprint28: secundaria 1; hechizos en el SL tras elegir 12
sprint28: hechizos en el SL tras quitar 6
sprint28: Prestigio rango 0 de 10, tiers 10, activo true
restoreWorld: Dcuno cambió; paro demonis-game
restoreWorld: restaurado en 24.8 s
sprint28: restauración cambió=true 24821 ms
 ✓ |e2e| tools/bot/e2e/sprint28-demonis-character.e2e.ts (1 test) 43214ms
 Test Files  1 passed (1)
      Tests  1 passed (1)
```

Comprobación por SQL tras el test: `Dcuno  nivel 10  prestige 0  prestige_xp 0` (original). Sin secundaria ni conjuntos.
`pnpm check`: 358 ficheros, 3013 tests, todo verde. Contenedores parados con `docker compose stop`.

## Notas

- La secundaria elegida es la clase 1 (primer id permitido, no es la 22 de T1); el `SL` crece de 6 a 12 hechizos.
- Prestigio en rango 0: no se comprobó el `bonus` con valores distintos de cero (igual que en T1).
