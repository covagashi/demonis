# Sprint 26, T2: parser y emisores `YFM`

Estado: HECHO salvo el golden `fm/*`, que depende de T1 y se integrará después.

## Qué se hizo

- `packages/protocol/src/packets/fm.ts`: tipos `FmPacket`, `FmRuneStock`, `FmEquipment`, `FmRarity`, `FmResult`, `FmObject` (más `FmStatus`) y parser del kind `demonis.fm` (prefijo `YFM|`, `decodeURIComponent` + `JSON.parse`). Cita `ModernFmRuntime.java:132-141`. No depende del orden de claves; `guid` de texto decimal a número (entero seguro o `malformed`); `schema !== 1`, JSON roto, `status`, `outcome` o `source` desconocidos son `malformed`. Los efectos de `object` y `before` se parsean con `parseItemEffects` y se quita `f186`.
- Registro: `FM_ENTRIES` en `registry.ts` (`PACKET_TABLE` y unión `ServerPacket`) y tipos exportados desde `index.ts`.
- Emisores `out.demonis.fmRead()`, `fmAttempt(session, seq, objectGuid, runeTemplate, signatureGuid)` y `fmClose(session)` en `emit/demonis.ts`, con las validaciones del sprint (`RangeError`).
- `docs/CONTRACTS.md`: sección «Ampliaciones (sprint 26)» en C3 y fila en el registro.
- Tests: `packages/protocol/test/packets/fm.test.ts` (14), con ejemplos sintéticos construidos como el Java (`encodeURIComponent` con `+` a `%20`, `Rarity` con claves en otro orden, `refused` sin sesión).

## Comandos

- `pnpm vitest run test/packets/fm.test.ts` (en `packages/protocol`): 14 passed.
- `pnpm check` (en `client/`): exit 0; 332 ficheros, 2687 tests en verde (con `assets-out` enlazado sin versionar).

Todos los checks nombrados de T2 existen con su nombre exacto, salvo `golden fm/*` (pendiente de T1).

## Desviaciones y notas

- `fmAttempt rejects line over 250 chars`: con la validación de números (máximo 15 dígitos) y de `session` (36 caracteres) la línea válida más larga mide unos 110 caracteres, así que el límite de 250 nunca se alcanza con entradas válidas. El test lo comprueba con un `session` de 300 caracteres (que lanza `RangeError`); el tope de 250 queda como segunda defensa en `fmBounded`.
- `FmPacket` tiene un campo `kind: "demonis.fm"` (convención del registro) además de los campos del spec.
- `session`, `seq`, `runes` y `equipment` son `null` también si el JSON los omite en un estado no `refused`; no se exige su presencia por estado (el servidor siempre los manda salvo en el `refused` previo a la sesión).
- Los números del JSON (`owner`, `seq`, etc.) se exigen enteros seguros; `rarity.tier` solo 0 a 3.
