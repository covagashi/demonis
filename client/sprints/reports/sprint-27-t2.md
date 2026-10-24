# Sprint 27, T2: cola de comandos de chat

Estado: HECHO. Ejecutor: SONNET.

## Qué se hizo

- `packages/game-core/src/intents/commands.ts`: `CommandQueue`, `COMMAND_SPACING_MS = 550`,
  `COMMAND_MAX_LENGTH = 200`, `runCommandIntent` y `splitIdList`.
- Intención nueva `runCommand { text, key? }` (`RunCommandIntent` en `intents/types.ts`, registrada en
  `INTENT_REGISTRY` y en `handleIntent`). Es pura: valida y devuelve el efecto nuevo
  `{ type: "command", text, key? }` (añadido a `Effect` en `session/autoReplies.ts`).
- `createSession` crea una `CommandQueue` por sesión con su `Clock`, y `runEffects` encola los efectos
  `command`. La cola lee y escribe `state.chat.lastSendAt["*"]`, el mismo valor que usa `say`, así que
  un mensaje general reciente retrasa el comando y un comando reciente hace que `say` devuelva `tooFast`
  (500 ms de `say` frente a 550 ms de la cola). `say` no cambia. `dispose()` de la sesión cancela la cola.
- `IntentFailure` gana `"charset"` y `"length"`.
- Si al vencer el temporizador la sesión ya no está en `world` o el canal `*` se apagó, la cola
  descarta lo pendiente.
- Con `key`, el comando sustituye al pendiente con la misma clave conservando su posición en la cola.

## Salida en rojo (antes de implementar)

```
$ npx vitest run packages/game-core/test/intents/commands.test.ts
Error: Cannot find module '../../src/intents/commands' imported from
.../packages/game-core/test/intents/commands.test.ts
 Test Files  1 failed (1)
      Tests  no tests
```

Con la primera implementación hubo 3 fallos debidos a los propios tests (el estado de prueba no traía
`*` en `chat.channels`, y la expectativa de orden con `key`: la sustitución conserva la posición del
primero). Se corrigieron en el test.

## Salida en verde

```
 ✓ |game-core| test/intents/commands.test.ts (15 tests)
```

`pnpm check` en `client/`: biome, check-tokens, tsc, dependency-cruiser, knip y vitest en verde
(340 ficheros, 2812 tests). Nota de entorno: en el worktree falta `assets-out/` (no versionado), por lo
que `test/selectors/worldMap.test.ts` falla con ENOENT; con un enlace simbólico temporal a
`assets-out` del checkout principal pasa todo. El enlace se retiró antes del commit.

## API exportada (`@dc/game-core`)

```ts
export const COMMAND_SPACING_MS = 550;
export const COMMAND_MAX_LENGTH = 200;
export interface CommandQueueDeps {
  clock: Clock; send(line: string): void; lastSentAt(): number | undefined;
  markSent(at: number): void; canSend?(): boolean;
}
export class CommandQueue {
  constructor(deps: CommandQueueDeps);
  readonly size: number;
  enqueue(text: string, opts?: { key?: string | undefined }): void;
  dispose(): void;
}
export function splitIdList(prefix: string, ids: readonly (number | string)[], max?: number): string[];
export interface RunCommandIntent { type: "runCommand"; text: string; key?: string | undefined }
```

## Desviaciones

- La cola no se expone en `Session`: se usa mediante la intención `runCommand` o el efecto
  `{ type: "command", text, key? }` que devuelva cualquier intención pura (T3).
- `runCommand` rechaza además con `phase` (fuera de `world`), `channelOff` (canal `*` apagado) e
  `invalid` (no empieza por `.`); el spec solo citaba `charset` y `length`.
- Sin test de integración de `createSession` con la cola (solo unitarios de la cola y de la intención).
