# Sprints del cliente

El 3-nov-2026 el usuario decide que Pippop se queda como está (Dofus Retro tal cual) y pasa a
jugarse solo en el navegador; el 4-nov añade sin agresiones, telemetría, donaciones y el Kolizeum
con fantasmas. El plan está en `../../docs/hoja-de-ruta.md`. Los sprints 00 a 34 siguen en el
historial de git, en el commit `88e2ac72` y anteriores; los 35 a 53 del plan del 2-nov (juego
propio) se borraron sin empezar y están en el commit `dc819261`. Los documentos de `docs/` que
citan `sprints/...` se refieren a esas versiones.

| Sprint | Fase | Estado |
|---|---|---|
| [35](sprint-35-pasarela-websocket.md) Pasarela WebSocket | W1 | HECHO |
| [36](sprint-36-cliente-web.md) Cliente en el navegador | W2 | HECHO |
| [37](sprint-37-assets-http.md) Assets por HTTP | W3 | HECHO |
| [38](sprint-38-equipos-modestos.md) Equipos modestos | W4 | HECHO |
| [39](sprint-39-paridad-navegador.md) Lo que cambia en el navegador | W5 | HECHO |
| [40](sprint-40-sin-agresiones.md) Sin agresiones | W6 | HECHO |
| [41](sprint-41-telemetria-logs.md) Telemetría y logs | W7 | HECHO |
| [42](sprint-42-donaciones.md) Donaciones | W8 | PARCIAL (falta el pago real de Ko-fi) |
| [43](sprint-43-publicacion-web.md) Publicación y retirada de Electron | W9 | PARCIAL (falta la VPS) |
| [44](sprint-44-pvp-fantasma.md) Kolizeum con fantasmas | W10 | HECHO (6-nov) |
| [45](sprint-45-liga-mensual.md) Liga mensual | W10 | HECHO (6-nov) |
| [46](sprint-46-textos-espanol.md) Todo el juego en español | W9 | HECHO (5-nov) |
| [47](sprint-47-paridad-completa.md) Paridad completa con el Flash | W11 | HECHO (10-nov; el resto, en 48 a 53) |
| [48](sprint-48-comercio-oficios.md) Comercio y oficios | W11 | HECHO (10-nov) |
| [49](sprint-49-gremio-casas-monturas.md) Gremio, casas y monturas | W11 | HECHO (10-nov) |
| [50](sprint-50-combate.md) Combate | W11 | HECHO (10-nov) |
| [51](sprint-51-hud-chat.md) HUD y chat | W11 | HECHO (10-nov) |
| [52](sprint-52-mundo-contenido.md) Mundo y contenido | W11 | HECHO (11-nov) |
| [53](sprint-53-cierre-paridad.md) Cierre de la paridad y puerta de lanzamiento | W11 | HECHO (11-nov, firmado) |
| [54](sprint-54-hud-moderno.md) Interfaz limpia y moderna | W12 | PARCIAL (bot, fps y Firefox hechos en el 54, 56 y 57; falta Safari a mano en un Mac) |
| [55](sprint-55-ui-movil.md) Interfaz para móvil | W12 | PARCIAL (13-nov; falta la pasada a mano en iPhone y Android; [55b](sprint-55b-continuacion.md) HECHO) |
| [56](sprint-56-fps-combate.md) Fps del combate en el modo bajo | W12 | HECHO (14-nov; mundo a 58 fps con freno x4, x6 y en 2 núcleos; modo bajo con tope 60) |
| [57](sprint-57-carga-navegadores.md) Visita en caliente, carga de sprites y Firefox y WebKit | W12 | HECHO (14-nov; metas de sprites en un worker, tres motores en verde) |
| [58](sprint-58-subida-texturas.md) Subida de texturas al entrar al mundo | W12 | HECHO (15-nov; páginas como bytes desde workers, subida de 5 a 7 veces más rápida) |
| [59](sprint-59-montaje-hud.md) Entrada al mundo sin tareas largas | W12 | HECHO (15-nov; páginas a la GPU al llegar; HUD diferido descartado) |
| [60](sprint-60-sin-aceleracion.md) Equipos sin aceleración gráfica | W12 | HECHO (15-nov; nivel bajo al momento con WebGL por software) |
| [61](sprint-61-memoria-workers.md) Memoria de los workers de páginas | W12 | HECHO (15-nov; grupo cerrado sin trabajo, unos 80 MB menos) |
| [62](sprint-62-cierre-w12.md) Cierre de la fase W12 | W12 | HECHO (20-nov; limpieza, documentos, verificación completa y los 26 e2e del bot en verde seguidos) |
| [63](sprint-63-fallos-prueba-usuario.md) Fallos de la primera prueba del usuario | W13 | HECHO (24-nov; los 15 fallos de interfaz y el de los avisos automáticos del servidor resueltos) |
| [64](sprint-64-ui-moderna.md) Rediseño moderno integral de pantallas, ventanas y componentes | W13 | HECHO (25-nov; paleta oscura en cristal translúcido, pantallas previas, ventanas y componentes base en verde) |
| [65](sprint-65-cupertino.md) Interfaz Cupertino sobre el HUD de la dirección B | W13 | PARCIAL (27-nov; T0 aprobada, tokens, Lucide, componentes base, pantallas previas, `TopRail`, retrato 72, islas de `QuickBar`, `QuickItemsButton`, `Window` Cupertino, interruptores de Opciones y `Toast` en verde; faltan `ChatInputBar`, capturas `test:ui`, retirada de alias del 64 y medidas de T10) |

Orden: 35 y 36; después 37 a 42 en cualquier orden (el 40 no depende de nada y el 41 solo del
35); el 46 (añadido el 5-nov) conviene antes de abrir; el 43 publica; el 44 y el 45 llegan tras abrir. Desde el 10-nov-2026 el
lanzamiento espera a que la interfaz esté completa: 48 a 52 en cualquier orden, el 53 los cierra y
solo entonces se terminan el 43 (VPS) y el 42 (pago real de Ko-fi). Cada sprint se puede abrir en una sesión
limpia: trae su lista de lectura y sus comprobaciones.
