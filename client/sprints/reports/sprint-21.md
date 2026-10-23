HECHO

# Sprint 21: personaje

Estado: **HECHO** (23-oct-2026). Hechas T1 a T9 y la revisión final (`s21_final`, Opus 5.5) en una ronda.
El servidor Kotlin no respondía `OM` al equipar: un bloque anónimo del Java había quedado como lambda sin
invocar. El usuario autorizó el arreglo el 23-oct-2026 (`run { }` en `server/game/src/game/GameClient.kt:1505`;
ver «Arreglo del servidor»). Con él, el e2e da 2 de 2.

**Dependencias.** 20 en `HECHO`.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 capturas golden | `s21_t1` (Sonnet 5.5) | worktree, `2c49d9a` (merge `05beb75`) | HECHO |
| T2 objeto, efectos y rareza | `s21_t2` (Sonnet 5.5) | worktree, `5ca7e51` (merge `2ac1a9e`) | HECHO |
| T3 inventario en el núcleo | `s21_t3` (Sonnet 5.5) | worktree, `2bdf856` (merge `2a05b82`) | HECHO |
| T4 ficha, boost y grimorio | `s21_t4` (Sonnet 5.5) | worktree, `a954872` (merge `62c9354`) | HECHO |
| T5 oficios | `s21_t5` (Sonnet 5.5) | worktree, `710d2f5` (merge `09884a1`) | HECHO |
| T6 panel Inventario | `s21_t6` (Sonnet 5.5) | worktree, `5f8d0ad`, `06b2381` (merge `b6f28be`) | HECHO |
| T7 Características y Hechizos | `s21_t7` (Sonnet 5.5) | worktree, `0b12990` (merge `4ac231a`) | HECHO |
| T8 panel Oficios | `s21_t8` (Sonnet 5.5) | worktree, `5bdb8e1` (merge `717038b`) | HECHO |
| T9 e2e | `s21_t9` (Sonnet 5.5) | `main`, `b0258b1`; equipar estricto tras el arreglo del servidor | HECHO |
| Revisión final y visual de T6 a T8 | `s21_final` (Opus 5.5) | `main`, `aa56b58`, `3308f18` | HECHO |

La revisión visual de T6, T7 y T8 la hizo `s21_final` en lugar de revisores por tarea.

## T1: capturas

Se grabaron 12 goldens y el escenario `fixtures/scenarios/sprint21-character.jsonl` con
`tools/bot/scripts/record-sprint21.ts`. Las notas completas están en `sprint-21-t1.md`.

- **Objetos usados:** amuleto 610 (Amulette en Crabe, nivel 24) y anillo 2469.
- **Rareza:** el golden es **real**. El game se levantó con `-Ddemonis.rarity.debug=true`, y
  `ITEM 252 RARITYTEST 102` da el campo 6 = 102 y `f186#66`.
- **Oficios:** `JS` trae **33 entradas** para cualquier personaje (pregunta 4), porque
  `DemonisJobs.ensureAll` da los 33 oficios al cargarlo.
- **Cuenta GM:** `dctest1` es GM y las demás no (pregunta 1).
- **Equipar:** `OM` no tiene efecto ni con nivel 100. El bloque de `movementObject`
  (`server/game/src/game/GameClient.kt:1505-1561`) es un `{ ... }` suelto del Java que en Kotlin queda como
  lambda sin invocar. En el Java 1.8.102 está en `GameClient.java:9059-9121`. El arreglo propuesto es
  `run { }`, anotado en `docs/server-issues.md`.
- **Revisión del servidor:** el primer intento de arreglarlo lo denegó el control de permisos porque
  tocaba `server/` sin autorización. El usuario lo autorizó después (ver «Arreglo del servidor»).

## Test primero

| Tarea | Rojo | Verde |
|---|---|---|
| T2 | `effectText.test.ts`: el módulo no existía. `itemString` ya estaba hecho en el sprint 20 y pasó a la primera | 6 de 6 en cada fichero |
| T4 | `boostCost` y `spellUpgrade`: los módulos no existían | Casos obligatorios: Feca inteligencia 99 con 3 puntos = 5; sabiduría 1 punto = 3; hechizos de nivel 5 y 6 bloqueados |

## Paneles

Mandan las maquetas v9 y v12. Hay cuatro paneles en `packages/ui/src/panels/`, montados en la app con la
sesión activa:

