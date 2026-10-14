HECHO

# Informe sprint 02, T1: contrato del registro y de `out`

Ejecutor: OPUS (`s02_contrato`), rama `s02-t1`. Solo T1; T2-T7 quedan para DEVIN.

## Qué se hizo

Ficheros nuevos en `packages/protocol/`:

- `src/context.ts`: `ParseContext = { readonly fighting: boolean }` y `DEFAULT_PARSE_CONTEXT`.
- `src/fields.ts`: `PacketFormatError`, `fail` y las ayudas (implementadas, son triviales):
  `rest`, `nonEmpty`, `int` (decimal con signo, entero seguro), `hex` (sin signo, entero seguro),
  `color` (`-1` o hex), `flag` (`0`/`1` estricto), `splitExact` y `splitAtLeast` (devuelven
  tuplas tipadas para desestructurar sin `undefined`), `at`, `matchOrFail`. Todas aceptan
  `string | undefined` para usar `partes[i]` directamente con `noUncheckedIndexedAccess`.
- `src/entry.ts`: `FamilyEntry<P>`, tipo de las listas por familia, y en su cabecera las reglas
  para escribir un parser (lanzar, no devolver `malformed`; objetos literales; opcionales
  omitidos frente a `| null`; qué ayuda usar para cada tipo de número).
- `src/packets/{login,account,char,map,stats,basic,game}.ts`: **solo tipos** (una interfaz por
  paquete con su formato y fuente Java en JSDoc, la unión `XxxPacket` de la familia) y la lista
  vacía `XXX_ENTRIES: readonly FamilyEntry<XxxPacket>[] = []`. Más `ItemWire`,
  `CharacterListEntry`, `StatBlock` y la constante `STATS_EFFECT_ORDER` (orden de
  `Player.java:2912-2913`).
- `src/registry.ts`: cabecera con las 8 reglas del contrato, `UnknownPacket`, `MalformedPacket`,
  `ServerPacket` (unión de las 7 uniones de familia + `unknown` + `malformed`), `PacketKind`,
  `PacketOf`, `PacketEntry<K>` (C3 + `source` + `also`), `PacketParser`, `PACKET_TABLE` (vacío,
  concatena las listas de familia), `createPacketParser(table)` y `parseServer`.
- `src/emit/{index,login,game,basic,pending}.ts`: `out` congelado con `out.login`, `out.game`,
  `out.basic`; interfaces `LoginOut`, `GameOut`, `BasicOut` con todas las firmas de las tablas
  de T4-T5 y su fuente. Implementados `out.login.version` y `out.login.credentials`; el resto es
  `pending("<emisor>", "T4"|"T5")`, que lanza al llamarse.
- `src/crypt.ts`: `HASH` y las firmas de `cryptPassword`/`decryptPassword`, que lanzan
  (son las "funciones vacías" contra las que T3 pone sus tests en rojo).
- `src/index.ts`: exporta todo lo anterior (salvo las ayudas de `fields.ts`, internas).
- `test/registry.test.ts`, `test/fields.test.ts`, `test/out.test.ts` y
  `test/golden/README.md` (convenciones del test golden, paso 3).

Documentación: `docs/CONTRACTS.md` C3 con el bloque "Ampliaciones (sprint 02)" (las 4 del
contexto mínimo, nada más). `sprints/sprint-02-protocolo-base.md`: tablas corregidas (abajo).

## Decisiones de contrato

1. **`src/emit/` en vez de `src/out/`.** `.gitignore` (`out/`), Biome (`!**/out`) y
   dependency-cruiser (`exclude: (^|/)out/`) excluyen cualquier ruta `out/`, pensadas para la
   salida de Electron. Comprobado: `git check-ignore -v packages/protocol/src/out/index.ts` →
   `.gitignore:3:out/`. Con `src/out/` los emisores no se habrían versionado ni comprobado.
   El objeto exportado sigue llamándose `out`. No toqué esas configuraciones (fuera de alcance).
