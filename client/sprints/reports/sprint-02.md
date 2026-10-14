PARCIAL

# Informe sprint 02: protocolo base (T2 a T7)

Ejecutor: `s02_impl` (rama `carril-a`). T1 la hizo OPUS (`sprints/reports/sprint-02-t1.md`).
Estado PARCIAL solo por la cobertura golden: `fixtures/golden/` está vacío porque el sprint 01
terminó parcial (faltan capturas del usuario). Todo lo demás está terminado y en verde.

## Qué se hizo

| Tarea | Resultado |
|---|---|
| T2 framing | `src/framing.ts` (`createServerLineDecoder`, `createClientLineDecoder`, `encodeClientLine`, `isPolicyLine`); `tools/oracle-proxy/src/splitters.ts` usa el decodificador C->S de `@dc/protocol` |
| T3 cifrado | `cryptPassword` y `decryptPassword` en `src/crypt.ts`, con test primero |
| T4 login | 8 parsers de `LOGIN_ENTRIES` (`HC AlK AlE Af AH AxK AXE AYK`), 3 de `ACCOUNT_ENTRIES` (`Ad Ac AQ`) y los emisores `queuePosition`, `serverList`, `selectServer` |
| T5 juego | `HG`, `ATK ATE AV`, `ALK AAK AAE ADE ASK ASE GCK`, `GDM GDK fC`, `BN pong qpong rping BAT`, y los 15 emisores de `out.game` y `out.basic`; `emit/pending.ts` borrado |
| T6 stats | parser `As` (51 trozos mínimo, 42 bloques en el orden de `STATS_EFFECT_ORDER`) |
| T7 golden | `golden.test.ts`, `emit-cases.ts`, `harness.ts`, `coverage.ts`, `never-throws.test.ts`, proyecto `protocol-golden` |

Los tipos de paquete y las firmas de `out` de T1 no se han tocado: ninguno chocó con el Java.
Cada parser lleva `// Archivo.java:N` encima y el campo `source` de su entrada.

## T3, test primero: salida en rojo antes de implementar

Los cuatro tests de `test/crypt.test.ts` contra las funciones vacías de T1:

```
$ pnpm vitest run --project protocol test/crypt
 ❯  protocol  test/crypt.test.ts (4 tests | 4 failed) 7ms
   × crypt > cryptPassword matches the research vector 4ms
     → cryptPassword pendiente (sprint 02 T3): 5/32
   × crypt > decryptPassword inverts cryptPassword for 500 random passwords 0ms
     → cryptPassword pendiente (sprint 02 T3): 31/32
   × crypt > cryptPassword rejects a password longer than the key 2ms
     → expected error to be instance of RangeError
   × crypt > cryptPassword rejects char codes >= 1024 0ms
     → expected error to be instance of RangeError
```

Tras implementar: `crypt.test.ts (4 tests) 42ms`, 4 passed. El vector `admin` +
`abcdefghijklmnopqrstuvwxyzabcdef` da `#1NIOMPWQTRZ`.

## Comandos y salidas

```
$ pnpm vitest run --project protocol
 Test Files  17 passed (17)
      Tests  121 passed (121)

$ pnpm vitest run --project protocol -t "never throws"      # parseServer never throws on 20000 random lines (~0,55 s)
$ pnpm --filter @dc/oracle-proxy test
 Test Files  6 passed (6)
      Tests  19 passed (19)        # incluye los 3 tests de splitters del sprint 01

$ pnpm check
Checked 155 files in 66ms. No fixes applied.
✔ no dependency violations found (146 modules, 317 dependencies cruised)
 Test Files  36 passed (36)
      Tests  158 passed (158)
```

Sin `.skip`, `.only`, `@ts-ignore` ni `TODO` nuevos; sin raya larga ni emojis.

### Prueba del harness golden con datos sintéticos

Con cero capturas no se puede ejercitar el camino con ficheros, así que lo comprobé una vez con
un `.jsonl` temporal en `fixtures/golden/login/` (7 registros: `HC`, `AlK`, `Af`, `GM|...`, la
versión, las credenciales redactadas y `Af` saliente). `import.meta.glob` resolvió el fichero
fuera de la raíz del proyecto sin tocar `server.fs.allow`; `golden.test.ts` dio 4 tests en verde
y escribió 1 snapshot; la tabla de cobertura salió bien. Borré el fichero y el snapshot después.
Los mismos mecanismos tienen tests unitarios con datos sintéticos (`harness.test.ts`,
`coverage.test.ts`).

## Informe de cobertura de goldens (PENDIENTE-USUARIO)

```
$ pnpm test:golden
prefijo | apariciones | registrado
 × golden coverage lists every prefix
   → faltan en los goldens (problema de captura del sprint 01):
     HC AlK AlE Af Ad Ac AH AQ AxK AYK HG ATK AV ALK AAK ASK GCK GDM GDK As BN BAT
```

La tabla está vacía y faltan los 22 prefijos obligatorios. Es el comportamiento previsto del
test hasta que el usuario aporte las capturas del sprint 01. Cuando existan, hay que ejecutar
`pnpm test:golden`, pegar la tabla aquí, revisar los snapshots de `golden.test.ts`
(`__snapshots__/` se crea en la primera ejecución) y pasar este informe a `HECHO`.

También son PENDIENTE-USUARIO dos comprobaciones que hoy pasan sin datos:
`no goldens yet` (golden.test.ts) y `parses As from the golden select-and-enter` (con el fichero
ausente solo comprueba que no está; con la captura parsea cada `As` real).

