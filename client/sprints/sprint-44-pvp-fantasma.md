# Sprint 44: Kolizeum con fantasmas

**Estado:** HECHO (6-nov-2026, informe en `reports/sprint-44.md`). Fase W10. **Depende de:** sprint 40 (sin agresiones).
**Ejecutor:** OPUS para el diseño y la IA; SONNET para protocolo, UI y tests.

## Objetivo

PvP que funcione con poca gente. Un fantasma es una copia de otro jugador (nivel,
características, equipo y hechizos) que lleva la IA. El jugador entra en la cola del Kolizeum: si
aparece un rival en vivo de nivel y puntuación parecidos, pelean en vivo; si no aparece pronto,
pelea contra el fantasma del rival adecuado más cercano. Las dos peleas cuentan para la liga del
sprint 45.

## Decisiones del usuario (2-nov-2026, se mantienen)

1. **Elo para todo**, en vivo o contra fantasma, con los mismos puntos.
2. **El fantasma lleva todo** lo del personaje: hechizos, equipo, características y la
   configuración de IA que elija su dueño.
3. **El dueño pierde puntos** aunque esté desconectado, para que vuelva a jugar.
4. No hay opción "solo fantasma": la cola busca siempre primero en vivo.
5. Cada fantasma defiende como mucho 5 veces al día.
6. Si los jugadores ganan a los fantasmas mucho más de la mitad de las veces, se mejora la IA, no se
   tocan los puntos.

## Preguntas para el usuario al empezar

1. Cuánto se espera a un rival en vivo antes de pasar a un fantasma (propuesta: 30 segundos).
2. Combates 1 contra 1 o también por equipos (con Héroes, los huecos se podrían llenar con
   fantasmas).

## Lectura

- `../../server/game/src/fight/ia/` (IA de monstruos e invocaciones, base de la del fantasma).
- `../../server/game/src/fight/arena/` y `GameMap.newKolizeum` (Kolizeum actual, `TeamMatch`).
- El comando `kolizeum` de `../../server/game/src/command/CommandPlayer.kt`.

## Tareas

- **T1. Diseño** en `../../docs/pvp-fantasma.md`, con las decisiones de arriba.
- **T2. Instantánea del fantasma**: se guarda al cambiar equipo o hechizos, con versión, para que el
  combate sea reproducible y no dependa del estado actual del defensor.
- **T3. IA de fantasma** a partir de la de `fight/ia`, con el perfil que elija el dueño (agresivo,
  defensivo, a distancia; hechizos prioritarios) y uso de todos los hechizos del personaje.
- **T4. Cola combinada**: el Kolizeum busca primero en vivo y, al agotar la espera, un fantasma, por
  nivel y puntuación.
- **T5. Registro de combates**: el defensor ve al conectarse quién le atacó y el resultado.
- **T6. Cliente**: panel del Kolizeum con la cola, el aviso de "rival fantasma" y la configuración
  de la IA del propio fantasma.

## Comprobaciones

- Tests de la instantánea (misma instantánea y misma semilla, mismo combate).
- Bot: con un solo jugador en la cola, la pelea empieza contra un fantasma al acabar la espera y el
  resultado llega también al dueño. Con dos a la vez, pelean en vivo.
- `pnpm check` y `./gradlew build detekt` en verde.
