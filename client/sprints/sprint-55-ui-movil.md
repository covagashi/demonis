# Sprint 55: interfaz para móvil

**Estado:** EN CURSO (13-nov-2026; T0 hecha: maqueta v17 publicada en el artifact de la v16b, fuente en `../docs/maquetas/fuente/hud-v17.html`; preguntas con la opción propuesta en `../docs/decisions.md`). Fase W12. **Depende de:** sprint 54 (el HUD flotante es la base: una banda fija de
150 px no cabe en un móvil).
**Ejecutor:** OPUS para el modelo de entrada táctil y el apuntado de hechizos (T2 y T3), que tocan el
renderer del mundo y el combate; SONNET para el diseño, las ventanas, la PWA y las pruebas (T1 y T4 a T8).

## Objetivo

Que Pippop se juegue en un móvil o una tableta con el navegador, con la misma partida y la misma cuenta
que en el PC. «PC primero y después móvil» (usuario, 17-oct-2026). Hoy el lienzo lógico de 1280×800 se
escala entero (`AppShell.tsx`): en un móvil en horizontal todo sale diminuto, y lo que va con el ratón
por encima (camino, zona del hechizo, ficha del luchador, nombres) no tiene equivalente táctil.

## Reglas

- **Maqueta primero**, en el mismo artifact que las demás, con el tamaño de un móvil en horizontal
  (unos 844×390 CSS) y de una tableta. El usuario la ve desde el móvil, así que se publica como artifact.
- Mismo juego y mismo protocolo: solo cambian la disposición y la entrada. Nada de funciones solo para
  móvil.
- Horizontal como modo principal. En vertical, aviso de girar el dispositivo, salvo que la pregunta 1
  diga otra cosa.
- Navegadores: Safari de iOS y Chrome de Android recientes, además de los de escritorio. La regla 10 de
  `../AGENTS.md` se amplía con ellos al cerrar el sprint.
- Equipos modestos (sprint 38): un móvil de gama media tiene que mover el mundo y el combate sin tirones
  con el modo bajo.

## Lectura

- `sprint-54-hud-moderno.md` y su maqueta aprobada.
- `../apps/web/src/renderer/shell/AppShell.tsx` (escala y lienzo de 1280×800) y `GameLayout.tsx`.
- `../apps/web/src/renderer/world/WorldInput.ts` (clic, doble clic, ratón por encima, menú contextual).
- `../apps/web/src/renderer/shell/fullscreen.ts` y `../apps/web/index.html` (`viewport`).
- `../docs/fight-ui.md` y `../docs/qa-release.md`.

## Tareas

- **T0. Maqueta v17.** Mundo, combate, chat abierto con el teclado del sistema, una ventana (inventario)
  y el menú, en móvil horizontal y en tableta. Tabla de gestos con la acción del PC que sustituye cada uno.
- **T1. Disposición adaptable.** Detección por `pointer: coarse` y tamaño de pantalla, no por el
  navegador. En móvil, el HUD del sprint 54 con casillas de al menos 44 px CSS, la barra de hechizos en
  una fila desplazable y el menú agrupado en un solo botón. Márgenes seguros (`env(safe-area-inset-*)`)
  por la isla y las esquinas redondeadas.
- **T2. Entrada táctil del mundo (OPUS).** Toque como clic; mantener pulsado como clic derecho (menú
  contextual de actores y objetos); arrastrar con dos dedos para mover la vista y pellizcar para el
  zoom, si el mapa no cabe; doble toque sin el zoom del navegador. Lo que hoy sale al pasar el ratón
  (nombres, ficha del luchador) sale al mantener pulsado o con un primer toque.
- **T3. Apuntar en combate (OPUS).** Sin ratón por encima no hay vista previa: el primer toque en una
  celda enseña el camino o la zona del hechizo y su coste, y el segundo toque en la misma celda lo
  confirma. Tocar fuera cancela. Igual para moverse fuera de combate si la maqueta lo pide.
- **T4. Ventanas.** En móvil, las ventanas ocupan la pantalla como hojas con botón de cerrar grande. Lo
  que en el PC se arrastra (inventario, banco, intercambio, barra rápida) se hace con tocar para elegir
  y tocar el destino.
- **T5. Chat y teclado.** El panel sube con el teclado del sistema (`visualViewport`) sin tapar lo que se
  escribe; sin atajos de teclado, las acciones del chat van en botones.
- **T6. Atajos sin teclado.** Todo lo que hoy solo tiene tecla (pasar turno, abrir ventanas, cambiar de
  barra, la consola de MJ) tiene un botón o un gesto.
- **T7. Aplicación instalable.** `manifest.webmanifest` con iconos, `display: fullscreen` u
  `standalone` y orientación horizontal, para añadirla a la pantalla de inicio; pantalla completa al
  entrar al mundo donde el navegador lo permita (en iOS solo con la app instalada). Audio desbloqueado
  con el primer toque (Safari).
- **T8. Rendimiento y memoria.** Medir en un móvil real de gama media, con `apps/web/scripts/first-load.mjs`
  y los fps del modo bajo: carga inicial, memoria de texturas y fps en Astrub y en una pelea. Ajustar los
  límites del sprint 38 si hace falta.

## Comprobaciones

- `pnpm check` en verde.
- `pnpm test:ui` con proyectos de Playwright con emulación de dispositivo (un iPhone y un Pixel en
  horizontal): mundo, combate con el apuntado de dos toques, inventario y chat con teclado; capturas
  revisadas.
- Pasada a mano en un iPhone con Safari y un Android con Chrome contra el Docker: entrar, moverse,
  hablar con un PNJ, una pelea entera, abrir el inventario y equipar algo, escribir en el chat.
- Medidas de la T8 en el informe.

## Preguntas para el usuario al empezar

1. ¿Se puede jugar en vertical, o solo en horizontal con el aviso de girar?
2. ¿Hace falta que funcione en tableta además de en móvil, o basta con el móvil?
3. ¿Qué móviles hay para la pasada a mano (modelo y sistema)?
4. ¿Se ofrece instalarla como aplicación (PWA) o solo se juega en el navegador?

## Preguntas abiertas

Sin respuesta del usuario (13-nov-2026, se fue a dormir y pidió avanzar): se aplica la propuesta de cada una.

| # | Pregunta | Decisión provisional |
|---|---|---|
| 1 | Vertical | Solo horizontal, aviso de girar |
| 2 | Tableta | Sí, HUD del PC con entrada táctil |
| 3 | Móviles para la pasada a mano | Pendiente; emulación de Playwright mientras tanto |
| 4 | PWA | Sí, sin caché sin conexión |

Además (usuario, 13-nov-2026): los botones redondos naranjas pasan a cristal en todas las plataformas.
