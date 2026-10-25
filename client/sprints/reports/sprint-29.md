HECHO

# Sprint 29: Demonis, Frigost, misiones, compañeros, navegación, SmartLoot y Gladiatrool

Estado: **HECHO** (25-oct-2026). Hechas T1 a T12, una tarea nueva T13 (decorados de los mapas modernos), la revisión
por tarea de T6 y la revisión final (`s29_final`, Opus 5.5) con una sola ronda. Las capturas `sprint29-*` y las
regeneradas las revisó el orquestador y cuentan como aprobadas por delegación del usuario (24-oct-2026: «continúa sin mi
aprobación»). Pendiente solo de la comparación con el cliente Flash (T1 paso 6 y T11 paso 1: no hay Flash en la Ally).
Sin CI de GitHub (commits con `[skip ci]`); verificado en local.

**Dependencias.** 28 en `HECHO`.

| Tarea | Ejecutor | Commit (merge) | Estado |
|---|---|---|---|
| T1 capturas de misiones, navegación, `.fouiller` y Gladiatrool | `s29_t1` (Sonnet 5.5) | `d15a1872` (`df29cc1a`) | HECHO salvo paso 6 (Flash) |
| T2 diario de misiones y `.fouiller` en el núcleo (test primero) | `s29_t2` (Sonnet 5.5) | `c545a0c1` (`2e83564b`) | HECHO |
| T3 navegación, Autopilot y archimonstruos en el núcleo (test primero) | `s29_t3` (Sonnet 5.5) | `70663d1b` (`48bcba51`) | HECHO |
| T4 diario de misiones y botón `.fouiller` | `s29_t4` (Sonnet 5.5) | `8e3b3c10` (`73aee2c8`) | HECHO |
| T5 catálogos de Gladiatrool y textos de diálogo | `s29_t5` (Sonnet 5.5) | `e7488f2f` (`e77ac4e0`) | HECHO |
| T6 protocolo de Gladiatrool y puerta de salida (test primero) | `s29_t6` (Sonnet 5.5) | `5822893d` (`fe7223c4`) | HECHO |
| Revisión de T6 | `s29_t6-review` (Opus 5.5) | `c4492331` (`d9a88958`) | HECHO, 3 hallazgos arreglados |
| T7 compañeros fuera y dentro de combate | `s29_t7` (Opus 5.5) | `ff1f3e9f` (`71608ed8`) | HECHO |
| T8 barras de borde y logo de archimonstruo | `s29_t8` (Opus 5.5) | `ecfd99a9` (`4eeb6672`) | HECHO |
| T9 rareza en todas las superficies | `s29_t9` (Sonnet 5.5) | `2ef68ef0` (`40a3c4b5`) | HECHO |
| T10 ventana Gladiatrool | `s29_t10` (Opus 5.5) | `ff33297e` (`e4c8cb91`) | HECHO |
| T11 verificación visual de Frigost | `s29_t11` (Sonnet 5.5) | `ffdf5b48` (`7f25438f`) | HECHO salvo paso 1 (Flash) |
| Diagnóstico de los mapas de Frigost | `s29_t11-fix` (Opus 5.5) | `4b12e061` (`ad84eaf9`) | Diagnóstico; el arreglo es T13 |
| T12 e2e de misiones, navegación y Gladiatrool | `s29_t12` (Sonnet 5.5) | `d8f68162` (`92dad7ea`) | HECHO |
| T13 decorados de los mapas modernos (nueva) | `s29_t13` (Opus 5.5) | `ce81e63d` (`55e636d7`) | HECHO |
| Revisión final, ronda 1 | `s29_final` (Opus 5.5) | `5326060e` (`4a1c4045`) | HECHO, sin ronda 2 |

La revisión por tarea de T8 y T10 que pedía el sprint no se hizo aparte: la cubrió la revisión final. Detalle en
`sprint-29-t1.md` a `sprint-29-t13.md`, `sprint-29-t6-review.md`, `sprint-29-t11-fix.md` y `sprint-29-final.md`.

## Lo que dice el servidor real (T1)

- `.fouiller` funciona con y sin `|` final: el Kotlin parte con `split("\\|", 3)` (la trampa del sprint no se cumple).
  Se envía con el formato normal de `say` por la cola de comandos.
- `QS` termina en `;`. Las misiones de Frigost no mandan `Im055`/`Im056`: el diario se refresca también con el `cs`
  «Misión terminada» y con «Búsqueda terminada».
- `YEM` no llega solo: el cliente manda `YEQ` tras cada carga de mapa fuera de combate. Repite direcciones (20605 trae
  17 celdas en `bas`). Los `GA` del Autopilot llevan id de contador (`GA0`, `GA1`…). Textos `cs` mezclados en español y
  francés.
- `canStart` de Gladiatrool exige pisar una casilla de arma del mapa 12277 con el jeton 12804. Error de revisión:
  «Gladiatrool : Vista obsoleta : actualiza antes de reintentar».
- El compañero de Frigost tiene id -2 en combate y el servidor da su control al dueño con la serie de
  `Fight.java:2025-2055`; la sesión lo pilota con lo que dejaron los sprints 17 y 18 (T7, nada `BLOQUEADO`).

## Mapas modernos (T11, diagnóstico y T13)

