# Sprint 52: liga mensual

**Estado:** PENDIENTE. Fase F10. **Depende de:** sprint 51.
**Ejecutor:** SONNET; OPUS para la puntuación.

## Objetivo

Temporadas mensuales de PvP fantasma con clasificación, divisiones y recompensas.

## Preguntas para el usuario al empezar

1. Divisiones (por ejemplo, bronce a leyenda) o una sola tabla.
2. Recompensas: cosméticas, títulos, objetos, moneda propia.
3. Reinicio al empezar el mes: completo o parcial.
4. Límite de ataques diarios del atacante (las defensas ya tienen tope de 5 al día, sprint 51).

## Tareas

- **T1. Puntuación Elo** (decisión del usuario), igual en vivo y contra fantasma, y divisiones, documentadas en `../../docs/pvp-fantasma.md`.
- **T2. Temporadas**: inicio y cierre automáticos, histórico por temporada, reparto de recompensas al cerrar.
- **T3. Clasificación** en el cliente: tabla general, por división y por clase; perfil de cada jugador.
- **T4. Anti abuso**: no repetir rival muchas veces seguidas, detectar cuentas que se dejan ganar.

## Comprobaciones

- Test de cierre de temporada con datos simulados: posiciones, recompensas y reinicio correctos.
- `pnpm check` y `./gradlew build detekt` en verde.
