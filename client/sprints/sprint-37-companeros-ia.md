# Sprint 37: compañeros con IA

**Estado:** PENDIENTE. Fase F2. **Depende de:** sprint 36.
**Ejecutor:** OPUS para el diseño y la IA; SONNET para protocolo, UI y tests.

## Objetivo

Que un jugador solo pueda hacer contenido de grupo con 1 o 2 compañeros que lleva el servidor.

## Lectura

- `../../server/game/src/fight/ia/` (`IAHandler.kt` y las clases `IAxx` de `ia/type`).
- `../../server/game/src/fight/Fight.kt`, `Fighter.kt`, `FightPlacement.kt`.
- `../docs/fight.md` (contratos de pelea del cliente).

## Preguntas para el usuario al empezar

1. Cuántos compañeros a la vez (propuesta: 2) y si cuentan para el tamaño máximo del grupo.
2. Cómo se consiguen: fijos desde el principio, por misión, o comprables.
3. Si suben de nivel con el jugador o tienen nivel propio.
4. Si se ven fuera de combate siguiendo al jugador o solo aparecen en la pelea.

## Tareas

- **T1. Diseño** en `../../docs/companeros.md`: roles (tanque, curandero, daño), hechizos, cómo escalan,
  qué botín y XP se llevan, y respuestas a las preguntas.
- **T2. Servidor.** Entidad compañero que entra en la pelea como luchador del equipo del jugador y
  actúa con una IA por rol, reutilizando la de invocaciones. Persistencia por personaje.
- **T3. Protocolo y cliente.** Paquetes para listar, activar y configurar compañeros; panel de
  compañeros en la UI; en pelea se ven como aliados no controlables.
- **T4. Seguimiento fuera de combate** si el usuario lo quiere (T1).

## Comprobaciones

- Tests de la IA por rol en el servidor: el curandero cura al aliado con menos PV, el tanque se
  pone delante, nadie se queda parado si tiene PA.
- e2e: un personaje con dos compañeros gana una pelea contra un grupo que solo no podría.
- `pnpm check` y `./gradlew build detekt` en verde.
