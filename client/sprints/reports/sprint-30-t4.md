# Sprint 30, T4: registro, teclas y despachador de atajos

Fecha: 27-oct-2026. Ejecutor: `s30_t4` (Sonnet). Estado: HECHO.

## Qué se hizo

- `packages/game-core/src/shortcuts/`: `registry.ts` (64 acciones como datos, `SHORTCUT_ACTIONS` inmutable y `DEFAULT_SHORTCUTS`), `keys.ts` (`KeyLike`,
  `canonicalKey`, `formatBinding` con `LayoutMap`), `match.ts` (`eventToBinding`, `matchBinding`, `sameBinding`, `resolveAction`), `validate.ts`
  (`validateBindings`) e `index.ts`. Exportado desde `packages/game-core/src/index.ts`.
- `packages/ui/src/shortcuts/useShortcut.ts` (`useShortcut`, `registerShortcutHandler`, `getShortcutHandler`), exportado desde `@dc/ui`.
- `apps/desktop/src/renderer/shortcuts/ShortcutDispatcher.ts`: `attachShortcutDispatcher({ getShortcuts, getContext, target? })`, con `keydown` en burbuja, `keyup`
  para las acciones de «mantener» y `blur` que las suelta. Aún no está montado en la app: lo hará T3/T7 con el almacén de ajustes.
- `docs/CONTRACTS.md`: «Ampliaciones (sprint 30, T4: atajos)» en C4 y en C8.
- Tests: `packages/game-core/test/shortcuts/{keys,match,validate,registry}.test.ts`, `apps/desktop/test/shortcuts/ShortcutDispatcher.test.ts`,
  `packages/ui/test/shortcuts/useShortcut.test.tsx`. Los diez checks nombrados existen con su nombre exacto.

## Test primero (salida en rojo)

Con los tests escritos y sin implementación:

```
 Test Files  6 failed (6)
      Tests  24 failed (24)
 FAIL  |game-core| test/shortcuts/keys.test.ts > canonicalKey > canonicalKey: KeyQ with key a gives A
 FAIL  |game-core| test/shortcuts/keys.test.ts > canonicalKey > canonicalKey: Digit1 on AZERTY stays Digit1
 FAIL  |game-core| test/shortcuts/match.test.ts > matchBinding > matchBinding: requires exact modifiers
 FAIL  |game-core| test/shortcuts/match.test.ts > resolveAction > resolveAction: chat context wins over world
 FAIL  |game-core| test/shortcuts/match.test.ts > resolveAction > resolveAction: typing blocks letters but not F1
 FAIL  |game-core| test/shortcuts/validate.test.ts > validateBindings > validateBindings: detects clash with heroes Alt+2
 FAIL  |game-core| test/shortcuts/validate.test.ts > validateBindings > validateBindings: Alt+H reserved
 FAIL  |game-core| test/shortcuts/validate.test.ts > validateBindings > validateBindings: fixed action cannot be emptied
 FAIL  |game-core| test/shortcuts/registry.test.ts > registry > registry defaults match lang SSK layout 3
 FAIL  |desktop| test/shortcuts/ShortcutDispatcher.test.ts  (Failed to resolve import ".../ShortcutDispatcher")
 FAIL  |ui| test/shortcuts/useShortcut.test.tsx > useShortcut > registers on mount, calls the latest handler and unregisters on unmount
TypeError: (0 , canonicalKey) is not a function / (0 , resolveAction) is not a function / (0 , validateBindings) is not a function / SHORTCUT_ACTIONS is not iterable
```

(El check `dispatcher: hold action gets keyup` cayó con el resto del fichero por falta del módulo.) Tras implementar, la primera pasada dejó dos fallos de mis
propios tests (el `Space` alternativo de `passTurn` no está en el lang; `Ctrl+Digit2` choca con `quickSlot12`, no con Héroes), corregidos en los tests y no en el código.

## Comandos y salida

- `pnpm exec vitest run packages/game-core/test/shortcuts apps/desktop/test/shortcuts packages/ui/test/shortcuts`: 6 ficheros, todo en verde.
- `pnpm check` desde `client`: biome, tsc, depcruise, knip y vitest en verde (395 ficheros, 3326 tests).

## Desviaciones y decisiones

- El tipo del registro se llama `ShortcutDef`, no `ShortcutAction`, porque `ShortcutAction` ya existe en `@dc/game-core` (atajos de Héroes, sprint 19).
- `quickSlot1..7` llevan `flashId` `SH1..SH7` y `quickSlot11..17` (Ctrl+1..7) `SH8..SH14`; `quickSlot8..10` y `18..20` son ampliados y no se comparan.
  Todas las filas con `flashId` cuadran con `SSK["3|<flashId>"]` (`c`, `k` y el alternativo `c2`/`k2`); ninguna requirió usar el valor del lang en lugar del sprint.
  Excepciones esperadas: `passTurn` alt `Space` (decisión 3), `openOptions`, `openJobs` y `replyLastWhisper` (sin `flashId`).
- `whileTyping` = `!o` del lang para las filas con `flashId`, salvo `toggleFightInfos`, `codeNext`, `codePrevious` y `codeClear` (el lang dice `o: true`, el sprint fija «sí»). Un test lo comprueba.
- Añadido por criterio propio: con el foco en un campo, una combinación sin Ctrl ni Alt que escriba un carácter (letra, dígito, `Space`) no dispara aunque la acción sea
  `whileTyping`. Sin esto, el `Space` alternativo de `passTurn` pasaría turno al escribir en el chat.
- `canonicalKey` devuelve `null` para teclas solo modificadoras o sin `code`. Con Alt en macOS, `key` puede ser un símbolo (`å`): el atajo canónico sale como `KeyA`, no `A`. No resuelto; afecta solo a atajos con Alt.
- `Context` del hook: si un manejador declara `context`, el despachador no lo llama con ese contexto inactivo.
- `typing` del despachador = `getContext().typing` o foco real del origen del evento en `input`, `textarea` o `contenteditable`.
- Campos extra del registro: `hold` (`monsterTooltips`, `hideSprites`) y `fightOnly` (`passTurn`, `weaponAttack`, `showCell`; informativo, lo comprueba el consumidor).
- No se registran `MOVABLEBAR*`, `ALLOWSCALE` ni `CONSOLESIZE` (el cliente no tiene esas piezas), como pide el sprint.

## Dudas

- El despachador no está montado: falta que T3 (almacén) y T7 (ventana de opciones) le pasen `getShortcuts`/`getContext` y que cada sprint consumidor registre `useShortcut`.
- `resolveAction` solo devuelve la acción ganadora; si esta no tiene manejador, la tecla sigue su curso aunque otra acción de menor prioridad sí lo tuviera.
