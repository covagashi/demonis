# Sprint 51: Kolizeum con fantasmas

**Estado:** PENDIENTE. Fase F10. **Depende de:** sprint 37 (IA de compañeros) y 43 (combate sobre el terreno).
**Ejecutor:** OPUS para el diseño y la IA; SONNET para protocolo, UI y tests.

## Objetivo

PvP que funcione con poca gente, combinando el Kolizeum con fantasmas (decisión del usuario,
2-nov-2026). Un fantasma es una copia de otro jugador (nivel, características, equipo y
hechizos) que lleva la IA.

Funcionamiento: el jugador entra en la cola del Kolizeum. Si aparece un rival en vivo de nivel
y puntuación parecidos, pelean en vivo. Si no aparece en un tiempo corto, se le empareja contra
el fantasma del rival adecuado más cercano. Los dos tipos de pelea cuentan para la liga del sprint 52.

## Lectura

- `../../docs/companeros.md` y la IA de compañeros del sprint 37.
- `../../server/game/src/fight/arena/FightManager.kt` y el comando `kolizeum` de
  `../../server/game/src/command/CommandPlayer.kt` (PvP en vivo actual).

## Decisiones del usuario (2-nov-2026)

1. **Elo para todo**, en vivo o contra fantasma, y **los mismos puntos** en los dos casos.
2. **Fuera las agresiones** fuera del Kolizeum. Los alineamientos y sus alas se quedan.
3. **El fantasma lleva todo** lo del personaje: hechizos, equipo, características y la
   configuración de IA que elija su dueño.
4. **El dueño pierde puntos** aunque esté desconectado, para que vuelva a jugar.

Ajustes aprobados por el usuario el mismo día:

- No hay opción "solo fantasma": la cola siempre busca primero en vivo. Si se pudiera elegir,
  la gente iría a por la IA, que es más fácil, y con los mismos puntos inflaría la liga.
- Cada fantasma defiende como mucho 5 veces al día. Así nadie pierde la temporada entera por
  estar fuera unos días.
- Si los jugadores ganan a los fantasmas mucho más de la mitad de las veces, se mejora la IA,
  no se tocan los puntos.
- El rango de las alas, que antes salía del honor de las agresiones, pasa a salir de la
  división de la liga.

Preguntas que quedan:

1. Cuánto se espera a un rival en vivo antes de pasar a un fantasma (propuesta: 30 segundos).
2. Combates 1 contra 1 o también por equipos.

## Tareas

- **T1. Diseño** en `../../docs/pvp-fantasma.md`, con las decisiones de arriba.
- **T1b. Fuera agresiones**: se quitan las agresiones entre jugadores fuera del Kolizeum; el rango
  de las alas pasa a depender de la división de la liga.
- **T2. Instantánea del fantasma**: se guarda al cambiar equipo o hechizos, con versión, para que el
  combate sea reproducible y no dependa del estado actual del defensor.
- **T3. IA de fantasma** a partir de la de compañeros, con el perfil que elija el dueño
  (agresivo, defensivo, a distancia; hechizos prioritarios) y uso de todos los hechizos del personaje.
- **T4. Cola combinada**: el Kolizeum actual pasa a buscar primero un rival en vivo y, al agotar
  la espera, un fantasma, por nivel y puntuación. Si hay equipos, los huecos se rellenan con fantasmas.
- **T5. Registro de combates**: el defensor ve al conectarse quién le atacó y el resultado, con repetición.

## Comprobaciones

- Tests de la instantánea (misma instantánea, mismo combate con la misma semilla).
- e2e: con un solo jugador en la cola, la pelea empieza contra un fantasma al acabar la espera y
  el resultado llega también al dueño del fantasma.
- e2e: con dos jugadores en la cola a la vez, pelean en vivo.
- `pnpm check` y `./gradlew build detekt` en verde.