20605 y 20620 se pintaban como una ruina de selva. El Flash carga el mismo mapa que nosotros, pero Demonis sustituye
`MapHandler.build` para los 152 mapas de `_global.DemonisModernTerrain.maps` (20600 a 20698, 31368 a 31432, 32000 a
32011) con suelos, objetos, primer plano, soles, máscara y encuadre propios, guardados en los bancos
`clips/gfx/modern-packs/<id>.dmp` (formato `DMR1`, deflate, sin cifrado). T13 añade la etapa
`demonis-modern-terrain` (152 mapas, 28.791 texturas, 422 MB en `assets-out/demonis/modern-terrain/`, unos 25 min con
`UV_THREADPOOL_SIZE=16 pnpm pipeline demonis-modern-terrain --jobs 12`; no entra en `pipeline all`) y el renderer la usa
cuando el mapa es moderno. La Bourgade sale nevada. `frigost.png` no es el decorado actual: el render de contexto que
guarda Demonis coincide con el nuestro (SSIM unos 0,94); contra `frigost.png`, 0,2474.

## Revisión de T6 y revisión final

- Revisión de T6: el aviso «resultado SQL incierto» abría la puerta con el servidor bloqueado; los `GKK` y los envíos
  con temporizador salían con la puerta cerrada (ahora se retienen y salen al abrir); falsos `BN` inesperados tras
  abandonar la partida o tras un comando de chat.
- Revisión final: reconexión con confirmación pendiente (un `BN` en `entering` pide `YGA|view` y repite `YSS1`/`GC1`);
  once avisos reales del Autopilot que no lo paraban; título «null (La Bourgade)» en el HUD y en el mapa del mundo;
  faltaba el entregable `AutopilotChip` (pastilla con «Cancelar»). Comparado el proyecto `ui` de `824096cc` con `HEAD`:
  el sprint no rompió ninguna captura; 7 que ya fallaban por la evolución aprobada del HUD se regeneraron y revisaron.

## Verificación final (en `main`, tras `4a1c4045`)

```
$ pnpm check
 Test Files  389 passed (389)
      Tests  3296 passed (3296)

$ pnpm pipeline demonis-gladiatrool                (T5)
demonis-gladiatrool: 5 catálogos, 0 errores

$ pnpm test:e2e sprint29                           (T12, dos veces; revisión final, una)
 ✓ sprint29 quests and navigation
 ✓ sprint29 gladiatrool
 Tests  2 passed (2)

$ cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui sprint29   (revisión final)
 sprint29-frigost: 7 passed, 6 saltados en ejecución (faltan las capturas del Flash)
```

`pnpm test:e2e -- sprint29` no filtra (lanza todos los e2e): el filtro es `pnpm test:e2e sprint29`.

## Capturas (solo Linux, aprobadas por delegación del usuario)

- `sprint29-quests` y `-empty`; `sprint29-rarity-slots`; `sprint29-companion` (2); `sprint29-edges` y
  `sprint29-archimonster`; `sprint29-gladia-run`, `-shop` y `-awaiting`; `sprint29-autopilot-chip`;
  `frigost-<id>` de los 6 mapas (regresión propia).
- Regeneradas: `sprint24-worldmap` (bloque «Ir a»), `heroes-inventories` y `-progress` (marco de rareza), y en la
  revisión final `hud-world`, `hud-empty-bar`, `hud-actor-menu`, `fight-hud-placement`, `-turn-other`, `-turn-mine` y
  `heroes-compositions`.

## Desviaciones

- `.fouiller` sin opción `raw` en `CommandQueue`; diario con campo `open` e intención `questsClose`.
- El refresco del diario va por `autoReplies` con hueco de 1 s, no por un efecto aparte.
- Un sol por borde, no por celda (las celdas trigger ya pintan el suyo); en mapas modernos, ninguno propio.
- La regla de apertura de Gladiatrool vive en `state/gladiatroolOpen.ts`; `lastError` solo guarda `"timeout"` y el `cs`
  va en `lastCs`.
- La puerta retiene (no descarta) los envíos automáticos con temporizador; las intenciones retenidas sí se descartan.
- Frigost se detecta por el área 48 de `lang.maps` (no hay superárea propia).
- Ventana del diario de 820×580 según la maqueta v13; tónicos con nombre «Tónico <Familia>» en español.
- Tarea nueva T13 fuera del plan original, necesaria para el objetivo «Frigost se ve como en el Flash».

## Preguntas abiertas (en `docs/decisions.md`)

Filas 1 a 16 de la tabla del sprint (1 y 2 ya resueltas antes del sprint), todas de impacto bajo y aplicadas: regla de apertura de Gladiatrool (4), hueco -2
(6), soles y logo de T8 (7 a 9), mapas modernos de T13 (10 a 13) y decisiones de la revisión final (14 a 16).

## Pendiente

- Con el cliente Flash: grabar lo que manda el loader al abrir el diario, el doble clic del minimapa y Gladiatrool
  (T1 paso 6), y capturar los 6 mapas de Frigost en `fixtures/visual/flash/frigost/<id>.png` (T11 paso 1); los casos
  SSIM dejan de saltarse solos al aparecer.
- Decorado de los márgenes con los mapas vecinos (`modern-context`) en los mapas modernos: backlog.
- Comprobación de SmartLoot en un e2e de combate con botín: backlog (ningún e2e recoge el botín).
- Dcuno conserva algo de XP, kamas y botín del e2e interrumpido de T12 (sin foto para deshacerlo).
- Capturas de Windows y macOS.
