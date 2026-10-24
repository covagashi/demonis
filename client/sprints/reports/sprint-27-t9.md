# Sprint 27, T9: e2e de logros contra Demonis

Estado: HECHO. Ejecutor: `s27_t9` (SONNET). Fecha: 24-oct-2026.

## Qué se hizo

- `tools/bot/e2e/sprint27-achievements.e2e.ts`, test `sprint27 achievements flow`, con `dctest1`/Dcuno y solo
  intenciones de `@dc/game-core` (todas pasan por la cola de comandos de T2):
  1. `achievementsOpen` y espera `demonis.achievementList` con `categories[0].name === "Síntesis"` (el sprint decía
     `Synthèse`; el game Kotlin manda `Síntesis`, ver informe de T1), página 0 y entre 1 y 7 entradas.
  2. `achievementsList { page:0, category:1, filter:0 }` y espera `category === 1`.
  3. `achievementDetail { id:3 }` y espera `demonis.achievementDetail` con `id === 3` y nombre `Débutant`.
  4. `achievementRewards` y espera `demonis.achievementRewards`.
  5. Si hay entradas, `achievementClaim` de la primera y espera un `cs` con «Recompensa de logro reclamada.» y después la
     lista de la vista pedida (categoría 1, reencolada por la intención). Si no hay, `achievementClaim { id:3 }` y espera
     «Esta recompensa ya ha sido reclamada.» (texto real de `server/game/src/feature/achievements/AchievementRuntime.kt:241`;
     el sprint decía «déjà récupérée»).
  6. En el registro de líneas del bot: todos los `BM*|` salientes de la sesión separados por al menos 550 ms y ningún `M10`
     entrante.
  7. Al final, `closeTeam` (que hace `resetCharacter`) y `restoreWorld` con la foto previa; `worldChanged` = false.
- Docker levantado desde el árbol principal (`server/`, `docker compose up -d`) y parado al terminar (`docker compose stop`).
  El game no murió.

## Logro reclamado (irreversible)

`ZHA|R` traía 10 entradas. Se reclamó la primera: **id 4 (`Novice`)**. Con el id 3 de T1, Dcuno lleva reclamados el 3 y el 4.
`restoreWorld` no cubre las tablas de logros (no están en `worldSnapshot.ts`), así que el reclamo queda en la base. Cada
nueva ejecución reclamará la siguiente pendiente; cuando no quede ninguna, el test pasa a la rama de «ya reclamada».

## Salida del e2e

```
pnpm test:e2e sprint27

sprint27: reclamado id 4 (Novice), irreversible; pendientes antes 10
sprint27: 6 BM*|; separaciones (ms) [553,553,551,552,551]; líneas ["BM*|.succes|","BM*|.succes 0 1 0|","BM*|.succes voir 3|","BM*|.succes recompenses|","BM*|.succes recuperer 4|","BM*|.succes 0 1 0|"]
restoreWorld: Dcuno cambió; paro demonis-game
restoreWorld: restaurado en 19.1 s
sprint27: restauración cambió=true 19060 ms

 ✓ |e2e| tools/bot/e2e/sprint27-achievements.e2e.ts (1 test) 39259ms
   ✓ sprint27 > sprint27 achievements flow  39258ms

 Test Files  1 passed (1)
      Tests  1 passed (1)
```

La separación mínima entre dos `BM*|` fue de 551 ms (regla de 550 ms de la cola). El último `BM*|.succes 0 1 0|` es la
vista actual que `achievementClaim` reencola tras `recuperer`.

## Otras comprobaciones

```
pnpm check    # biome, tsc, dependency-cruiser, knip y vitest: 343 ficheros, 2873 tests en verde
```

## Arreglos del núcleo

Ninguno: el e2e no encontró fallos en parsers, intenciones ni cola.

## Pendiente

- Nada de T9. Si se quiere que el e2e no consuma recompensas, haría falta añadir las tablas de logros a `worldSnapshot.ts`.
