# Sprint 52: mundo y contenido

**Estado:** HECHO (11-nov-2026; informe en `reports/sprint-52.md`). Fase W11. **Depende de:** nada (sale del sprint 47,
tareas T2 y T6).
**Ejecutor:** OPUS para el minijuego del PNJ (T1) y las cinemáticas (T2), que salen de guiones AS2
que hay que extraer y reproducir; SONNET para el resto.

## Objetivo

Cerrar lo que queda del mundo: el minijuego del PNJ de pago, que hoy deja al personaje bloqueado;
las cinemáticas; los lugares del mapa del mundo con la capa de misiones; las acciones menores que
el cliente ignora, y las herramientas de MJ.

## Reglas

Las del sprint 47 (`sprint-47-paridad-completa.md`, «Reglas»). Los SWF solo se leen en
`tools/pipeline` (regla 1 de `../AGENTS.md`): nada de Flash al ejecutar. `AS2/` abrevia
`client/.pipeline-cache/loader_as/scripts/__Packages/dofus/`.

## Lectura

- `../docs/backlog.md`, filas H17, H29, H30, H51 y H63.
- Sprint 47, tarea T2 (detalle de H17: `TC<id>|7001010000`, `data/tutorials/<id>_7001010000.swf`,
  ids 100 a 108, respuesta `TV<premio>|<celda>|<dir>`).
- Servidor: `../../server/game/src/game/handler/TrollFairPackets.kt`, `other/Action.kt:1320-1338`,
  `../../server/game/src/command/CommandAdmin.kt`.
- AS2: `aks/Tutorial.as`, `graphics/gapi/ui/Cinematic.as`, `graphics/gapi/ui/Debug.as`,
  `ItemSummoner.as`, `MapExplorer.as:576`.

## Tareas

- **T1. Minijuego del PNJ de pago (H17, P1).** Etapa nueva de `tools/pipeline` que saca los guiones
  de los tutoriales 100 a 108 a JSON (pasos, textos, condiciones y premio). Ventana que los
  reproduce y al acabar manda `TV<premio 1 a 3, 0 o 4 sin premio>|<celda>|<dir>`. Sin `TV` el
  personaje se queda ausente, así que cerrar la ventana también manda `TV0`. Prueba real con el bot
  desde la respuesta 1273 del PNJ.
- **T2. Cinemáticas (H29).** `GA;2`: reproducir la cinemática (molino del pueblo brigandino). Si es
  un SWF con vídeo o animación, se convierte en el pipeline a un formato del navegador (vídeo o
  secuencia de imágenes) y se reproduce a pantalla completa con «Saltar».
- **T3. Lugares del mapa del mundo (H63 y capa de misiones de H51).** Capa «Lugares» en `draw.ts`
  con el lang `hints` (zaaps, talleres, bancos...), una casilla por categoría en «Capas» y el plano
  de mazmorra. Capa de misiones con los objetivos de las misiones activas.
- **T4. Acciones menores (resto de H51).** `GA507` (skill sin objeto), `GA618` y `GA619` (boda),
  `GF`, `GDE`, `AC` (cambio de clase), `AR`, `OrM` S→C, `eD` y `eUE`. Cada una con su efecto en
  pantalla o, si el servidor no la manda nunca, fuera con la cita del Java.
- **T5. Herramientas de MJ (H30).** Consola de depuración, invocar objetos y monstruos, selector de
  apariencia, `whois`, ausente e invisible (`BaM`, `BW`, `BWK`, `BYA`, `BYI`). Solo visibles para
  cuentas con rango de MJ; el canal `@` del chat sigue igual.

## Comprobaciones

- `pnpm check` y `pnpm test:pipeline` en verde; goldens de `TC`, `TV`, `GA;2`, `BaM`, `BW`, `BWK`,
  `BYA`, `BYI` y las acciones de T4.
- Bot: minijuego completo con premio y con abandono; el personaje deja de estar ausente.
- `pnpm test:ui` con el minijuego, la capa de lugares y la consola de MJ.
- H17, H29, H30, H51 (resto) y H63 marcados `RESUELTO`.

## Preguntas abiertas

1. **Herramientas de MJ en el lanzamiento.** Solo las usan los administradores. Propuesta: hacerlas
   igual, porque la paridad es al 100 % (decisión del 9-nov-2026), pero pueden ir las últimas del
   sprint. Impacto bajo; se anota en `../docs/decisions.md`.
