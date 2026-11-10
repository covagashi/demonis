# Sprint 51: HUD y chat

**Estado:** HECHO (10-nov-2026; informe en `reports/sprint-51.md`). Fase W11. **Depende de:** nada (sale del sprint 47,
tareas T6 y T8).
**Ejecutor:** SONNET (paneles y HUD siguiendo el sistema de diseño); OPUS revisa los bocadillos y
los gestos, que tocan el renderer del mundo.

## Objetivo

Que lo que el jugador ve siempre en pantalla esté completo: barra rápida con iconos, barras móviles,
el chat con todas sus acciones, caritas y bocadillos sobre los personajes, gestos animados, el
nombre del actor al pasar el ratón y las opciones que hoy no hacen nada.

## Reglas

Las del sprint 47 (`sprint-47-paridad-completa.md`, «Reglas»). `AS2/` abrevia
`client/.pipeline-cache/loader_as/scripts/__Packages/dofus/`. Las maquetas aprobadas mandan sobre
el Flash en lo visual (`../docs/maquetas`): HUD v8 y chat flotante.

## Lectura

- `../docs/backlog.md`, filas H27, H31, H32, H33, H34, H46, H50 y H57.
- `../docs/parity/review.md`, filas de `hud/Banner`, `hud/Chat` y `panels/options`.
- Cliente: `packages/ui/src/hud/`, `packages/world/src/WorldView.ts` (bocadillos, línea 299),
  `packages/ui/src/panels/options/`.

## Tareas

- **T1. Barra rápida con iconos (H32).** Iconos de hechizo y de objeto en lugar de iniciales (los
  atlas ya existen, `apps/web/src/renderer/panels/spellIcons.tsx` e `itemIcons.ts`). Botón de montura
  en la barra, junto al chat, además de la tecla D.
- **T2. Barras móviles (H31).** `MovableContainerBar` (AS2: `graphics/gapi/ui/MovableContainerBar.as`):
  barras de accesos que se pueden sacar y colocar, con las claves `MOVABLEBAR*` registradas en las
  opciones y guardadas por personaje.
- **T3. Chat completo (H33).** Minimizar y maximizar, historial de privados y autocompletar nombres
  con el tabulador (grupo, amigos, gremio y actores del mapa). Son acciones del sprint 30 sin
  consumidor.
- **T4. Caritas (H34).** Selector de caritas (AS2: `graphics/gapi/controls/Smileys.as`), `BS` C→S y
  `cS` S→C, con la carita encima de la cabeza del personaje que la manda.
- **T5. Bocadillos (H57).** Bocadillo con el texto sobre quien habla en el canal del mapa y el de
  «pensar» (`dofus/aks/Chat.as:354-384`). Comando `bubble` por cada `cMK` del canal general con
  emisor en el mapa, y opción `chat.bubbles` en Opciones > Chat (activada, como la maqueta v13).
- **T6. Gestos animados (H27).** `eUK` en el mundo: animación del gesto del actor (tras H14, ya
  hecho).
- **T7. Nombre al pasar el ratón (resto de H50).** Etiqueta con el nombre del actor al pasar el
  ratón (AS2: `graphics/gapi/ui/StringCourse.as`).
- **T8. Opciones ocultas (H46).** Las cuatro opciones sin consumidor: transparencia de jugadores,
  animaciones de pelea, ventana de subida de nivel y censura. Cada una hace lo que hace en el Flash
  o se quita del panel con el motivo.

## Comprobaciones

- `pnpm check` en verde; goldens de `BS` y `cS`.
- Bot: dos cuentas en el mismo mapa; una habla y manda una carita y la otra recibe el bocadillo y
  la carita (comando de render en el estado).
- `pnpm test:ui` con la barra, el chat minimizado, una carita y un bocadillo.
- H27, H31, H32, H33, H34, H46, H50 y H57 marcados `RESUELTO`.

## Preguntas abiertas

Ninguna al redactarlo. Si una opción oculta del Flash no tiene sentido en el navegador, se quita y
se anota en `../docs/decisions.md` (impacto bajo).