## Desviaciones del contrato del sprint

1. **`pnpm check` excluye `protocol-golden` con `--exclude`, no con `--project '!protocol-golden'`.**
   En Vitest 3.2.7 dos `--project '!x'` se combinan con OR (`matchesProjectFilter` usa
   `.some(...)` sobre regex de lookahead), así que cada proyecto casa con la negación del otro y
   no se excluye ninguno. Lo comprobé: con las dos negaciones `pnpm check` ejecutó `pipeline-rc`
   y `protocol-golden` y falló. El script queda:
   `vitest run --project '!pipeline-rc' --exclude '**/*.golden.test.ts'`. El proyecto `protocol`
   excluye además `test/**/*.golden.test.ts` en `vitest.workspace.ts`, y `protocol-golden` solo
   incluye `test/golden/coverage.golden.test.ts`. Script nuevo: `pnpm test:golden`.
2. **`createClientLineDecoder` corta por `0x00` y parte por `\n`**, no por `0x0A 0x00`. Para
   entradas bien formadas (`...\n\0`) es idéntico; con `0x0A 0x00` literal la petición de política
   del Flash (`<policy-file-request/>\0`, sin `\n`) nunca se cortaría y el test existente del
   proxy (`client splitter splits frames...`) fallaría. Sigue la regla ya verificada en el
   sprint 01 (`LoginHandler.java:38-41`, `GameHandler.java:64-67`).
3. **`oracle-proxy/src/splitters.ts` no desaparece**: conserva `createServerSplitter` (corte por
   bytes que devuelve `Buffer` para reenviar los bytes originales, como pide el sprint) y
   `createClientSplitter` ahora delega en `createClientLineDecoder`.
4. **Ficheros extra de T7**: `test/golden/files.ts` (único sitio con `import.meta.glob`, en vez
   de `golden.test.ts`), `harness.ts` (comprobaciones puras que usan `golden.test.ts` y el test
   del harness), `coverage.ts`, `vite-glob.d.ts` (tipo mínimo de `import.meta.glob` para no añadir
   `vite` como dependencia directa), `harness.test.ts` y `coverage.test.ts` (unitarios con datos
   sintéticos). El `coverage.test.ts` del sprint pasa a llamarse `coverage.golden.test.ts` y el
   nombre `coverage.test.ts` lo ocupa el test unitario de la función pura.
5. `src/emit/numbers.ts` (`wireInt`): comprobación común de enteros seguros para los emisores
   (regla 3 de `emit/index.ts`). `emit/pending.ts` borrado.
6. `src/index.ts` exporta también las funciones de framing.
7. `test/golden/README.md` actualizado con los nombres de fichero reales.
8. Sin dependencias nuevas; `docs/versions.md` no cambia.

## Decisiones de parseo no fijadas por el sprint

- `AlE`: para códigos distintos de `v` y `k` se ignora cualquier texto que siga al código;
  `AlEv` sin versión y `AlEk` con números no enteros o distinto de 3 campos son `malformed`.
- `AXE`: el código es el primer carácter tras `AXE`; solo con `f` se leen los ids (ignorando el
  `|` final y trozos vacíos).
- `ATK`: `encrypted` es "primer carácter distinto de `0`"; `key` es el resto y se omite si está
  vacío.
- `ASK`: los trozos tras el décimo campo se reúnen con `|` por si los efectos llevaran uno; la
  lista de objetos, si no está vacía, tiene que acabar en `;`; cada objeto tiene 5 o 6 campos
  (con 5, `rarity: null`).
- `GDM`: no se exige que el tercer campo del formato largo esté vacío.
- `BAT`: la regex lleva el flag `s` para que `.` cubra saltos de línea residuales.
- `decryptPassword` lanza `RangeError` con longitud impar, clave corta o caracteres fuera de
  `HASH` (el Java haría `indexOf = -1`). Como el Java, solo invierte bien con claves de letras
  `a-z`, que es lo que manda el login.

## Dudas abiertas y propuestas de texto para documentos protegidos

1. **`sprints/sprint-02-protocolo-base.md`, T7 paso 3 y criterios de aceptación.** Texto propuesto:
   "`test/golden/coverage.golden.test.ts` → `golden coverage lists every prefix`, en el proyecto
   Vitest `protocol-golden` (`pnpm test:golden`); `pnpm check` lo excluye con
   `--exclude '**/*.golden.test.ts'`. `pnpm vitest run --project protocol` ya no lo incluye." Y en
   la tabla de tests obligatorios cambiar `coverage.test.ts` por `coverage.golden.test.ts`.
2. **`docs/TESTING.md`**: añadir bajo "Pipeline" una línea equivalente a la de `pipeline-rc`:
   "El test de cobertura de goldens forma el proyecto `protocol-golden` (`pnpm test:golden`) y
   `pnpm check` lo excluye mientras falten las capturas del sprint 01."
3. Siguen abiertas las dudas 1 a 3 del informe de T1 (nombres de kind distintos en el sprint 15,
   familia `game` ausente de la lista de C3, carpeta `out/` en `.gitignore`/Biome/depcruise).
4. El script `check` no se puede escribir con dos negaciones de proyecto (desviación 1); si se
   prefiere mantenerlas, habría que renombrar uno de los dos proyectos para que una sola
   negación con comodín (`!*-rc`) los cubra.
