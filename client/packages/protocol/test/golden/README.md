# Convenciones del test golden (sprint 02, T1 paso 3)

Reglas que implementa T7 en `golden.test.ts`, `emit-cases.ts` y `coverage.ts`/`coverage.golden.test.ts`. La lógica vive en `harness.ts` y `coverage.ts` (funciones puras, probadas con datos sintéticos en `harness.test.ts` y `coverage.test.ts`); `files.ts` es el único sitio con `import.meta.glob`. Fuente de
los datos: `fixtures/golden/<familia>/<caso>.jsonl` (formato C9, una línea JSON por paquete:
`{"t","dir","s","line"}`), leídos con `import.meta.glob(..., { query: "?raw", import: "default", eager: true })`
y `parseRecord` de `src/fixtures/c9.ts`. Nada de `node:fs` (regla de capas).

## Por fichero `.jsonl`: un `describe(<ruta relativa a fixtures/golden>)` con cuatro tests

1. `in lines parse without malformed`: cada registro con `dir: "in"` pasa por
   `parseServer(line, DEFAULT_PARSE_CONTEXT)`; ninguno puede dar `kind: "malformed"`. Si falla,
   el mensaje incluye la línea y el `error`.
2. `registered prefixes never return unknown`: si la línea empieza por algún `prefix` de
   `PACKET_TABLE`, el resultado no puede ser `unknown`. Las líneas sin prefijo registrado sí dan
   `unknown` y no fallan (salen en la tabla de cobertura).
3. `matches snapshot`: `toMatchSnapshot()` sobre el array de paquetes parseados de las líneas
   `in`, en orden, incluidos los `unknown`. Un snapshot por fichero. Los snapshots solo se
   actualizan con `vitest -u` y con una línea de justificación en el informe del sprint.
4. `out lines re-emit byte-exact`: para cada registro con `dir: "out"`, se busca el primer caso
   de `EMIT_CASES` cuyo `match` (RegExp anclada `^...$`) case con la línea; si hay caso,
   `build(match)` debe devolver exactamente la misma cadena (`toBe`). Las líneas que no casan
   con ningún caso no fallan (se cuentan en la cobertura).

## Contexto de parseo

- `DEFAULT_PARSE_CONTEXT` (`fighting: false`) en el sprint 02 y salvo lo que sigue. Cuando un sprint añada
  paquetes que dependan del contexto, el test lo deriva del propio fichero (por ejemplo,
  `fighting` pasa a `true` tras un `GJK` y a `false` tras el `GDM` del mapa al que se vuelve o un `GV`; no con `GE`, porque la sesión deja `fight` hasta ese `GDM`) y lo documenta aquí. Lo hace `parseInLines` (sprint 17, T7).

## `EMIT_CASES` (`emit-cases.ts`)

```ts
export interface EmitCase {
  name: string;                                 // nombre del emisor, "out.game.selectCharacter"
  match: RegExp;                                // anclada: /^AS(\d+)$/
  build(m: RegExpExecArray): string;            // reconstruye la línea con out.*
}
export const EMIT_CASES: readonly EmitCase[];
```

- Un caso por emisor de T4 y T5. Los grupos de captura se convierten con `Number(...)` cuando el
  emisor recibe un número.
- Las credenciales no se reemiten: toda línea `out` que contenga `#1<REDACTED>` se salta antes de
  buscar caso (C9 la anonimiza).
- La versión se reconstruye con `out.login.version(m[1], m[2])` a partir de
  `/^(1\.43\.7e?)\|([a-z]{2})$/` (no usar una regex genérica: casaría con otras líneas).
- Los patrones de distintos casos no deben solaparse; si dos casan con la misma línea, gana el
  primero de la lista y el test lo trata como error de `EMIT_CASES`.

## Cobertura (`coverage.ts`, test en `coverage.golden.test.ts`)

- Clave = los 3 primeros caracteres de cada línea `in` (o la línea entera si es más corta).
- Imprime `prefijo | apariciones | registrado sí/no` y falla si alguno de los prefijos
  obligatorios del sprint no aparece en los goldens (lista en T7 del sprint 02).

## Proyecto `protocol-golden`

`coverage.golden.test.ts` no pertenece al proyecto Vitest `protocol`: va en `protocol-golden`
(`pnpm test:golden`) y `pnpm check` lo excluye, porque falla mientras `fixtures/golden/` no
tenga las capturas del sprint 01. Con cero goldens, `golden.test.ts` pasa con un único test
`no goldens yet`.
