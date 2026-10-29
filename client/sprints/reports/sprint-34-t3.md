# Sprint 34, T3: botón, ajuste y atajo del modo táctico

Fecha: 29-oct-2026. Ejecutor: `s34_t3` (Sonnet). Estado: HECHO (sin la integración con el render, que es de T1/T2).

## Qué se hizo

- Botón: entrada «Modo táctico» (casilla) en `apps/desktop/src/renderer/fight/FightOptionsButton.tsx`, entre «Modo criaturas» y «Resultado compacto». Texto en `fight.options.tactic` (es y fr).
- Ajuste: `combat.colorfulTactic` (booleano, defecto `false`) en `packages/game-core/src/settings/schema.ts` (valores y validación). Fila «Táctico en color» en Opciones > Combate (`OptionsWindow.tsx`, clave `options.row.combat.colorfulTactic`, es y fr).
- Atajo: acción `toggleTactic` en `packages/game-core/src/shortcuts/registry.ts` (categoría `fight`, contexto `world`, `fightOnly`, sin tecla por defecto, sin `flashId`). Etiqueta `options.shortcuts.action.toggleTactic`. Su manejador lo registra `FightOptionsButton` y solo actúa en pelea.
- Estado: `apps/desktop/src/renderer/fight/tacticStore.ts`, almacén por sesión (`isTacticMode`, `setTacticMode`, `toggleTacticMode`, `resetTacticMode`, `subscribeTacticMode`, hook `useTacticMode`). `FightOptionsButton` lo limpia en cuanto la sesión activa no está en pelea, así que cada pelea empieza con el mapa normal.
- Enganche: `apps/desktop/src/renderer/fight/tacticView.ts` con la interfaz `TacticViewTarget { setTacticMode(on, colorful) }` y el stub `applyTacticMode(view, sessionId, colorful)`.
- Tests: `tacticStore.test.ts` (3), caso nuevo en `panels.test.tsx` (la entrada alterna el modo y el fin de pelea lo apaga), `parse.test.ts` (ajuste), `registry.test.ts` (`toggleTactic` sin tecla) y la lista de filas de `OptionsWindow.test.tsx` actualizada con `colorfulTactic`.

## Comandos ejecutados

```
pnpm exec biome check --write .   # 2 ficheros formateados
pnpm check                        # 462 ficheros, 3742 tests, verde
pnpm exec vitest run packages/ui/test/options apps/desktop/test/renderer/fight packages/game-core/test/settings packages/game-core/test/shortcuts   # 67 tests verdes
```

En la primera pasada de `pnpm check` fallaron 4 ficheros: `OptionsWindow.test.tsx` (la lista de filas de Combate, esperado: se actualizó) y 3 por tiempo de espera de la máquina cargada (por ejemplo `AchievementsWindow`). La segunda pasada completa quedó en verde.

## Desviaciones y decisiones

- El sprint llama al ajuste `fight.colorfulTactic`; el esquema de ajustes no tiene sección `fight` (sprint 30 la migró a `combat`), así que es `combat.colorfulTactic`.
- Pregunta 2 (recordar el modo entre peleas): el encargo pide volver al mapa normal al acabar la pelea, así que no se guarda como ajuste por personaje; el estado es por sesión y se descarta al salir de la pelea. Es una opción conservadora; si se quiere recordar, basta un ajuste `combat.tacticRemember` que ponga el estado al empezar la pelea. Impacto bajo, anotado aquí.
- Pregunta 1: sin tecla por defecto, como estaba previsto.
- El e2e de pelea con el modo activado y desactivado (check nombrado) no se ha hecho: no hay Docker y depende del render de T1/T2.
- `fr.json`: textos en francés añadidos por coherencia con el resto de claves.

## Dudas

- Ninguna bloqueante. Falta decidir si el e2e de pelea se escribe en la integración final.

## Para las tareas siguientes

- Leer el estado: `useTacticMode(sessionId)` o `isTacticMode(sessionId)` de `fight/tacticStore.ts`; suscribirse con `subscribeTacticMode(listener)` (útil para llamar a la vista fuera de React).
- Colorido: `useSettings().combat.colorfulTactic`.
- Llamar a la vista: implementar `TacticViewTarget` con `WorldView.setTacticMode(on, colorful)` y llamar a `applyTacticMode(view, sessionId, colorful)` desde `WorldHost` al cambiar `tacticStore`, `combat.colorfulTactic`, la sesión activa o al acabar la pelea (entonces `isTacticMode` ya es `false`). Hoy nadie lo llama en producción.
- Al cambiar de héroe activo hay que reaplicar con el estado de la nueva sesión.
