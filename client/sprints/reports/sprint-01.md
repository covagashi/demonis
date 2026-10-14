PARCIAL

# Informe sprint 01: oráculo (proxy grabador, C9, cuentas de test y sonda `GD`)

## Qué se hizo

Ejecutado por Devin SWE-2 (`swe-2-max`) en el worktree `demonis-cliente-a`, rama `carril-a`,
sin servidor Demonis arrancado y sin Docker. Cierre, corrección final e informe: orquestador
Claude.

- **T1 (HECHO):** `tools/oracle-proxy/src/{proxy,splitters,correlate,recorder,record,cli}.ts`.
  Listeners login y game, reenvío byte a byte, reescritura de `AYK` al puerto del proxy con el
  original grabado, correlación de sesión por ticket (`AT` y `#S`), conexiones solo de política
  sin grabar. El arranque de `record` se separó a `src/record.ts` para poder probarlo con
  puertos efímeros (`test/record.test.ts`).
- **T2 (HECHO):** `packages/protocol/src/fixtures/c9.ts` (parsear, serializar, anonimizar,
  validar) con `packages/protocol/test/c9.test.ts`; `cut` y `lint` en el CLI.
- **T3 (PARCIAL):** `tools/bot/sql/test-accounts.sql`, `tools/bot/scripts/db-apply.ts`, script
  raíz `db:test-accounts` y `tools/bot/test/db-apply.test.ts`, que comprueba los argumentos de
  `docker exec` sin ejecutarlo. No se ejecutó contra la BD.
- **T4 (HECHO):** `tools/oracle-proxy/CAPTURAS.md` y `flash-config` con `--apply` y `--disable`,
  probado solo sobre copias temporales; nunca se ejecutó contra `../Demonis`.
- **T5 y T6 (PENDIENTE-USUARIO):** sin capturas no hay goldens. `fixtures/golden/INDEX.md`
  queda generado y vacío; no se inventó ningún golden.
- **T7 (PARCIAL):** `tools/oracle-proxy/src/probe/gd-probe.ts`, fila del mapa 10000 en
  `tools/oracle-proxy/test/data/map-10000.json` (sacada del dump `../Demonis/00-kit/db-1.43.7/`
  con `tools/oracle-proxy/scripts/maps-dump.ts`). Test primero: `gd-probe decrypts map 10000 like
  the research vector` se vio en rojo contra un `decypher` vacío antes de implementarlo (log de
  Devin del 10-oct, 18:2x) y ahora pasa. La sonda en vivo no se lanzó.

## Comandos y salida

```
pnpm check
  no dependency violations found (63 modules, 113 dependencies cruised)
  Test Files  16 passed (16)
  Tests  40 passed (40)
pnpm --filter @dc/oracle-proxy test
  Tests  19 passed (19)
pnpm --filter @dc/oracle-proxy start lint fixtures
  OK 0 ficheros, 0 registros
```

Los 13 tests obligatorios del sprint existen con su nombre exacto (comprobado con `grep` en
`tools/oracle-proxy/test/` y `packages/protocol/test/`).

## Desviaciones del contrato

1. `tools/oracle-proxy/tsconfig.json`: se quitaron las `references` a `packages/protocol`.
   Con `composite` chocaban con `tsc --noEmit` (TS6305); el import se resuelve por el enlace
   de pnpm. Afecta a la convención del sprint 00; revisarlo cuando se fusione con el resto.
2. `tools/bot/tsconfig.json` y el de oracle-proxy incluyen `scripts/`.
3. Dependencia nueva `tsx` 4.23.15 (raíz), anotada en `docs/versions.md`.
4. Corrección del orquestador: `Recorder.close()` ahora es idempotente; el test de `record`
   cerraba dos veces y fallaba con `EBADF`.

## Pendiente

- **OPUS:** `docs/TESTING.md` está protegido. Sustituir "El hash es el de `01-login`; el sprint
  02 documenta el algoritmo exacto." por "La contraseña se guarda en claro en `accounts.pass`
  (`01-login/.../Password.java:8-19`); todas las cuentas de test usan `dctest`.".
- **SERVIDOR** (con `cd ../Demonis && docker compose up -d`):
  - `pnpm db:test-accounts` dos veces; la segunda debe listar 8 filas `dctest1`…`dctest8` con
    `logged` = 0 y sin errores de clave duplicada.
  - `pnpm --filter @dc/oracle-proxy start probe-gd`: código 0 y `GD <mapa>: cellsEqual=true`;
    después `pnpm --filter @dc/oracle-proxy start lint fixtures/raw` en verde. El resultado va
    a una sección "Resultado de `GD`" de este informe (pregunta abierta 1).
- **USUARIO:** T5 (capturas con el cliente Flash siguiendo `tools/oracle-proxy/CAPTURAS.md`) y,
  con ellas, T6 (curado de goldens y escenarios).

## Dudas abiertas

Ninguna nueva. La pregunta abierta 1 del sprint (si el runtime prescinde de los SWF de mapas
gracias a `GD`) sigue esperando el resultado de la sonda.