2. **`FamilyEntry<P>` en `entry.ts`, hoja sin dependencias.** Las familias tipan su lista con su
   propia unión (`parse` devuelve `LoginPacket`, no cualquier `ServerPacket`), así Devin no puede
   devolver un kind de otra familia sin que falle `tsc`. Evita además el ciclo
   `registry.ts` ↔ `packets/*` (la regla `sin-ciclos` de depcruise). `FamilyEntry<P>` es
   asignable a `PacketEntry` (comprobado con un fichero temporal con entradas de ejemplo de
   `HC`, `AlE` con opcional y `GDM` con `also`: `tsc` sale 0).
3. **`createPacketParser(table)`** separado de `parseServer`: valida la tabla (prefijo duplicado,
   prefijo vacío, kind reservado `unknown`/`malformed`) y lanza al construirse; `PACKET_TABLE`
   falla al importar si un sprint duplica un prefijo. Los tests usan tablas pequeñas, de modo que
   `parseServer returns unknown for an empty table` no se rompe cuando T4-T6 llenen la tabla.
4. **Kind no declarado = `malformed`.** Si un parser devuelve un kind que no es `entry.kind` ni
   está en `entry.also`, `parseServer` devuelve `malformed` con `error: "kind inesperado ..."`.
5. **Opcionales.** Se mantienen `version?`, `ban?` (`AlE`) y `key?` (`ATK`) como en el sprint
   (el sprint 04 ya los consume así en `LoginErrorInfo`). Regla escrita: un opcional se omite,
   nunca `undefined` (lo exige `exactOptionalPropertyTypes`); `| null` solo donde el tipo lo dice
   (`deathCount`, `rarity`).
6. **Emisores:** regla 3 de `emit/index.ts`: no validan reglas de juego (eso es de las
   intenciones, C4); un argumento numérico que no sea entero seguro lanza `RangeError`; los
   textos van tal cual salvo lo que diga la tabla. `out.game.language` se tipa con
   `GameLanguage = "es" | "fr" | "en"` (compatible con `AccountState.language` del sprint 04).
   `createCharacter` recibe `colors: readonly [number, number, number]`.
7. **`source`** admite varias fuentes separadas por `"; "`.

## Cambios en las tablas de `sprints/sprint-02-protocolo-base.md`

Revisadas contra el Java todas las filas de T4, T5 y T6. Ningún kind ni nombre de emisor
cambia (el sprint 04 ya los consume). Cambios:

| Fila | Cambio | Motivo (Java) |
|---|---|---|
| Entregables | `src/out/` → `src/emit/{index,login,game,basic,pending}.ts`; añadidos `src/entry.ts` y `test/golden/README.md`; notas de qué deja T1 en `crypt.ts`, `fields.ts`, `packets/*` e `index.ts` (`c9.ts` se exporta al integrar la rama del sprint 01) | Decisión 1 |
| `AlE` | Códigos: añadido `w`; `code` vacío → malformed; `version` solo con `v` y `ban` solo con `k`, omitidos si no aplican. Fuentes añadidas: `ServerSelected.java:65` (`AlEd`), y en el game `client/Player.java:1675` (`AlEr`) y `common/SocketManager.java:2285-2289` (`AlEw`, sin llamadores) | El game también manda `AlE` |
| `AH` | `AH` sin entradas → `servers: []` | `Server.java:40-45` (el `StringBuilder` empieza en `"AH"`) |
| `AXE` | Fuente `84-98` → `85-99` | `getFreeServer` ocupa 85-99 |
| `AYK` | `ticket` no vacío; nota: en Demonis es el id de cuenta y el game lo lee con `Integer.parseInt` | `ServerSelected.java:77`; `GameClient.java:2134` |
| `AAE` | Código `n` (nombre vacío al renombrar); fuentes `SocketManager.java:2988-2991`, `Player.java:7817,7821` | `ENVIAR_AAE_ERROR_CREAR_PJ` |
| `ALK` | Otro número de campos que 11 o 12 → malformed; `count` distinto del número de entradas → malformed | `SocketManager.java:159-161` |
| `fC` | Fuente añadida `SocketManager.java:511-515` | `GAME_SEND_MAP_FIGHT_COUNT_TO_MAP` |
| `BN` | Formato `BN[<texto>]`; campo nuevo `text: string` (`""` si pelado) | `GAME_SEND_BN_OUT`, `SocketManager.java:2930-2933`, llamado desde `Player.java:7542,7546` |
| `BAT` | Fuente añadida `SocketManager.java:2578-2584` (tipo 2) | `GAME_SEND_MESSAGE_CONSOLE` |
| Emisores T4/T5 | Rutas `out/*.ts` → `emit/*.ts`; nota de qué deja T1 hecho | Decisión 1 |
| `out.game.language` | `(lang: GameLanguage)`; fuente `1999-2003` → `1999-2005` | `getGifts` cierra el `switch` en 2005 |
| `out.game.gameCreate` | Fuente `6318-6320` → `6319-6322` | `case 'C'` |
| `out.game.extraInfo` | Fuente `6342-6366` → `6343-6370` | `case 'I'` |
| Lecturas de T4, T5, T6, T7 | Añadidos `entry.ts`, los tipos de `packets/*` y `test/golden/README.md` | Lo que Devin necesita leer |
| Checks de T4 | `emits credentials` depende de T3 (vector `"admin\n#1NIOMPWQTRZ"`); test `rejects a non integer id` por emisor numérico | Decisión 6 |

