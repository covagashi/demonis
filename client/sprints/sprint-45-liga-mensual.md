# Sprint 45: liga mensual

**Estado:** HECHO (6-nov-2026, informe en `reports/sprint-45.md`). Fase W10. **Depende de:** sprint 44.
**Ejecutor:** SONNET; OPUS para la puntuación.

## Objetivo

Temporadas mensuales del Kolizeum (en vivo y contra fantasma) con clasificación, divisiones y
recompensas. El rango de las alas pasa a salir de la división (decisión del usuario, 2-nov-2026).

## Preguntas para el usuario al empezar

1. Divisiones (por ejemplo, de bronce a leyenda) o una sola tabla.
2. Recompensas: cosméticas, títulos, objetos o puntos de tienda.
3. Reinicio al empezar el mes: completo o parcial.
4. Límite de ataques diarios del atacante (las defensas ya tienen tope de 5 al día).

## Lectura

- `../../docs/pvp-fantasma.md` (del sprint 44).
- `../../server/game/src/client/PlayerAlignment.kt` (alas y honor, congelados en el sprint 40).

## Tareas

- **T1. Puntuación Elo** y divisiones, documentadas en `../../docs/pvp-fantasma.md`.
- **T2. Temporadas**: inicio y cierre automáticos, histórico por temporada y reparto de recompensas.
- **T3. Alas** según la división de la temporada en curso.
- **T4. Clasificación** en el cliente: general, por división y por clase, con el perfil de cada jugador.
- **T5. Anti abuso**: no repetir rival muchas veces seguidas y detectar cuentas que se dejan ganar
  (se apoya en los logs del sprint 41).

## Comprobaciones

- Test de cierre de temporada con datos simulados: posiciones, recompensas y reinicio correctos.
- `pnpm check` y `./gradlew build detekt` en verde.
