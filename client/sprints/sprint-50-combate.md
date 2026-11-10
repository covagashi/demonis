# Sprint 50: combate

**Estado:** HECHO (10-nov-2026; informe en `reports/sprint-50.md`). Redactado el 10-nov-2026. Fase W11. **Depende de:** nada (sale del sprint 47,
tarea T4).
**Ejecutor:** OPUS (la interfaz de combate es contrato de varios sprints, regla de `../AGENTS.md`);
SONNET para los paquetes y los tests.

## Objetivo

Que la interfaz de combate enseñe todo lo que enseña el Flash: la línea de turnos completa, los
estados y efectos de cada luchador, los retos con su objetivo y las acciones de combate que quedan
sueltas en el mundo.

## Reglas

Las del sprint 47 (`sprint-47-paridad-completa.md`, «Reglas»). `AS2/` abrevia
`client/.pipeline-cache/loader_as/scripts/__Packages/dofus/`.

## Lectura

- `../docs/backlog.md`, filas H19, H42, H43 y H51.
- `../docs/parity/review.md`, filas de `fight/FightHud`, `TurnTimeline`, `FighterTooltip` y
  `fight/PlacementBar`.
- `../docs/fight.md`.
- Sprint 40 (`sprint-40-sin-agresiones.md`): la agresión entre jugadores está quitada a propósito.
- Cliente: `packages/ui/src/fight/`, `packages/game-core/src/selectors/fightFx.ts`.

## Tareas

- **T1. Línea de turnos y luchadores (H42).** Al pulsar un luchador de la línea, la cámara se
  centra en él. Conmutador «Estados» (AS2: `graphics/gapi/controls/Timeline.as`), ilustración del
  luchador e información de sus sprites. Ventana de detalle de efectos y bonificaciones del
  luchador (AS2: `graphics/gapi/ui/PlayerInfos.as`, `Buff`, `BuffInfos`).
- **T2. Retos (H43).** Mostrar el objetivo de un reto (el monstruo que hay que matar el último,
  etc.) y marcar una casilla al equipo con `Gd` y `Gf` (AS2: `graphics/gapi/ui/FightChallenge.as`).
- **T3. Atacar un recaudador (H51, `GA909`).** Desde el menú del recaudador en el mapa, con la
  confirmación del Flash. Depende de que el sprint 49 deje colocado un recaudador para la prueba;
  si se hace antes, el script del bot lo coloca.
- **T4. Modo JcJ (H51, `GP`).** El sprint 40 quitó la agresión entre jugadores, pero `GP+`, `GP-`
  y `GP*` activan las alas y el alineamiento. Ver la pregunta 1.
- **T5. Espadas de las peleas (deuda de H19).** Hoy se dibujan con `Graphics`; pasar al sprite del
  Flash (sale por el pipeline como el resto de sprites). Captura en el navegador de las espadas en
  su celda y de «Peleas del mapa» al pulsarlas.

## Comprobaciones

- `pnpm check` en verde; goldens de `Gd`, `Gf`, `GA909` y `GP`.
- Bot: una pelea con reto, marcar una casilla y ver la marca en el compañero.
- `pnpm test:ui` con la línea de turnos, la ficha del luchador y el reto.
- H19 (captura), H42, H43 y la parte de combate de H51 marcados `RESUELTO`.

## Preguntas para el usuario al empezar

1. **Modo JcJ (`GP`).** Sin agresiones (sprint 40), activar el modo JcJ solo cambia las alas y el
   honor, que la liga del sprint 45 ya sustituye por la división. Propuesta: quitar el botón y
   anotarlo con la cita del sprint 40. Alternativa: mantenerlo como en el Flash, sin efecto en las
   peleas. Si el usuario no contesta, se aplica la propuesta (impacto bajo) y se anota en
   `../docs/decisions.md`.
2. **Agresión (`GA906`).** No se pregunta: la quitó el sprint 40 por decisión del usuario
   (4-nov-2026). Se saca de H51 con esa cita.