Comprobado sin cambios: `HC` (`LoginClient.java:39`, `LoginHandler.java:80-88`), `AlK`, `Af`
(login y game), `Ad`, `Ac`, `AQ`, `AxK`, `HG`, `ATK` (`ATK1` + 32 hex), `ATE`, `AV`, `AAK`, `ADE`,
`ASK` (incluido `ItemWire` de `GameObject.java:867-874` y colores), `ASE`, `GCK`, `GDM` corto y
largo (`getOutDoor()` devuelve `int`, `GameMap.java:1150-1152`), `GDK`, `pong`/`qpong`, `rping`,
`As` (52 trozos y orden de los 42 bloques en `Player.java:2900-2924`), y los emisores
`version`, `credentials`, `Af`, `Ax`, `AX`, `AT`, `AV`, `AL`, `AA` (orden clase/sexo confirmado con
`Account.createPlayer(name, sexe, classe, ...)` y `infos[2]`, `infos[1]`), `AD`, `AS`, `GD`,
`ping`/`qping`/`rpong`, `BA`.

## Comandos ejecutados

```
$ git check-ignore -v packages/protocol/src/out/index.ts
.gitignore:3:out/	packages/protocol/src/out/index.ts

$ pnpm check
Checked 69 files in 24ms. No fixes applied.
✔ no dependency violations found (57 modules, 63 dependencies cruised)
 ✓  protocol  test/fields.test.ts (6 tests)
 ✓  protocol  test/out.test.ts (2 tests)
 ✓  protocol  test/smoke.test.ts (1 test)
 ✓  protocol  test/registry.test.ts (6 tests)
 (resto de proyectos: smoke en verde)
 Test Files  12 passed (12)
      Tests  24 passed (24)
```

Tests de `registry.test.ts`: `registry rejects duplicate prefixes`, `parseServer returns unknown
for an empty table` (los dos nombrados), más `parseServer dispatches by the longest prefix, case
sensitive`, `parseServer turns a throwing parser into malformed`, `parseServer flags an undeclared
kind as malformed` y `registry rejects empty prefixes and reserved kinds`.

## Dudas abiertas y avisos para el orquestador

1. **Sprint 15 usa otros nombres de kind** para paquetes de este sprint: `account.createOk`
   (`AAK`), `account.createError` (`AAE`), `account.deleteError` (`ADE`) y
   `login.secretQuestion` (`AQ`), frente a `char.created`, `char.createError`,
   `char.deleteError` y `account.secretQuestion` aquí (los que también usa el sprint 04). No lo
   toqué (fuera de alcance): conviene alinear el sprint 15 con estos nombres.
2. **Familia `game`** no está en la lista de familias de C3, aunque el ejemplo de C3 usa
   `game.hello`. Lo dejé como está (la tarea limita el cambio en C3 al bloque de ampliaciones).
3. **`out/` en `.gitignore`, `biome.json` y `.dependency-cruiser.cjs`** es demasiado amplio: casa
   con cualquier carpeta `out/` del repo. Propuesta para un sprint de mantenimiento: anclarlo a
   `apps/desktop/out/`.
4. Los emisores `pending(...)` lanzan al llamarse; T4 y T5 deben sustituirlos todos y borrar
   `emit/pending.ts`. El test `emits credentials` de T4 necesita T3 terminado.
