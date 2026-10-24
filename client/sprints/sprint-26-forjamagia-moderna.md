# Sprint 26: Demonis, forjamagia moderna (taller `YFM`, serie de intentos, historial y runas de banco)

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (capturas, parser `YFM`, tabla estática de runas, filas Min/Max/Modif, reducer, serie de intentos y e2e) + OPUS (ventana del taller: tres zonas densas, tabla con selección por celda y muchos estados; D §4 fila 20 la marca como UI alta) |
| Revisión | OPUS final; T2 a T5 (spec cerrada) pasan directas con sus checks en verde; T6 y T7 llevan revisión con capturas |
| Depende de | 21 (inventario, `parseItemString`, `parseEffects`, `formatEffect`, rareza, `JobsState`), 22 (máquina de intercambio, `leaveExchange`), 24 (taller nativo `ECK3`, `CraftState`, ventana `craft`) |
| Carril | Serie |
| Acerca al modo Héroes | No. Cada sesión tiene su propio taller; la serie se detiene si cambia la sesión activa (pregunta 2) |

## Objetivo

Al terminar, al abrir un taller de forjamagia de Demonis el jugador ve la ventana moderna de la captura `forgemagie-moderne.png`: historial de intentos con SC/SN/EC, ganancias y pérdidas, procedencia (inventario o banco) y magia residual; rejilla de runas con cantidades de inventario y de banco; objeto con ranuras Runa y Firma; tabla Min · Max · Efectos · Modif · Runa · Pa · Ra con selección de runa por celda; «Fusionar una vez», «Fusionar todo» con «Detener», y la columna «Equipamientos» con solo los objetos admisibles que publica el servidor. «Componentes especiales» vuelve al taller nativo del sprint 24 sin salir del intercambio. Se comprueba con goldens, tests de tabla de las filas y de la serie, capturas aprobadas y `pnpm test:e2e -- sprint26`, que fusiona una vez, hace una serie hasta agotar la runa y consume una runa del banco.

## Contexto mínimo

### Ampliaciones de contratos

- **Ampliación de C3**: kind `demonis.fm` (`YFM|<json codificado>`). Emisores `out.demonis.fmRead()`, `out.demonis.fmAttempt(session, seq, objectGuid, runeTemplate, signatureGuid)` y `out.demonis.fmClose(session)`.
- **Ampliación de C4**: `SessionState.demonis.fm: FmState | null` (T4). Intenciones en `game-core/src/intents/fm.ts`. Datos estáticos en `game-core/src/fm/runeTable.ts`. Lógica pura en `game-core/src/fm/{rows,history,series}.ts`.
- **Ampliación de `LangData`**: se usan `items` (`I.u[id].n` para el nombre de runas y objetos), `effects` (`E[id].d`) y `itemstats` (`ISTA`, solo como respaldo de referencias) del sprint 06.
- No se cambia ningún contrato.

### Paquetes `YFM` (VERIFICADO `feature/maging/ModernFmRuntime.java:42-143`; despacho `game/GameClient.java:386`)

| Dir | Paquete | Formato | Fuente |
|---|---|---|---|
| C→S | leer o abrir | `YFM\|S` | `ModernFmRuntime.java:50-53` |
| C→S | intento | `YFM\|C\|<session>\|<seq>\|<guidObjeto>\|<plantillaRuna>\|<guidFirma o 0>` (7 campos exactos, números `[0-9]{1,15}`, decimales) | `:56-60, 65` |
| C→S | cerrar sesión moderna | `YFM\|X\|<session>` (3 campos exactos) | `:55` |
| S→C | estado o respuesta | `YFM\|<URLEncoder.encode(json, UTF-8) con + sustituido por %20>` | `:140-142` |

Reglas del servidor que el cliente tiene que respetar (todas VERIFICADAS en `ModernFmRuntime.java`):

1. Todo paquete de más de 250 caracteres se ignora sin respuesta (`:43`).
2. Hace falta un taller de forjamagia abierto: el `ExchangeAction` del jugador es un `JobAction` con `isMagging()`, `isCraft()`, en el taller (`DemonisJobs.atWorkshop`) y **sin serie nativa** (`isRepeat`) (`:38-41`). Si no, `refused` con `notice` «Ouvrez un atelier de forgemagie.» o «Atelier indisponible ou série native active.».
3. `S`: si no hay sesión o cambió el taller o la conexión, crea una sesión nueva (token UUID, `seq = 0`); si no, conserva token y `seq`. Si llega otro `S` antes de 250 ms desde el anterior, **no responde nada** (`:51-52`).
4. `C`: si el token no es el de la sesión, si la sesión quedó `unsafe` o el número de campos no cuadra → `refused` «Session différente ; aucune tentative effectuée.» o «Commande FM invalide.» (`:54-56`).
5. `seq`: si `seq` es igual al último → reenvía la respuesta guardada (o nada si no la hay); si no es último + 1 → `refused` «Ordre des tentatives invalide.»; si lo es, el número **queda reservado aunque el intento se rechace** (`:57-59`).
6. Elección de runa: primero una pila del inventario sin equipar (`position == -1`) y no ligada; si no hay, el banco de la cuenta (`:71-73`). Si no hay en ninguno: `refused` «Rune épuisée dans l'inventaire et la banque.».
7. Firma: plantilla **7508**, en el inventario sin equipar, y oficio de nivel ≥ 100 (`:74-83`). Objeto: oficio de nivel ≥ `nivelObjeto / 2` (`:83`).
8. `X` con token válido borra la sesión y **no responde** (`:55`).
9. Error interno no controlado → `uncertain` con `notice` «Résultat non confirmé. Ne pas relancer ; reconnectez après réconciliation.» y la sesión queda `unsafe`: todo `C` posterior se rechaza (`:62`). Un `S` sobre el mismo taller y conexión **no** crea sesión nueva (`:51`), así que el cliente no puede seguir hasta cerrar el taller o reconectar.
10. Los paquetes nativos que genera el intento (`OAKO`/`OCO`/`OR`/`OQ`, `Ow`, `EmKO+`, `IO`, `Ec`, `Im`, `cs`, `JX`) se guardan en un búfer y se mandan **después** del commit, justo antes de la respuesta `YFM` (`:129`; `GameClient.java:10276`). Si no hay commit, no se manda ninguno.

