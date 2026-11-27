# Hoja de ruta de Pippop tras la v1.0.0

## Decisión del usuario (3-nov-2026)

Pippop se queda como está: Dofus Retro tal cual, con los assets, el contenido y las mecánicas de
la `v1.0.0`. El único cambio es que pasa a jugarse **solo en el navegador**, para que entrar
cueste un enlace y que funcione en equipos modestos. El exe de Electron se retira al final.

El 4-nov-2026 el usuario añade cuatro cosas: **sin agresiones** (ni de monstruos ni entre
jugadores; el PvP queda en el Kolizeum), **telemetría y mejores logs**, **donaciones** que dan
puntos para cosméticos de la tienda (sin ventaja en el juego) y el **Kolizeum con fantasmas** con
su liga mensual, recuperados del plan anterior con las decisiones que ya tenían. **Héroes se
queda.**

Sustituye al plan del 2-nov (juego propio: limpieza de assets, compañeros con IA, continuidad
visual, combate sobre el terreno, sustitución de assets, PvP fantasma). Se descartó tras probar
la continuidad en Incarnam: con los mapas de Dofus las costuras se notan demasiado. Ese plan
sigue en el historial de git (commit `dc819261`). Ferinia sigue en paralelo y no cambia.

## Fases

| Fase | Sprint | Qué | Depende de |
|---|---|---|---|
| W1 | 35 | Pasarela WebSocket con TLS delante del login y del game, con la IP real del jugador | Nada |
| W2 | 36 | Cliente en el navegador: `WebSocketTransport`, puente web y `apps/web` | W1 |
| W3 | 37 | Assets por HTTP: nombres por hash, compresión, caché y carga bajo demanda | W2 |
| W4 | 38 | Equipos modestos: opciones gráficas, aviso de WebGL por software, segundo plano | W2 |
| W5 | 39 | Lo que cambia en el navegador: atajos, audio, pantalla completa, pruebas de interfaz | W2 |
| W6 | 40 | Sin agresiones: monstruos que no atacan solos y sin agresión entre jugadores | Nada |
| W7 | 41 | Telemetría y logs: logs JSON, errores del cliente, métricas, Grafana, retención | W1 |
| W8 | 42 | Donaciones por webhook que dan puntos para cosméticos de la tienda | W2 |
| W9 | 43 | Publicación en una web, páginas legales y retirada de Electron | W3 a W8 |
| W9 | 46 | Todo el juego en español: clases modernas, bestiario, mensajes del lang y del servidor | Nada |
| W10 | 44-45 | Kolizeum con fantasmas y liga mensual (las alas salen de la división). HECHO (6-nov-2026), diseño en `docs/pvp-fantasma.md` | W6 |
| W11 | 47-53 | Paridad completa con el Flash: toda la interfaz antes de publicar. El 47 está HECHO; 48 a 52 por temas y el 53 audita y firma | Nada |
| W12 | 54-62 | Interfaz limpia y moderna (HUD flotante sobre el mundo a pantalla completa) y después interfaz para móvil, añadidos el 11-nov-2026; del 56 al 61, fps, carga, texturas y memoria del cliente web; el 62 cierra la fase | W11 |
| W13 | 63-65 | Fallos de la primera partida del usuario (63, HECHO 24-nov-2026), rediseño moderno en cristal oscuro (64, HECHO 25-nov-2026) e interfaz Cupertino sobre el HUD B (65, PARCIAL 27-nov-2026: T0 aprobada y base de tokens, componentes, pantallas previas, raíl y ventanas en verde) | W12 |

El sprint S08 del servidor (`server/sprints/`) trae arreglos y datos de Demonis 1.14.8 y no
depende de estas fases. El S09 tradujo al español el panel de administración (HECHO, 5-nov-2026).

**Puerta de lanzamiento (decisión del usuario, 10-nov-2026).** El juego se publica cuando la
interfaz esté completa, como mínimo. El orden queda: sprints 48 a 52, cierre en el 53 con la firma
del usuario y después lo que falta del 43 (VPS) y del 42 (pago real de Ko-fi).

## Notas

**Por qué la web y no el exe.** El renderer ya es web (Pixi con WebGL) y la red pasa por la
interfaz `Transport`: el juego es el mismo. La web ahorra la instalación y la memoria del
Chromium que lleva Electron. Su punto débil son las gráficas que el navegador no admite y dibuja
por software; el sprint 38 lo detecta y avisa.

**Héroes** se queda: en el navegador son varios WebSocket, uno por héroe, con el mismo límite de 8.

## Qué es de Ankama y qué no

No hay una lista oficial de lo que no se puede tocar. Como norma general:

- **Protegido por derechos de autor:** el arte (gfx, sprites, fondos, iconos), la música
  y los sonidos, los textos, y el diseño de cada mapa como obra.
- **Protegido como marca:** nombres como Dofus, Wakfu, Ankama y, probablemente, los de
  clases, zonas y personajes conocidos.
- **No protegido en sí mismo:** las mecánicas, como el combate por turnos en rejilla, los
  PA y PM, los niveles o los oficios. Las cifras sueltas están poco protegidas, pero
  copiar la base de datos entera sí es un riesgo.
- **El código:** el servidor es una conversión mecánica a Kotlin del Java de StarLoco y
  Demonis. Una traducción sigue siendo obra derivada. No consta licencia en el
  repositorio, así que sin una reescritura propia el código tampoco es libre.

Pippop es un servidor privado y no se puede vender. Publicarlo en una web abierta expone el
arte y los textos de Ankama más que el exe: es un riesgo que el usuario valora antes de publicar
(sprint 43). Esto no es asesoramiento legal.

## Ideas por valorar

**Torre de los Viajeros (3-nov-2026).** Demonis 1.14.8 trae un modo de salas seguidas con
récords y recompensas (`feature/tower`). No se porta en el S08.
