# Sprint 34: modo táctico en pelea

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (renderer del mundo: sustituye el decorado de cada celda sin romper el orden de capas ni el primer plano moderno) + SONNET (botón, ajuste, atajo y tests de componente) |
| Revisión | OPUS final |
| Depende de | 33 `HECHO` |
| Carril | Serie |
| Acerca al modo Héroes | Sí: con varios héroes en pelea, la cuadrícula plana deja leer casillas, línea de visión y obstáculos sin el decorado |

## Objetivo

Al terminar, en pelea hay un botón (y un atajo) que cambia el mapa al modo táctico del Flash: sin suelo ni
decorado, cada casilla dibujada como baldosa plana según sea caminable, obstáculo o sin línea de visión, con el
fondo táctico y los actores encima. Se vuelve al mapa normal con el mismo botón y al acabar la pelea. Se comprueba
con tests de la transformación de celdas, una captura de componente del mapa en modo táctico y el e2e de pelea.

## Contexto mínimo

### Qué hace el Flash

- `ank/battlefield/MapHandler.as:514-548` (`tacticMode(b)`): al activar, vacía el suelo externo
  (`ExternalContainer.clearGround()`), guarda `backgroundNum` y lo cambia a **631**; al desactivar restaura el
  guardado (o **632** si era 0). Después llama a `tacticModeRefreshCell` en cada celda y reconstruye.
- `MapHandler.as:549-597` (`tacticModeRefreshCell`): no toca celdas con `layerObject2Num` 4561 o 4562 ni celdas
  inactivas (`!active`). Al activar guarda una copia de la celda (solo si `nPermanentLevel == 0`) y llama a
  `turnTactic`; al desactivar restaura suelo, pendiente y objeto 1 (y objeto 2 salvo que sea 25).
- `ank/battlefield/datacenter/Cell.as:173-213` (`turnTactic`): `layerGroundNum = 0`, `groundSlope = 1`,
  `layerObject1Rot = 0`, y `layerObject1Num`:
  - sin línea de visión: `getTacticGfx(subarea, 0)` (obstáculo);
  - `movement` 0 o 1 (no caminable): **10002**;
  - caminable: `getTacticGfx(subarea, 1)` o `getTacticGfx(subarea, 3)` en damero (`|x| % 2 == |y| % 2` con
    `Pathfinding.getCaseCoordonnee`).

  Y `layerObject2Num` (salvo si es 25): sin línea de visión, `getTacticLayerObject2(subarea)`; celda con
  `isTrigger`, **1030**; si no, 0.
- `dofus/Constants.as:354-399`: `getTacticGfx(subarea, tipo)` = `Number("1" + subarea a 3 cifras + tipo)` con la
  opción «ColorfulTactic» activada, o `Number("1666" + tipo)` sin ella; `getTacticLayerObject2` igual para el
  objeto 2.
- Botón: `dofus/graphics/gapi/ui/FightOptionButtons.as` (`_btnTactic`, tooltip `TACTIC_MODE` del lang). Opción
  `ColorfulTactic` en Opciones (`Options.as:134`, texto `OPTION_COLORFULTACTIC`) y atajo `COLORFULTACTIC`
  (`KeyManager.as:620`).
- El primer plano y los soles de los mapas modernos se ocultan en modo táctico (backlog del sprint 29 T13,
  `packages/world/README.md` §18).

### Qué tenemos

- `packages/world`: capas por celda con `layerGroundNum`, `layerObject1Num`, `layerObject2Num` del mapa
  (README del paquete); el botón de opciones de pelea está en `apps/desktop/src/renderer/fight/FightOptionsButton.tsx`
  (hoy «Modo criaturas» y «Resultado compacto»).
