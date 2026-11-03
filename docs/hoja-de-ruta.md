# Hoja de ruta de Pippop tras la v1.0.0

Pippop se reabre el 2-nov-2026. El objetivo deja de ser reproducir Demonis: es un juego
propio que parte de su motor y lo amplía. Demonis y Dofus Retro quedan como punto de
partida y como referencia, no como algo que haya que conservar. Ferinia sigue en paralelo.

## Decisiones del usuario (2-nov-2026)

1. **Limpieza de assets primero.** Se quita lo que no se usa y se unifican los duplicados,
   también los casi iguales (la misma pieza con una mancha distinta).
2. **Fuera el modo Héroes** y los comandos de multicuenta (`.maitre` y compañía). En su
   lugar, compañeros con IA para que el juego se pueda jugar con poca gente.
3. **Mundo continuo, nivel A:** continuidad visual. El servidor sigue organizado por mapas,
   pero cada jugador recibe también los mapas vecinos y el cliente los une. Si el
   prototipo demuestra que no compensa, se queda mapa a mapa y no pasa nada.
4. **Combate como Wakfu:** se lucha sobre el propio terreno, en una burbuja de celdas.
5. **Todos los assets se sustituyen**, aunque lleve años, y se comparten con Ferinia en
   un solo sentido: Ferinia los crea y Pippop los usa.
6. **Cambios de diseño:** quitar mapas sobrantes de Astrub, quitar las casas (housing),
   quitar el modo mercader y centralizar el comercio.
7. **Contenido propio al final:** monstruos, hechizos, PNJ, misiones y textos se
   sustituyen tras el resto, a partir de inventarios completos de cada parte.
8. **2.5D isométrico, sin cámara rotatoria ni 3D en tiempo real.** La cámara se desplaza y
   hace zoom, pero no gira. Los modelos 3D (las piezas de Ferinia) se hornean como sprites
   isométricos. Así el juego se diferencia de otros proyectos que van a un mundo 3D.
9. **Kolizeum con fantasmas:** la cola del Kolizeum busca primero un rival en vivo y, si no
   lo encuentra pronto, empareja contra el fantasma de otro jugador (una copia que lleva la
   IA). Las dos clases de pelea cuentan para una liga mensual.
10. **Ideas nuevas** se apuntan al final de este documento, en "Ideas por valorar", y se
    convierten en sprints cuando se decidan.

## Fases

Cada fase es uno o varios sprints en `client/sprints/` (y en `server/` cuando toque el
servidor, que ya se puede modificar). El orden importa: cada fase reduce el trabajo de
las siguientes.

| Fase | Sprint | Qué | Depende de |
|---|---|---|---|
| F1 | 35 | Limpieza de assets: informe de uso, duplicados exactos y casi iguales, el pipeline exporta solo lo usado | Nada |
| F2 | 36-37 | Fuera Héroes y multicuenta; compañeros con IA llevados por el servidor | Nada |
| F3 | 38 | Prototipo de continuidad visual en una zona exterior de Astrub; se miden las costuras y se decide si seguir | F1 |
| F4 | 39-41 | Continuidad visual completa: regiones cocidas en el cliente y suscripción a los mapas vecinos en el servidor | F3 aprobada |
| F5 | 42-43 | Combate tipo Wakfu dentro de un mapa: burbuja sobre el terreno, colocación generada, el resto del mapa sigue vivo | F4, o F3 si F4 se descarta |
| F6 | 44-45 | Diseño: fuera casas y modo mercader, comercio centralizado, recorte de mapas | F2 |
| F7 | 46-48 | Sustitución de assets por ID, puente con el kit de Ferinia y editor o verificador de mapas | F1 |
| F8 | 49 | Inventarios de contenido (monstruos, hechizos, PNJ, misiones, objetos, nombres, textos) y migración a contenido propio | F7 |
| F9 | 50 | Mejoras visuales en 2.5D: luz, clima, vida en el decorado, profundidad | F4, o F3 si F4 se descarta |
| F10 | 51-52 | PvP fantasma y liga mensual | F2 (compañeros) y F5 |

F2 y F6 no dependen del mundo continuo y se pueden intercalar. F10 puede ir antes que F7 y F8.

## Notas por fase

**F1.** La primera medición (2-nov-2026, sobre el dump 1.43.7) da estas cifras:

- gfx de suelo: 947 exportados, 633 usados por los mapas.
- gfx de objeto: 6.351 exportados, 4.487 usados.
- Sprites: 1.205 exportados, 801 referenciados por monstruos, PNJ, clases y morfologías.
- Mapas: unos 4.200 ficheros sobrantes en `assets-out/maps`.
- 36 gfx que usan los mapas y no se exportan. Hay que revisarlos.

Faltan las fuentes que no salen del `mapData` ni de esas tablas: el lang, el código y los
objetos interactivos.

**F2.** La IA de los compañeros vive en el servidor y reutiliza la de invocaciones y
monstruos (`server/game/src/fight/ia/`). El cliente solo controla a un personaje. Se borra
el `SessionHost` de 8 conexiones, `packages/game-core/src/heroes/` y
`server/game/src/feature/heroes/`.

**F3.** El riesgo conocido es que los bordes de los mapas de Dofus no se dibujaron para
encajar al píxel. Además, hay mapas interiores que comparten coordenadas con los
exteriores. El prototipo sale con una medida de costuras y una recomendación.

**F5.** Hoy el combate usa una copia del mapa y celdas fijas (`places`); 255 mapas no
tienen y no admiten combate. La burbuja se genera sobre el terreno. Si una burbuja queda
entre dos mapas, se recorta al mapa del encuentro hasta que exista algo más.

**F7.** El kit de Ferinia ya relaciona cada pieza con los gfx de Demonis que sustituye
(campo `ref` de `kit.json`, con desplazamiento `^x,y,z`), y sus borradores traducen mapas
de Demonis a piezas propias. Pippop puede usar esa relación para hornear las piezas 3D
como sprites isométricos con el ángulo de Dofus. El editor de mapas está por decidir:
Godot, el editor de Ferinia o un modo editor dentro del propio cliente (reutiliza el
render exacto del juego). En cualquier caso, con comprobaciones automáticas de costuras,
celdas inalcanzables y decorados sueltos, y revisión mapa a mapa.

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

Hasta que F7 y F8 terminen y el núcleo se reescriba, Pippop sigue siendo un servidor
privado y no se puede vender. Esto no es asesoramiento legal.

## Ideas por valorar

**Web primero y Steam si engancha (3-nov-2026).** Publicar primero una versión que se
juegue en el navegador y, si retiene jugadores, empaquetar la misma base para Steam. La
pila lo permite: el renderer ya es web (React y PixiJS) y la red pasa por la interfaz
`Transport`. Haría falta:

- Un `WebSocketTransport` en el cliente y una pasarela WebSocket con TLS delante del login
  y del game, que hoy son TCP puro con MINA. La pasarela debe pasar la IP real del jugador:
  si no, el `PacketFilter` ve a todos con la IP de la pasarela y los banea a la vez.
- Una variante del `window.dc` del preload para el navegador (versión, rutas, sin
  actualizador) y una build de Vite sin Electron.
- Servir los 2,5 GB de `assets-out` por HTTP con caché y carga bajo demanda. Tras F1 la
  cifra baja bastante.
- Para Steam, la build de Electron que ya existe más Steamworks (logros, nube, overlay).

Bloqueo: mientras queden assets, textos o mapas de Ankama (F7 y F8), una versión web
pública es un servidor privado expuesto y no sirve para medir el gancho de un juego propio.
La web pública va después de F7 y F8; antes solo como prueba cerrada.