| Panel | Atajo |
|---|---|
| Inventario | `I` |
| Ficha | `C` |
| Hechizos | `S` |
| Oficios | `J` |

- Botones en el banner.
- Resolutor de iconos de objeto nuevo en `@dc/assets-runtime` (`createItemIconLibrary`). Lo usa también la
  pestaña Inventarios del panel Héroes.
- Medallones de oficio desde `icons/jobs/<g>.svg`.

Capturas (Linux):
- `sprint21-inventory`;
- `sprint21-characteristics` y `sprint21-spells`;
- `sprint21-jobs` y `sprint21-jobs-recipes` (extra).

Diferencias aceptadas con el texto del sprint (manda la maqueta):
- tamaños de ventana de la maqueta;
- la ficha va con pestañas Características y Resistencias;
- Hechizos lleva un panel de detalle con «Subir a nivel N» en lugar de botones `−` y `+` por fila;
- el inventario usa las pestañas de la maqueta, sin selector de orden;
- 6 columnas de 52, porque 54 no cabe.

Los hechizos de las clases modernas (21 a 27) ocultan «Subir», porque el servidor los sube solos.

## Revisión final

1. **`OAKO` con varios bloques.** El segundo bloque, que empieza por `O`, se rechazaba (`item.ts:93-106`).
   Arreglado con test en rojo antes.
2. **Aviso de `SUE`.** No llegaba a la UI. Ahora `SpellsState.upgradeErrors` lo cuenta y el panel avisa.
   Test en rojo antes.
3. **Puntos de hechizo tras `SUK` (duda de T9).** No había bug: el servidor manda `As` justo después. El e2e
   lo comprueba ahora.
4. **Columna XP de la pestaña Recolección.** Faltaba. Sale de la tabla fija del servidor
   (`JobConstant.java:243-615`), en `rules/jobHarvest.ts`, y ya da los valores de la maqueta.
5. **Iconos de hechizo.** Ahora llevan el degradado de colores del lang (`i.bc`), como la maqueta.

Los checks nombrados existen y pasan: los 23 de T2 a T8 y `sprint21 character flow`.

## Arreglo del servidor (con permiso del usuario, 23-oct-2026)

- `server/game/src/game/GameClient.kt:1505`: el bloque anónimo de `GameClient.java:9057` pasa a ser
  `run { ... }`.
- `server/tools/audit/lambda-blocks.py` detecta ahora las líneas que empiezan por `{` justo detrás de `}`
  o `;`. Con el Kotlin anterior marca `GameClient.kt:1505` y con el arreglo da 0. Era el único caso en
  `game/src` y `login/src`. La comprobación va en el CI del servidor.
- `./gradlew build detekt`: exit 0.
- El e2e ahora exige el eco `OM` también en `character flow`.

## Comandos y salida

```
pnpm check                                          # 274 ficheros, 1924 tests, exit 0
pnpm exec playwright test --project=ui sprint21     # 4 passed (5 capturas)
pnpm exec vitest run --project e2e sprint21         # 2 passed (character flow y equip ring round trip)
```

Con varios agentes a la vez, algunas pasadas dieron timeouts de UI ajenos. Repetidos solos pasan. Los e2e
restauran nivel, XP, kamas, capital, hechizos, oficios y objetos por SQL.

## Desviaciones

- Hay reducers en `reducers/` y no en `state/`.
- Algunos tests están en ficheros equivalentes:
  - `test/reduce/inventory.test.ts`;
  - `test/intents/item.test.ts`.
- El parser de `SL`/`SUK` está en `packets/hud.ts`, y las intenciones de ficha y hechizos en
  `intents/character.ts`.
- No hay `item.weight`: `Ow` sigue siendo `inventory.pods`.
- `spell.barMove` y `spell.barRemove` ya existían como `spell.moved` y `spell.removed`.
- `JOB_XP_RATE = 3` va fijo en el cliente, porque el servidor no manda el rate.
- Las líneas del Java del sprint eran de la 1.8.60; el código cita las de la 1.8.102.

## Dudas abiertas

- **Oficios:** la app muestra los 33 oficios paginados. Falta decidir si se ocultan los de nivel 1 sin XP.

## Pendiente

- Capturas de Windows y macOS (regla 10).
- Mejoras opcionales de la revisión, en `docs/backlog.md`.