- Ajustes en `settings` (sprint 30) y registro de atajos (sprint 30, `shortcuts`).

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/world/src/tactic/` (o donde viva la transformación del mapa) | `tacticCells(map, subarea, colorful)`: celdas transformadas, pura y testeable |
| `packages/world/src/WorldView.ts` | Alternar modo táctico: fondo 631/632, celdas transformadas, primer plano moderno oculto |
| `apps/desktop/src/renderer/fight/FightOptionsButton.tsx` | Entrada «Modo táctico» |
| `packages/game-core` (ajustes y atajos) | Ajuste `fight.colorfulTactic` y acción de atajo `toggleTactic` |
| `packages/ui/src/i18n/es.json` | Textos (del lang `TACTIC_MODE` y `OPTION_COLORFULTACTIC`, en español) |

## Tareas

### T1: transformación de celdas (OPUS, regla del Flash con aritmética de rejilla)

- **Lectura:** las citas de `MapHandler.as` y `Cell.as` de arriba; `packages/world/README.md` (modelo de celda y
  capas); `Pathfinding.getCaseCoordonnee` en el AS2 (coordenadas de celda).
- **Pasos:** función pura `tacticCells` con la regla exacta de `turnTactic`, celdas excluidas (4561, 4562,
  inactivas) y restauración exacta al salir; ids de `getTacticGfx` y `getTacticLayerObject2` con y sin
  «ColorfulTactic».
- **Checks nombrados:** `tactic: walkable cells alternate gfx 1 and 3 in a checkerboard`,
  `tactic: no line of sight uses gfx 0 and the subarea object2`, `tactic: leaving restores every cell`.
- **Test primero:** sí.

### T2: render del modo táctico (OPUS, renderer)

- **Lectura:** `packages/world` (capas, fondos, primer plano moderno §18), T1.
- **Pasos:** alternar sin recargar el mapa; fondo 631/632; ocultar primer plano y soles modernos; los actores, las
  zonas de alcance y los efectos siguen encima. Comprobar en `assets-out/tiles` que existen los ids tácticos
  (`1666x`, `1<subarea>x`, 10002, 1030) y, si falta alguno, anotarlo y caer en un color plano.
- **Checks nombrados:** captura de componente `world tactic mode` en un mapa de Incarnam; el invariante de sprites
  de la prueba manual (`restPosition`) sigue en verde.
- **Test primero:** no.

### T3: botón, ajuste y atajo (SONNET, interfaz con spec cerrada)

- **Lectura:** `FightOptionsButton.tsx`; ajustes y atajos del sprint 30; `FightOptionButtons.as`.
- **Pasos:** entrada «Modo táctico» en el botón de opciones de pelea; ajuste «Táctico en color» en Opciones >
  Combate; atajo sin tecla por defecto (el usuario la asigna); al acabar la pelea se vuelve al mapa normal.
- **Checks nombrados:** test de componente del botón; e2e de pelea con el modo activado y desactivado.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `tactic: walkable cells alternate gfx 1 and 3 in a checkerboard` | `packages/world/test/tactic*.test.ts` | Regla de `Cell.as:189-198` |
| `tactic: no line of sight uses gfx 0 and the subarea object2` | idem | `Cell.as:185-204` |
| `tactic: leaving restores every cell` | idem | `MapHandler.as:568-583` |

## Criterios de aceptación

```bash
pnpm check
cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui
```

Y en vivo contra el Docker: una pelea en Incarnam con el modo táctico activado, revisada con captura.

## Fuera de alcance

- Fuera de pelea el Flash también deja activarlo desde la consola (`ChatConsoleParser.as:480`, `TACTIC`): no.
- Cambiar las baldosas tácticas por arte propio: se usan las del retrocliente.

## Trampas conocidas

- `layerObject2Num == 25` no se toca nunca, ni al entrar ni al salir.
- La copia de la celda solo se guarda si `nPermanentLevel == 0`: una celda cambiada por el servidor durante la
  pelea (`GDF`, objetos de mapa) no debe perder su estado al salir.
- Los mapas modernos (sprint 29 T13) tienen su propio decorado por mapa: en táctico se ocultan enteros.

## Preguntas abiertas

| # | Pregunta | Impacto (alto/bajo) | Opción provisional |
|---|---|---|---|
| 1 | ¿Tecla por defecto para el modo táctico? | Bajo | Ninguna; se asigna en Opciones > Atajos |
| 2 | ¿Recordar el modo táctico entre peleas? | Bajo | Decisión por heurística (29-oct-2026, usuario ausente, T3 y revisión final): no se recuerda; cada pelea empieza con el mapa normal y el estado (`tacticStore`, por sesión) se borra al acabar la pelea (`ActiveFightHud`). Motivo: el objetivo y T3 piden volver al mapa normal al acabar la pelea, y un ajuste por personaje sería estado nuevo sin pantalla que lo enseñe. El Flash sí lo recuerda (`Game._bTacticMode` estático, `aks/Game.as:165-168`); si se quiere igual, basta un ajuste `combat.tacticRemember` que lo active al empezar la pelea |
| 3 | (T2) El fondo táctico 631 no existe en las bibliotecas de suelos: ¿qué se pinta? | Bajo | Color plano negro (`TACTIC_BACKGROUND_COLOR`); comparar con el Flash en el backlog |
| 4 | (T1) ¿Baldosas con «ColorfulTactic» si el lang no da la subárea? | Bajo | Las neutras (`1666x`, objeto 2 = 0) |
| 5 | (T1) ¿Copia de celdas compartida con los cambios del servidor o propia del modo? | Bajo | Propia, de las celdas vigentes al entrar |
| 6 | (T2) ¿Quién apaga el modo táctico al acabar la pelea? | Bajo | La vista; quien llama lo vuelve a pedir en la pelea siguiente |