JSON de estado (`state()`, `:132-139`), claves en este orden:

```json
{"schema":1,"owner":<idPersonaje>,"session":"<uuid>","seq":<n>,"status":"ready|confirmed|refused|uncertain",
 "notice":"<texto, solo si hay>",
 "runes":[{"template":<id>,"inventory":<n>,"bank":<n>,"effect":<idEfecto decimal>,"bonus":<n>}],
 "equipment":[{"guid":"<decimal en texto>","puit":<n>,"rarity":<Rarity>}]}
```

- `runes`: solo las plantillas que el jugador tiene (inventario sin equipar + banco), ordenadas por plantilla. `effect` = primer efecto del `statsTemplate` de la runa, en decimal (`job/maging/Rune.java:58-60`).
- `equipment`: objetos del inventario sin equipar del **tipo que admite este taller** (tabla de abajo), de nivel ≤ 2 × nivel del oficio y modificables (`MagingIngredientPolicy.isModifiableObject`: no obvijevan, no mimibiote, no ligado). Solo el guid, el pozo y la rareza: icono y efectos salen del inventario (sprint 21).
- `Rarity` (`feature/rarity/ItemRarity.java:77`): `{"raw":n,"tier":0..3,"label":"Commun|Rare|Épique|Légendaire","percent":100|105|110|115,"color":"#FFFFFF|#0070DD|#A335EE|#FF8000","reference":"<statsTemplate efectivo>"}`. `reference` es la referencia del modelo **ya escalada por la rareza** en los efectos 118, 119, 123, 124, 125, 126 y 174 (`:65-71`, redondeo `(v × percent + 50) / 100`). Las claves de `Rarity` llegan en orden no fijo (`Map.of`).
- Con `status: "confirmed"` se añaden, en este orden: `object` y `before` (`{"guid":"<dec>","template":n,"quantity":n,"stats":"<efectos>","puit":n,"rarity":Rarity}`), `rune` (plantilla), `effect` (efecto de la runa), `outcome` (`"SC"`, `"SN"` o `"EC"`, `job/JobAction.java:1774`) y `source` (`"bank"` o `"inventory"`) (`:116`).
- `stats` usa el formato de efectos del sprint 21 (`<idHex>#<p1Hex>#<p2Hex>#<p3>#<dados>` separados por `,`) y, en los tipos 10, 11, 16 y 17, termina en el seudoefecto `f186#<64..67>#0#0#0d0+0` de la rareza (`object/GameObject.java:898-903`), que se quita.
- `refused` **antes** de que exista sesión (por ejemplo sin taller): `{"schema":1,"owner":n,"status":"refused","notice":"…"}`, sin `session`, `seq`, `runes` ni `equipment`, y con las claves en orden no fijo (`:61`).
- El `guid` de `object` puede **no** ser el de `before`: si el objeto tenía cantidad > 1, el servidor forja una copia de una unidad con guid nuevo (`:86`). El siguiente intento usa `object.guid`.
- Ejemplo sintético (para el test de forma; el real sale de T1): `YFM|%7B%22schema%22%3A1%2C%22owner%22%3A12%2C%22session%22%3A%22b3c1...%22%2C%22seq%22%3A0%2C%22status%22%3A%22ready%22%2C%22runes%22%3A%5B%5D%2C%22equipment%22%3A%5B%5D%7D`.

### Talleres de forjamagia (VERIFICADO `job/JobAction.java:299-301`, `job/maging/MagingIngredientPolicy.java:71-104`)

| Skill | Tipo de objeto admitido | Skill | Tipo de objeto admitido |
|---|---|---|---|
| 1 | 5 | 163 | 11 |
| 113 | 6 | 164 | 10 |
| 115 | 19 | 165 | 17 |
| 116 | 7 | 166 | 16 |
| 117 | 8 | 167 | 81 |
| 118 | 2 | 168 | 9 |
| 119 | 3 | 169 | 1 |
| 120 | 4 | | |

El taller se abre con `ECK3|<casillas>;<skill>` (sprint 24, `job/JobAction.java:176, 187`). El taller es de forjamagia si su skill está en esta tabla. El nombre del oficio sale de `lang.skills.SK[skill].j` → `lang.jobs.J[j].n`.

### Tabla estática de runas (VERIFICADO `00-kit/db-1.43.7/demonis_game.sql`, tablas `runes` e `item_template`; `job/maging/Rune.java`)

