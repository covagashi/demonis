# Sprint 51: PvP fantasma

**Estado:** PENDIENTE. Fase F10. **Depende de:** sprint 37 (IA de compañeros) y 43 (combate sobre el terreno).
**Ejecutor:** OPUS para el diseño y la IA; SONNET para protocolo, UI y tests.

## Objetivo

PvP sin que el rival esté conectado: se lucha contra el fantasma de otro jugador, una copia de su
personaje (nivel, características, equipo y hechizos) que lleva la IA.

## Lectura

- `../../docs/companeros.md` y la IA de compañeros del sprint 37.
- `../../server/game/src/fight/arena/FightManager.kt` y el comando `kolizeum` de
  `../../server/game/src/command/CommandPlayer.kt` (PvP en vivo actual).

## Preguntas para el usuario al empezar

1. Si el PvP en vivo (Kolizeum, agresiones, alineamientos) se queda, se quita o queda solo como amistoso.
2. Si el defensor configura su fantasma (perfil de IA: agresivo, defensivo, a distancia; hechizos prioritarios).
3. Combates 1 contra 1 o también equipos de fantasmas (personaje y compañeros).
4. Si el defensor gana o pierde puntos cuando le atacan estando desconectado.

## Tareas

- **T1. Diseño** en `../../docs/pvp-fantasma.md`.
- **T2. Instantánea del fantasma**: se guarda al cambiar equipo o hechizos, con versión, para que el
  combate sea reproducible y no dependa del estado actual del defensor.
- **T3. IA de fantasma** a partir de la de compañeros, con los perfiles de T1 y uso de todos los
  hechizos del personaje.
- **T4. Emparejamiento** por nivel y puntuación; lista de rivales con su fantasma visible.
- **T5. Registro de combates**: el defensor ve al conectarse quién le atacó y el resultado, con repetición.

## Comprobaciones

- Tests de la instantánea (misma instantánea, mismo combate con la misma semilla).
- e2e: un personaje ataca el fantasma de otro que está desconectado y el resultado llega a los dos.
- `pnpm check` y `./gradlew build detekt` en verde.
