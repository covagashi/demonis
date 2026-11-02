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

## Preguntas para el usuario al empezar

1. Cuánto se espera un rival en vivo antes de pasar a un fantasma (propuesta: 30 segundos) y si el
   jugador puede elegir "solo en vivo" o "solo fantasma".
2. Si una pelea contra un fantasma da los mismos puntos que una en vivo (propuesta: algo menos).
3. Qué pasa con las agresiones y los alineamientos fuera del Kolizeum: se quedan, se quitan o pasan a ser solo amistosos.
4. Si el defensor configura su fantasma (perfil de IA: agresivo, defensivo, a distancia; hechizos prioritarios).
5. Combates 1 contra 1 o también equipos de fantasmas (personaje y compañeros).
6. Si el defensor gana o pierde puntos cuando le atacan estando desconectado.

## Tareas

- **T1. Diseño** en `../../docs/pvp-fantasma.md`.
- **T2. Instantánea del fantasma**: se guarda al cambiar equipo o hechizos, con versión, para que el
  combate sea reproducible y no dependa del estado actual del defensor.
- **T3. IA de fantasma** a partir de la de compañeros, con los perfiles de T1 y uso de todos los
  hechizos del personaje.
- **T4. Cola combinada**: el Kolizeum actual pasa a buscar primero un rival en vivo y, al agotar
  la espera, un fantasma, por nivel y puntuación. Si hay equipos, los huecos se rellenan con fantasmas.
- **T5. Registro de combates**: el defensor ve al conectarse quién le atacó y el resultado, con repetición.

## Comprobaciones

- Tests de la instantánea (misma instantánea, mismo combate con la misma semilla).
- e2e: con un solo jugador en la cola, la pelea empieza contra un fantasma al acabar la espera y
  el resultado llega también al dueño del fantasma.
- e2e: con dos jugadores en la cola a la vez, pelean en vivo.
- `pnpm check` y `./gradlew build detekt` en verde.