- 53 runas en la tabla `runes` (`id`, `name`, `bonus`, `weight`); todas son de tipo 78 en `item_template`. El efecto es el primer campo hex del `statsTemplate` (ejemplos reales: 1519 «Rune Fo» `76#1#0#0#0d0+1` → efecto 118, bonus 1; 1545 «Rune Pa Fo» `76#3#…` → 118, bonus 3; 1551 «Rune Ra Fo» `76#a#…` → 118, bonus 10; 1557 «Rune Ga Pa» `6f#1#…` → 111; 1558 «Rune Ga Pme» `80#1#…` → 128; 7446 «Rune Pi» y 10613 «Rune Pa Pi» → efecto `e1` = 225).
- **Escalón** (columnas Runa, Pa y Ra): dentro de un mismo efecto, las runas se ordenan por `bonus` creciente y reciben el índice 0 (Runa), 1 (Pa) y 2 (Ra). Así Vi (3), Pa Vi (10), Ra Vi (30); Pod (10), Pa Pod (30), Ra Pod (100). Un efecto con una sola runa (Ga Pa, Ga Pme, Cri, PO, Invo…) solo tiene la columna Runa.
- La firma 7508 («Rune de Signature», tipo 50) **no** es una runa de la tabla.

### Comportamiento del taller (VERIFICADO (doc) `Demonis/04-Management/Web/public/docs/fm-hdv-1855.html`, sección «Taller de forjamagia» y 1.8.55-h4)

- Historial a la izquierda, runas de inventario y banco debajo, equipamiento y tabla en el centro, equipamientos admisibles a la derecha.
- Min/Max son los límites del modelo; «Efectos» es la tirada actual; **«Modif» es su diferencia con los límites naturales**. Runa/Pa/Ra muestran iconos y cantidades disponibles; el tooltip distingue inventario y banco.
- La magia residual es el pozo real del servidor, nunca una estimación.
- Clic en una fila de efecto la selecciona **sin fusionar**; clic en su celda Runa, Pa o Ra elige esa runa exacta.
- «Fusionar una vez» pide un intento. «Fusionar todo» espera el resultado confirmado antes de cada siguiente. «Detener» no deshace un intento ya enviado pero impide el siguiente. **Detienen la serie**: rechazo, agotamiento, cambio de selección o de personaje, cierre y resultado incierto.
- SC/SN/EC, pérdidas, procedencia y pozo quedan en el historial de la sesión. «Vaciar los logs» borra solo la vista.
- «Componentes especiales» devuelve los componentes nativos **en el mismo intercambio**, sin salir del taller. Para volver con «Taller moderno» hay que detener la serie nativa y retirar sus componentes. Una petición moderna en curso o un resultado incierto **prohíben** la transición. Pociones de arma, rareza y reinicio se usan por esa vía nativa.
- Solo se muestran los guid de equipamientos admisibles que publica el servidor, sin categorías.

### Reglas de las filas de la tabla (las fija este sprint; test primero en T3)

- Referencia: `equipment[i].rarity.reference` si existe; si no, `lang.itemstats.ISTA[plantilla]`. Cada entrada `<idHex>#<minHex>#<maxHex>#…` da `min = hex(min)` y `max = hex(max) > 0 ? hex(max) : min` (misma regla que `ItemRarity.natural`, `ItemRarity.java:58-62`).
- Valor actual: `p1` del efecto en los efectos del objeto (sin `f186`). Si el efecto aparece varias veces, se suman.
- Filas = efectos de la referencia en su orden, seguidos de los efectos del objeto que no están en la referencia (exóticos) en su orden. Los efectos de daño de arma (91 a 100, `kernel/Constant.java:497`) se muestran con su texto y Min/Max «-», sin Modif ni runas.
- **Modif**: si `valor > max` → `+(valor - max)`; si `valor < min` → `-(min - valor)`; si no, «-». Exótico: `+valor`. Un efecto de la referencia ausente del objeto tiene valor 0.
- Celdas Runa/Pa/Ra: runas de la tabla estática con ese efecto por escalón; cantidad = `inventory + bank` de `runes`; sin existencias la celda muestra «-» y está deshabilitada; si el efecto no tiene runa en ese escalón, celda vacía.

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/fm/*.jsonl` | Capturas (T1) |
| `fixtures/scenarios/sprint26-fm.jsonl` | Escenario de réplica para capturas |
| `packages/protocol/src/packets/fm.ts` | Parser `demonis.fm` y emisores `YFM` |
| `tools/bot/scripts/gen-fm-runes.ts` | Generador de la tabla estática desde el volcado SQL |
| `packages/game-core/src/fm/runeTable.ts` | Tabla generada (53 runas) y `runeTier`, `runesForEffect` |
| `packages/game-core/src/fm/{rows,history}.ts` | Filas Min/Max/Modif y entradas del historial |
| `packages/game-core/src/state/fm.ts`, `packages/game-core/src/intents/fm.ts`, `packages/game-core/src/fm/series.ts` | Estado, intenciones y conductor de la serie |
| `packages/game-core/src/selectors/fm.ts` | `selectFmView` |
| `packages/ui/src/panels/fm/*` | Ventana del taller moderno |
| `packages/ui/test/fm/*.test.tsx`, `apps/desktop/e2e/visual/sprint26-*.spec.ts` | Componentes y capturas |
| `tools/bot/e2e/sprint26-fm.e2e.ts` | E2E contra Demonis |
| `sprints/reports/sprint-26.md` | Informe |

## Tareas

### T1: capturas del taller moderno con el oráculo y el bot (SONNET, captura sin criterio visual)

- **Lectura:** `tools/oracle-proxy/CAPTURAS.md`; C9; este sprint, «Paquetes `YFM`», «Talleres de forjamagia» y «Comportamiento del taller».
- **Pasos:**
  1. En la BD local (`127.0.0.1:3307`, base `demonis_game`) elige un taller de forjamagia de cinturones (skill 164) accesible: mapa, celda y skill; anótalos. Busca el oficio con `lang.skills.SK[164].j`.
  2. Prepara `dctest1` con la consola admin (`pnpm bot admin "<comando>"`): `LJOB <oficio>` (`command/CommandAdmin.java:2503`), `XPJOB <oficio> <xp>` hasta nivel ≥ 10 (`:2462`), `ITEM <cinturón nivel ≤ 20> 1`, `ITEM 1525 5` (Rune Cha), `ITEM 1550 2` (Rune Pa Cha) y `ITEM 7508 1` (`:2159`). Guarda 2 «Rune Cha» en el banco con el cliente Flash.
  3. Graba con el cliente Flash en `fixtures/golden/fm/`: `open.jsonl` (`GA500`, `ECK3`, primer `YFM|S` que manda el Flash y su respuesta `ready`), `attempt-once.jsonl` (un `YFM|C` y todo lo que llega antes y con la respuesta `confirmed`), `series.jsonl` («Fusionar todo» hasta agotar «Rune Pa Cha»: varios `C` con `seq` consecutivo y el `refused` final «Rune épuisée…» o la parada local), `bank-rune.jsonl` (intento con la runa solo en el banco: `source:"bank"`), `refused-level.jsonl` (firma con oficio < 100: `refused` «Niveau de métier insuffisant.»), `special.jsonl` (pulsar «Componentes especiales» y volver con «Taller moderno»: qué manda el Flash, si manda `YFM|X|…` y si el siguiente `S` trae token nuevo), `close.jsonl` (cerrar la ventana: orden de `YFM|X|…` y `EV`).
  4. Con el bot (sin Flash) graba `bot-edge.jsonl`: `YFM|S` sin taller (`refused` sin sesión); dos `YFM|S` seguidos a menos de 250 ms (solo una respuesta); un `C` repetido con el mismo `seq` (misma respuesta reenviada); un `C` con `seq` saltado («Ordre des tentatives invalide.»); un `C` con token falso.
  5. En el informe, tabla con el formato **exacto** (campo a campo, ejemplo y método Java) de: la secuencia nativa que precede a la respuesta `confirmed` (el búfer de la regla 10) y lo que manda el Flash en `special.jsonl` y `close.jsonl`. T4 no implementa la transición nativa ni el cierre sin esa tabla.
  6. Deja el personaje como estaba: `resetCharacter()`, borra el cinturón y las runas que queden (`Od<guid>|<n>`), saca las del banco.
- **Checks nombrados:** cada fichero con líneas `in`; `pnpm --filter @dc/oracle-proxy start lint fixtures` → `OK`; tabla de formatos en el informe.
- **Test primero:** no.

### T2: parser y emisores `YFM` (SONNET, formato cerrado con goldens)

- **Lectura:** este sprint, «Paquetes `YFM`»; `packages/protocol/src/items/itemString.ts` (sprint 21, `parseEffects` y rareza); C3; goldens `fm/*` de T1.
- **Pasos:**
  1. `demonis.fm`: quita `YFM|`, aplica `decodeURIComponent` y `JSON.parse`. Si falla o `schema !== 1` → `malformed`. Resultado tipado:
     `FmPacket = { owner:number, session:string|null, seq:number|null, status:"ready"|"confirmed"|"refused"|"uncertain", notice:string|null, runes:FmRuneStock[]|null, equipment:FmEquipment[]|null, result: FmResult|null }` con `FmRuneStock = { template, inventory, bank, effect, bonus }`, `FmEquipment = { guid:number, puit:number, rarity: FmRarity }`, `FmRarity = { raw, tier, label, percent, color, reference }`, `FmResult = { object: FmObject, before: FmObject, rune:number, effect:number, outcome:"SC"|"SN"|"EC", source:"bank"|"inventory" }`, `FmObject = { guid:number, template, quantity, effects: ItemEffect[] /* sin f186 */, puit, rarity: FmRarity }`.
  2. `guid` llega como texto decimal: `Number(guid)`; si no es entero seguro → `malformed`. No depende del orden de claves (las de `Map.of` vienen en orden variable).
  3. Emisores en `out.demonis`: `fmRead()` → `YFM|S`; `fmAttempt(session, seq, objectGuid, runeTemplate, signatureGuid)` → `YFM|C|<session>|<seq>|<guid>|<rune>|<firma o 0>`; `fmClose(session)` → `YFM|X|<session>`. Lanzan si un número no cumple `^[0-9]{1,15}$`, si `session` no cumple `^[0-9a-f-]{36}$` o si la línea pasa de 250 caracteres.
- **Checks nombrados:** `parses YFM ready with runes and equipment`, `parses YFM confirmed with object before and outcome`, `strips f186 from FM object stats`, `parses YFM refused without session`, `parses YFM with keys in any order`, `rejects YFM with schema 2 as malformed`, `fmAttempt rejects line over 250 chars`, `fmAttempt formats seven fields`, golden `fm/*` en verde.
- **Test primero:** no (spec cerrada; goldens primero por la regla 9).

### T3: tabla de runas, filas de la tabla e historial (SONNET, aritmética de límites con tabla de casos)

- **Lectura:** este sprint, «Tabla estática de runas» y «Reglas de las filas»; `Demonis/00-kit/db-1.43.7/demonis_game.sql` (solo tablas `runes` e `item_template`, con `grep`); `packages/game-core/src/items/effectText.ts` (sprint 21).
- **Pasos:**
  1. Tests primero (tabla de al menos 20 casos de `buildFmRows` y 8 de `diffEffects`), salida en rojo en el informe.
  2. `tools/bot/scripts/gen-fm-runes.ts` (`pnpm --filter @dc/bot exec tsx scripts/gen-fm-runes.ts`): lee del volcado las filas de `runes` y, de `item_template`, el `statsTemplate` de cada id; escribe `runeTable.ts` ordenado por id con `{ template, name, effect, bonus, weight, tier }` (tier por la regla del escalón). Salida determinista (dos ejecuciones, mismo fichero).
  3. `runeTable.ts` exporta `FM_RUNES`, `runeTier(template)`, `runesForEffect(effect)` (ordenadas por tier) y `FM_SIGNATURE_TEMPLATE = 7508`.
  4. `rows.ts`: `buildFmRows({ reference, effects, stocks })` → `FmRow[] = { effectId, kind:"ref"|"exo"|"weapon", min:number|null, max:number|null, value:number, modif:number|null, runes:[FmRuneCell|null, FmRuneCell|null, FmRuneCell|null] }` con `FmRuneCell = { template, inventory, bank, available:boolean }`. Reglas exactas del contexto.
  5. `history.ts`: `diffEffects(before, after)` → `[{ effectId, before, after }]` solo con los cambios (valor por suma de `p1`, efectos de arma excluidos); `historyEntryFromResult(result, now)` → `{ at, kind:"attempt", outcome, runeTemplate, source, deltas, puitBefore, puitAfter, objectGuid }`; `historyEntryFromRefusal(notice, now)` → `{ at, kind:"refused", notice }`.
- **Checks nombrados:** `gen-fm-runes: 53 runes and same output twice`, `runeTier: Fo Pa Fo Ra Fo are 0 1 2`, `runeTier: Vi tiers by bonus 3 10 30`, `runesForEffect: Ga Pa alone in tier 0`, `buildFmRows: max zero means fixed value`, `buildFmRows: modif plus over max`, `buildFmRows: modif minus under min`, `buildFmRows: modif dash inside range`, `buildFmRows: exotic row after reference`, `buildFmRows: missing reference effect has value 0`, `buildFmRows: weapon effect has no runes`, `buildFmRows: cell disabled without stock`, `diffEffects: plus three chance 11 to 14`, `diffEffects: EC lists every loss`.
- **Test primero:** sí (interpreta la regla de límites y toca aritmética).

### T4: estado del taller, intenciones y conductor de la serie (SONNET, reducer y máquina con spec cerrada)

- **Lectura:** este sprint, «Paquetes `YFM`» (reglas 1 a 10) y «Comportamiento del taller»; tabla de T1 en su informe; `packages/game-core/src/state/exchange.ts` (sprint 22) y `state/craft.ts` (sprint 24); C4 y `Clock` (sprint 03).
- **Pasos:**
  1. `FmState = { skillId, expectedType, phase:"opening"|"ready"|"attempting"|"refusedLocked"|"uncertain"|"native", session:string|null, seq:number, runes, equipment, selected:{ objectGuid:number|null, runeTemplate:number|null, effectId:number|null, signatureGuid:number|null }, notice:string|null, history: FmHistoryEntry[] (máximo 200, se descartan las más antiguas), series:{ active:boolean, done:number, stopReason:null|"refused"|"exhausted"|"uncertain"|"selection"|"closed"|"user"|"session"|"timeout" }, pending:{ seq:number, sentAt:number, resent:boolean }|null, lastReadAt:number|null }`.
  2. Reducer: `exchange.create` tipo 3 con skill de la tabla de talleres crea `FmState` en `phase:"opening"`; `EV` lo borra (`null`). `demonis.fm` se ignora si `owner` no es el personaje de la sesión. Con `ready`: guarda `session`, `seq`, `runes`, `equipment` y pasa a `ready`. Con `confirmed`: lo mismo, añade la entrada al historial, cambia `selected.objectGuid` a `result.object.guid` y quita `pending`. Con `refused`: si trae `seq`, lo guarda; entrada de rechazo al historial; quita `pending`; la serie se detiene con `refused` (o `exhausted` si el aviso empieza por «Rune épuisée»). Con `uncertain`: `phase:"uncertain"`, serie detenida con `uncertain`, `pending:null`. Si la selección guardada ya no está en `equipment`, se pone a `null` y la serie se detiene con `selection`.
  3. Intenciones (`intents/fm.ts`), con el patrón de `hdvSelect` del sprint 25 (actualizan el estado local y envían si toca):
     - `fmRead` → `YFM|S`; rechazo local si no hay `FmState` (`noWorkshop`) o si `lastReadAt` está a menos de 300 ms (`tooFast`). Si en 1 s no llega respuesta, un único reenvío.
     - `fmSelectObject{guid}`, `fmSelectRune{template}`, `fmSelectEffect{effectId}`, `fmSelectSignature{guid|null}`: solo estado; cualquier cambio con la serie activa la detiene con `selection`. `fmSelectSignature` se rechaza local si el nivel del oficio del taller (`JobsState`) es < 100 (`jobLevel`).
     - `fmAttempt` → `YFM|C|<session>|<seq + 1>|<objeto>|<runa>|<firma o 0>` con `seq` = el último recibido; rechazo local si `phase !== "ready"` (`busy` o `uncertain`), sin objeto o sin runa (`selection`), o si la runa tiene `inventory + bank = 0` (`exhausted`). Pone `phase:"attempting"` y `pending`.
     - `fmSeriesStart` (requiere lo mismo que `fmAttempt`; lanza el primero), `fmSeriesStop` (motivo `user`; no toca `pending`).
     - `fmToNative` → `YFM|X|<session>` y `phase:"native"`; rechazo local si `phase` es `attempting` o `uncertain` (`locked`). `fmToModern` → `YFM|S`; rechazo local si `CraftState` (sprint 24) tiene ingredientes o `repeat` activo (`nativeBusy`). La secuencia exacta sale de la tabla de T1.
     - `fmClose` → `YFM|X|<session>` (si hay sesión) y `leaveExchange` (sprint 22), en el orden de la tabla de T1; detiene la serie con `closed`.
     - `fmClearHistory`: vacía `history` (solo vista).
  4. `series.ts`: `nextFmStep(fm, now) → { kind:"attempt" } | { kind:"resend" } | { kind:"timeout" } | null` (pura) y `attachFmSeriesDriver(session, clock)`, que se suscribe a la sesión y: tras un `confirmed` con la serie activa y existencias > 0 lanza `fmAttempt`; si las existencias quedan a 0, detiene con `exhausted`; si `pending` pasa de 5 s, reenvía **una vez** el mismo `C` (mismo `seq`, que el servidor contesta con la respuesta guardada); si pasa de 15 s, `phase:"uncertain"`, `notice` «Sin respuesta del servidor; no relances. Cierra el taller y vuelve a abrirlo.» y serie detenida con `timeout`.
  5. Héroes: el conductor detiene la serie con `session` cuando la sesión deja de ser la activa (`HeroesManager`, sprint 19); los paquetes de otras sesiones nunca tocan este estado.
- **Checks nombrados:** `fm opens on ECK3 with maging skill`, `fm ignores ECK3 with bakery skill`, `fm ignores YFM of another owner`, `fmAttempt uses last seq plus one`, `fmAttempt refused locally when exhausted`, `confirmed moves selection to new object guid`, `refused keeps reserved seq`, `uncertain blocks attempts and native switch`, `selection change stops series`, `series stops on exhausted after last rune`, `series resends same seq once after 5s`, `series times out after 15s as uncertain`, `fmRead throttled under 300ms`, `fmToModern refused while native craft has ingredients`, `EV clears fm state`, `scenario sprint26-fm reduces to snapshot`.
- **Test primero:** no.

### T5: selector de la vista (SONNET, datos para la UI sin maquetación)

- **Lectura:** este sprint, «Reglas de las filas»; `rows.ts` y `history.ts` (T3); estado de T4; selectores de inventario del sprint 21.
- **Pasos:**
  1. `selectFmView(state, lang)` → `{ jobName, jobLevel, phase, notice, object: { guid, templateId, name, iconRef, level, puit, rarity } | null, rows: FmRow[] con text (de formatEffect), selectedEffectId, runeLabel: string|null, signature:{ guid, available:boolean, reason?:"level"|"missing" }, runesGrid: [{ template, name, inventory, bank, total, selected }] (orden por nombre), equipmentGrid: [{ guid, templateId, name, iconRef, rarity, selected }] (orden del servidor), history: [{ id, outcome|null, title, lines: string[], tone:"sc"|"sn"|"ec"|"refused" }], canAttempt, canSeries, seriesActive, canNative, kamas, pods }`.
  2. Textos del historial en español (`packages/ui/src/i18n/es.json`, claves `fm.*`): título `"<SC|SN|EC> · <nombre de la runa>"`; una línea por delta `"<+N|-N> <texto del efecto> (<antes> → <después>)"`; línea final `"Pozo: <antes> → <después> · <Banco|Inventario>"`. Los rechazos: título «Rechazado» y el `notice` tal cual (llega en francés; se muestra sin traducir).
  3. `iconRef` = referencia de icono del objeto que ya usa el inventario del sprint 21 (no se resuelven URL aquí).
- **Checks nombrados:** `selectFmView: rows carry effect text`, `selectFmView: rune label from lang`, `selectFmView: signature unavailable under level 100`, `selectFmView: history lines for confirmed SC`, `selectFmView: canNative false while attempting`.
- **Test primero:** no.

### T6: ventana del taller moderno (OPUS, UI densa con referencia `forgemagie-moderne.png`)

- **Lectura:** `Demonis/docs/screenshots/forgemagie-moderne.png`; `docs/design-system.md`; este sprint, «Comportamiento del taller»; `selectFmView` (T5); ventana `craft` del sprint 24 (T8).
- **Maqueta** (unidades lógicas del lienzo 1280×800; la ventana se coloca sobre el mundo, a la derecha del chat):
  1. `<Window id="fm" title="Forjamagia" width={960} height={610}>`. A la izquierda del botón cerrar, botón `primary` «Componentes especiales» (altura 28, pastilla `--radius-l`).
  2. Cuerpo con relleno 12 en tres columnas: izquierda 216, centro 504, derecha 192, separadas 12.
  3. **Izquierda**: banderín «Historial» (cabecera 36 en `--c-wood-800`, texto `--c-text-inverse`) con botón `primary` pequeño «Vaciar los logs»; lista de 300 de alto con tarjetas: icono de runa 32, título en color de resultado (SC `--c-ok`, SN `--c-text`, EC `--c-danger`, rechazo `--c-text-muted`), líneas de delta en verde (ganancia) o rojo (pérdida), línea de pozo en `--c-text-muted`; la más reciente arriba. Debajo, banderín «Runas» y rejilla de 5 columnas de `ItemSlot` tamaño `s` (32) con la cantidad total; tooltip «Inventario: N · Banco: M»; la seleccionada con marco `--c-accent-soft`; altura 230 con scroll.
  4. **Centro**, de arriba abajo: tarjeta del objeto (130): icono 72, nombre (`--fs-l`), «Magia residual» y el pozo debajo (`--fs-xl`), y a la derecha dos ranuras de 48 con etiqueta encima «Runa» y «Firma»; la de firma deshabilitada con tooltip «Necesitas el oficio a nivel 100» si no procede. Fila de botones (44): «Fusionar una vez» y «Fusionar todo» (`primary`, la mitad del ancho cada uno); con la serie activa, «Fusionar todo» pasa a «Detener (N)» (`danger`). Línea de 24 con el nombre de la runa elegida. Tabla: cabecera 32 en `--c-wood-800` con columnas Min 44, Max 44, Efectos (resto), Modif 48, Runa 44, Pa 44, Ra 44; filas de 48 alternas `--c-parch-300`/`--c-parch-400`; la fila del efecto elegido en `--c-accent-soft`; Modif en verde si es `+`, rojo si es `-`; celdas de runa con `ItemSlot` `s` (cantidad o «-» deshabilitado); scroll propio. Pie de 24 con el `notice` del servidor o «Runas leídas del inventario y del banco».
  5. **Derecha**: banderín «Equipamientos» y rejilla de 4 columnas de `ItemSlot` de 40 con marco de rareza (solo los de `equipmentGrid`), scroll; pie con barra de pods (`Gauge` `pods`) y kamas con separador de miles.
- **Interacciones:** clic en un equipamiento lo elige; clic en una runa de la rejilla la elige y resalta su fila; clic en una fila elige el efecto sin fusionar; clic en una celda Runa/Pa/Ra elige esa runa; clic en la ranura Firma alterna la firma 7508 del inventario; `Enter` con el foco en la ventana = «Fusionar una vez» (atajo `MERGE_RUNE` del sprint 30, por defecto sin tecla); `Esc` cierra (llama `fmClose`).
- **Estados:** abriendo (esqueleto en tabla y rejillas), sin objeto («Elige un equipamiento admisible»), sin runa (botones deshabilitados con tooltip «Elige una runa»), listo, intento en curso (botones bloqueados y spinner en «Fusionar una vez»), serie en curso (contador), serie detenida (aviso con el motivo: «Runa agotada», «Rechazado: …», «Selección cambiada», «Sin respuesta»), rechazo (franja `--c-danger` con el `notice`), incierto (velo sobre el centro con el `notice` y solo «Cerrar» activo), sin equipamientos admisibles («No tienes equipamientos para este taller»).
- **Checks nombrados:** `FmWindow selects rune from tier cell`, `FmWindow row click does not attempt`, `FmWindow series button turns into stop`, `FmWindow uncertain leaves only close`, `FmWindow signature disabled under level 100`, `FmWindow history newest first`; capturas `sprint26-fm-ready.png`, `sprint26-fm-history.png`, `sprint26-fm-series.png`, `sprint26-fm-uncertain.png` aprobadas (umbral 1 %), comparadas con `forgemagie-moderne.png` y con las diferencias aceptadas anotadas en el informe.
- **Test primero:** no.

### T7: transición con el taller nativo (SONNET, pegamento entre ventanas con maqueta cerrada)

- **Lectura:** ventana `craft` del sprint 24 (T8); `docs/design-system.md`; intenciones `fmToNative`/`fmToModern` (T4); tabla de T1.
- **Pasos:**
  1. Con `phase:"native"` se oculta `fm` y se muestra `craft` del sprint 24 con un botón `primary` «Taller moderno» en su pie (a la izquierda de «Fabricar»); deshabilitado con tooltip «Retira los componentes y detén la serie» si `fmToModern` lo rechazaría.
  2. Cerrar cualquiera de las dos ventanas llama a `fmClose`.
  3. Mientras existe `FmState`, el `craft` del sprint 24 no se abre solo con `ECK3`: lo decide `phase`.
- **Checks nombrados:** `CraftWindow shows modern button in fm native phase`, `CraftWindow modern button disabled with ingredients`, `fm and craft never visible together`; captura `sprint26-fm-native.png` aprobada.
- **Test primero:** no.

### T8: e2e del taller moderno (SONNET, test contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot (`resetCharacter`, `pnpm bot admin`); informe de T1 (mapa, celda, skill y oficio).
- **Pasos:** `tools/bot/e2e/sprint26-fm.e2e.ts` con `dctest1`: preparación por consola admin como en T1 (oficio, XP, cinturón, 3 «Rune Cha» en inventario y 1 en el banco con las intenciones del sprint 22); `useObject{cell, skillId:164}` (sprint 14) → `ECK3` → `fmRead` → `ready` con el cinturón en `equipment`; `fmAttempt` → `confirmed` con `outcome` válido y `source:"inventory"`; `fmSeriesStart` → la serie sigue hasta consumir las del inventario y la del banco (última respuesta con `source:"bank"`) y termina con `stopReason:"exhausted"`; comprueba que `seq` es consecutivo en todos los `C` enviados; `fmClose` → `EV`. Deja el personaje como estaba (borra el cinturón y las runas, `resetCharacter()`).
- **Checks nombrados:** `pnpm test:e2e -- sprint26` con `1 passed`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parses YFM *`, `fmAttempt *` | `packages/protocol/test/packets/fm.test.ts` | Formato `YFM` |
| Golden `fm/*` | `packages/protocol/test/golden` | Ida y vuelta |
| `gen-fm-runes: *`, `runeTier: *`, `runesForEffect: *` | `packages/game-core/test/fm/runeTable.test.ts` | Escalones de runa |
| `buildFmRows: *`, `diffEffects: *` | `packages/game-core/test/fm/rows.test.ts` | Min/Max/Modif e historial |
| Checks de T4 | `packages/game-core/test/state/fm.test.ts`, `test/fm/series.test.ts` | Estado, seq y serie |
| `selectFmView: *` | `packages/game-core/test/selectors/fm.test.ts` | Vista |
| Componentes T6 y T7 y capturas `sprint26-*.png` | `packages/ui/test/fm`, `apps/desktop/e2e/visual` | UI |
| `sprint26 modern fm` | `tools/bot/e2e/sprint26-fm.e2e.ts` | Intentos reales y runa de banco |

## Criterios de aceptación

```bash
pnpm check
pnpm test:ui -- sprint26       # 5 capturas aprobadas
pnpm test:e2e -- sprint26      # 1 passed
```

El informe incluye la salida en rojo de T3, la tabla de formatos de T1 y la salida de `gen-fm-runes`.

## Fuera de alcance

- Reglas de la forjamagia (probabilidades, pesos, pozo, exóticos): todo en el servidor; el cliente no las calcula ni las estima.
- Taller nativo de forjamagia y pociones de arma, rareza y reinicio: sprint 24 (ventana `craft`), sin reglas propias.
- Forjamagia entre dos jugadores (taller seguro `ER12`/`ER13`): backlog.
- Reconciliación tras `uncertain`: la hace el servidor; el cliente solo bloquea y explica.

## Trampas conocidas

- **`S` demasiado rápido no responde**: el servidor calla si llegan dos `S` en menos de 250 ms. No confundir el silencio con un fallo.
- **El guid del objeto puede cambiar** tras un intento si la pila tenía más de una unidad: usar siempre `object.guid` de la respuesta.
- **`seq` reservado en rechazos**: tras un `refused` con sesión, el siguiente es `seq + 1` del `refused`, no del último `confirmed`.
- **`unsafe` no se arregla con `S`**: tras `uncertain`, mismo taller y misma conexión conservan la sesión rota. Hay que cerrar el taller.
- **Paquetes nativos antes de la respuesta**: `OCO`, `OQ`, `Ec`, `Em`, `IO` y `JX` llegan justo antes del `YFM` confirmado y los reducen los sprints 21 y 24; el taller nativo no debe abrirse ni reaccionar visualmente a ellos mientras `phase !== "native"`.
- **`guid` en el JSON es texto decimal**, como el resto de paquetes que no son la lista de inventario (sprint 21: la lista va en hex).
- **`rarity.reference` ya viene escalada**: no volver a aplicar el porcentaje de rareza sobre ella.
- **`f186` en `stats`** no es un efecto: se quita antes de construir filas y deltas.
- **`notice` en francés**: llega con tildes codificadas en UTF-8; se decodifica con `decodeURIComponent`, nunca con `unescape`.
- **Efectos negativos**: una tirada que pasa por debajo de 0 puede llegar como el efecto negativo correspondiente (otro id). Se muestra como fila exótica; T1 anota si aparece.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Secuencia exacta de «Componentes especiales», «Taller moderno» y cierre (si el Flash manda `YFM\|X` y en qué orden con `EV`) | Resuelta (revisión final, 24-oct-2026), provisional hasta capturar el Flash | Sin Flash, T1 midió lo que admite el servidor y se sigue eso: «Componentes especiales» manda `YFM\|X\|<sesión>` sin `EV`; «Taller moderno» exige la mesa nativa vacía (tras cada intento el servidor deja en ella el objeto, `JobAction.java:1807`) y manda `YFM\|S`, que trae token nuevo; el cierre manda `YFM\|X\|<sesión>` antes de `EV` (después de `EV` el servidor ya no borra la sesión). Lo comprueba el e2e `sprint26 fm native round trip` |
| 2 | ¿La serie se detiene al cambiar de héroe visible o sigue en segundo plano? La doc dice que el «cambio de personaje» la detiene | Bajo | Se detiene (`stopReason:"session"`): `attachFmDrivers` avisa con `setActive(false)` al cambiar la sesión activa (test `series stops with session when Heroes switches the active session`); el usuario puede pedir que siga en segundo plano más adelante |
| 3 | ¿La tabla estática de runas se genera desde el volcado SQL del kit o se lee del servidor vivo? | Bajo | Volcado `00-kit/db-1.43.7/demonis_game.sql`, fichero generado y versionado (`gen-fm-runes`). El `effect` que manda el servidor en `runes` gana en la rejilla de runas y en la selección; las celdas Runa/Pa/Ra salen de la tabla. El aviso por discrepancia no está hecho (backlog); en el e2e no hubo ninguna |
| 4 | Plazos locales de la serie (reenvío a 5 s, incierto a 15 s) | Resuelta (revisión final, 24-oct-2026) | Se mantienen 5 s y 15 s: el e2e midió unos 55 ms por respuesta (61, 55, 50 y 51 ms en T8; 58, 50, 49 y 55 ms en la revisión final), unas 100 veces menos que el reenvío |
