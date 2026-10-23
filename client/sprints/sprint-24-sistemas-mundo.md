# Sprint 24: sistemas del mundo (zaap y zaapi, oficios y artesanía, monturas, casas, cofres con código y cercados)

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (capturas, protocolo `W*`, `J*`/`Ec`/`EMR`, `R*`/`Ee`/`Ef`, `h*`, `K*`, reducers e intenciones; ventanas de zaap, taller, montura, cercado, casa y teclado de código) |
| Revisión | SONNET por tarea en T7 a T11; OPUS final del sprint |
| Depende de | 21 (inventario y oficios `JS`/`JX`), 22 (máquina de intercambio, cofres y banco), 23 (gremio y derechos para casas y cercados) |
| Carril | Serie |
| Acerca al modo Héroes | No directamente. Nota: el zaap y el zaapi del maestro arrastran a sus seguidores en el servidor (`client/Player.java:5603-5608, 5761-5767`); el seguimiento del sprint 20 no tiene que volver a mandarlos |

## Objetivo

Al terminar, una sesión puede viajar por zaap y zaapi con la lista y el coste correctos, guardar su posición, recolectar con la barra de progreso y la cantidad obtenida, abrir un taller y fabricar (una vez o en serie) con un libro de recetas filtrado por oficio y casillas, ver y gestionar su montura (montar, renombrar, XP donada, castrar, liberar), usar un cercado (establo, cercado y certificados), entrar en casas con o sin código, comprar y vender casas y cercados, y abrir cofres con código. Se comprueba con goldens, tests de reducers y reglas, capturas aprobadas de ocho ventanas y estados y `pnpm test:e2e -- sprint24`.

## Contexto mínimo

### Maqueta aprobada (manda sobre las maquetas de texto de este sprint)

Aprobada por el usuario en octubre de 2026 (índice y decisiones globales en `docs/maquetas/README.md`). Si el texto de una tarea y la maqueta no coinciden en lo visual, manda la maqueta; los datos y las reglas de protocolo siguen saliendo del Java de Demonis.

Taller v12, mapa del mundo v13 y monturas v15 (20-oct-2026). Capturas `docs/maquetas/capturas/24-taller-{yunque,horno}.webp`, `24-mapa-del-mundo.webp`, `24-montura.webp` y `24-establo-cercado.webp`; comportamiento en `docs/maquetas/fuente/job/oficios.js`, `menu/menus.js` y `ride/monturas.js`.

- **Taller:** título «Taller · <objeto interactivo>»; cabecera con el medallón, la habilidad y «<oficio> nivel N · N casillas»; las casillas del nivel sobre fondo de madera; el resultado reconocido en verde («<objeto>, éxito 100 %, N XP por objeto»), «Combinación desconocida» en rojo o «Pon los ingredientes»; «Repetir» con −, +, «Máx. N»; «Vaciar» y «Fabricar» con barra de progreso por unidad; a la derecha, los ingredientes de la bolsa que sirven en ese taller (clic pone uno, Mayús + clic diez). Tras fabricar, el taller se vacía y muestra «Fabricado: N × <objeto>». XP por fabricación: `Formulas.calculXpWinCraft` por `rate.job`; casillas como en el sprint 21.
- **Mapa del mundo (M):** canvas con las casillas exteriores del continente (lang `maps`: `MA.m` x, y y subárea; sin mazmorras ni interiores), una tinta por zona y borde entre zonas, mar alrededor y nombres de zona; arrastrar mueve, la rueda hace zoom (50 % a 250 %), doble clic pone una marca; panel lateral con «Estás en», lo que hay bajo el ratón (subárea, zona y coordenadas), capas (mi posición, misiones en curso, nombres de zona), «Ir a» unas coordenadas y «Centrar en mí».
- **Montura (D):** muñeco del dragopavo teñido con los colores de su raza (`RI` de lang `rides`; zonas `c_peau`, `c_ray` y `c_patte` del sprite 7002; `-1` deja el color original); nombre renombrable, raza y sexo; «Montar» / «Desmontar» y «Al establo»; nivel y XP, «Le das el N % de tu XP» (0 a 90), barras de energía, madurez, amor y resistencia, barra de serenidad con las zonas agresiva / equilibrada / serena, cansancio, reproducción y pods; capacidades (`RIA`) con su descripción en tooltip y bonus al montarla.
- **Establo y cercado:** columnas Establo, Cercado (ocupación y objetos de crianza) y Certificados, y el detalle de la montura elegida con «Equipar», «Al establo», «Al cercado» y «Certificado»; insignia «fecundable».

Regla general: antes de crear un parser, buscar su prefijo en `PACKET_TABLE` (los sprints 21 y 22 crearon `job.*`, `exchange.*` e `item.*`); si existe, se amplía.

### Ampliaciones de contratos

- **Ampliación de C3**: kinds `zaap.list` (`WC`), `zaap.close` (`WV`), `zaap.error` (`WUE`), `zaap.zaapiList` (`Wc`), `zaap.zaapiClose` (`Wv`), `job.craftResult` (`Ec`), `job.craftMove` (`Em`), `job.craftRepeat` (`EA`/`Ea`, formato de T1), `job.harvest` (acción `GA;501`, si el sprint 14 no la tiene), `info.quantity` (`IQ`), `info.objectSign` (`IO`), `mount.equipped` (`Re`), `mount.description` (`Rd`), `mount.ride` (`Rr`), `mount.xp` (`Rx`), `mount.name` (`Rn`), `mount.park` (`Rp`), `mount.parkSale` (`RD`), `mount.parkClose` (`Rv`), `exchange.stableMove` (`Ee`), `exchange.parkMove` (`Ef`), `house.properties` (`hP`), `house.owned` (`hL`), `house.saleDialog` (`hC`), `house.saleSet` (`hS`), `house.close` (`hV`), `house.guild` (`hG`), `house.code` (`K*`).
- **Ampliación de C4**: `SessionState.world: WorldSystemsState = { zaap: ZaapState | null, craft: CraftState | null, mount: MountState, park: ParkState | null, houses: ReadonlyMap<number, HouseInfo>, codePad: CodePadState | null, harvest: HarvestState | null }`. Intenciones nuevas en `intents/zaap.ts`, `intents/craft.ts`, `intents/mount.ts`, `intents/house.ts`.
- **Ampliación de `LangData`**: familias `crafts` (`CR`), `skills` (`SK`), `jobs` (`J`), `interactiveobjects` (`IO`), `houses` (`H`), `rides` (`RI`/`RIA`) y `maps` (`MA`), del sprint 06 (A §5.2).

### Habilidades sobre objetos del mapa (VERIFICADO `area/map/GameCase.java:908-1222`)

El clic en el objeto y el envío `GA500<celda>;<skill>` son del sprint 14. Este sprint solo reacciona a lo que el servidor manda después:

| Skill | Qué hace | Respuesta |
|---|---|---|
| 44 | Guardar posición en el zaap | `Im06` (comprobar en T1) |
| 114 | Usar zaap | `WC…` (`:1013-1016`) |
| 157 | Zaapi | `Wc…` (`:1018-1049`) |
| 175 | Entrar en el cercado | `ECK16…` (`client/Player.java:4781-4837`) o `Im120`/`Im1101` |
| 176 / 177 / 178 | Comprar, vender o cambiar precio del cercado | `RD<mapa>\|<precio>\|0` o `Im196`/`Im197`/`Im1135`/`Im198`/`Im194`/`Im195` (`:1072-1107`) |
| 81 / 84 / 97 / 98 / 108 | Cerrar con código, entrar, comprar, vender, cambiar precio de casa | `KCK1\|8`, entrada o `KCK0\|8`, `hCK<id>\|<precio>` (`:1120-1208`) |
| 104 / 105 / 153 | Abrir cofre, ponerle código, abrir cofre de casa | código o almacén (`ECK5`, sprint 22) |
| 170 | Libro de artesanos | `ECK14\|2;11;13;…` (`:1209-1213`) |
| 181 | Machacadora | `ECK3\|8;181` (`:1214-1218`) |
| oficio | Recolección o taller (`JobConstant.isJobAction`) | `GA;501` + `GDF`, o `ECK3` (`:926-941`; `job/JobAction.java:176, 187`) |

### Zaap y zaapi (VERIFICADO)

- S→C `WC<mapaGuardado>|<mapa>;<coste>|<mapa>;<coste>…` (`common/SocketManager.java:2245-2249`; `client/Player.java:5319-5343`). El **primer campo es el mapa de guardado**, no el actual. Solo se listan zaaps conocidos de la misma superárea. Coste = `|10 × (|x2−x1| + |y2−y1| − 1)|` y 0 para el mapa actual (`common/Formulas.java:1105-1109`). Ejemplo: `WC7411|7411;0|4263;90|7438;30`.
- C→S `WU<idMapa>` (`game/GameClient.java:10051-10066`). Si va bien: teletransporte (`GDM`…), `As` (kamas) y `WV` (`client/Player.java:5611-5655`). Errores: `WUE`, o **silencio** si no hay kamas, si es el mapa actual o si el zaap no se conoce (`:5615-5624`). C→S `WV` cierra (`:5739-5744`).
- S→C `Wc<mapaActual>|<mapa>;<precio>|<mapa>;<precio>|…|` con **`|` final** (cada elemento acaba en `|`; `area/map/GameCase.java:1036-1046`). Precio 20, o 10 si la alineación coincide con la ciudad. C→S `Wu<idMapa>` (`GameClient.java:10069-10083`; rechazado con `Im183` si deshonor ≥ 2); S→C `Wv` al cerrar o al viajar. C→S `Wv` cierra.
- Nombres de destino: `lang.maps.MA.m[id] = {x, y, sa}` → `MA.sa[sa].n` y `MA.a[MA.sa[sa].a].n`.

### Artesanía y recolección (VERIFICADO salvo lo marcado)

| Dir | Paquete | Formato | Fuente |
|---|---|---|---|
| S→C | `ECK3` | `ECK3\|<casillas>;<skill>` (abre el taller) | `job/JobAction.java:176, 187` |
| C→S | `EMO+`/`EMO-` | `EMO+<guid decimal>\|<cantidad>` (añade ingrediente); el servidor acepta varios en uno: `EMO+a\|n+b\|m` | `game/GameClient.java:4773-4810` |
| C→S | `EK` | fabricar | `GameClient.java:3708-3716` |
| C→S | `EMR<n>` / `EMr` | repetir `n` veces / interrumpir la serie | `GameClient.java:4811-4824` |
| C→S | `EL` | volver a poner los ingredientes de la última receta | `GameClient.java:3966-3970` |
| S→C | `Ec` | `EcK;<plantilla>` hecho; `EcEI` receta no válida; `EcEF` fallo | `job/JobAction.java:337-747` |
| S→C | `Em` | `EmKO+<guid>\|1\|<plantilla>\|<efectos con # en vez de ;>` (objeto creado en la casilla de resultado) | `JobAction.java:451, 549, 602` |
| S→C | `IO` | `IO<idJugador>\|+<plantilla>` (éxito) / `IO<idJugador>\|-[<plantilla>]` (fallo), al mapa | `SocketManager.java:1947-1951` |
| S→C | `GA;501` | `GA<id>;501;<idJugador>;<celda>,<duraciónMs>,<x>` (recolección en curso) | `GameCase.java:994-997` |
| S→C | `IQ` | `IQ<idJugador>\|<cantidad>` (cantidad recolectada) | `SocketManager.java:1768-1772` |
| S→C | `JX` | `JX\|<oficio>;<nivel>;<xpMin>;<xp>;<xpMax>;\|…` | `SocketManager.java:1864-1871` |
| S→C | `JN` | `JN<oficio>\|<nivel>` | `SocketManager.java:1774-1778` |

- Los ingredientes que el servidor confirma, la respuesta a `EMR` y el aviso de fin de serie se capturan en T1 (**INFERIDO** que son `EMKO+`/`EA`/`Ea`).
- Demonis no exige herramienta (`DemonisJobs.TOOLLESS`, `GameClient.java:5441`).
- Recetas: `lang.crafts.CR[idResultado] = [[idIngrediente, cantidad], …]`; habilidades: `lang.skills.SK[id] = {d, j, io, c}` (`c` = lista de resultados; comprobar en T2). Una receta cabe si su número de ingredientes ≤ casillas del `ECK3`.
- Objetos de taller que no admiten ingredientes: ligados (`isAttach`), obvijevan o mimibiote (`GameClient.java:4790-4803`, el servidor manda un `cs` y no hace nada).

### Monturas (VERIFICADO salvo lo marcado)

- Montura serializada (`entity/mount/Mount.java:1136-1138`), campos separados por `:`:
  `<id>:<color>:<ancestros>:,,<capacidades>:<nombre>:<sexo>:<xp>,<xpMin>,<xpMax>:<nivel>:<montable true/false>:<podsMax>:<salvaje>:<resistencia>,10000:<madurez>,<madurezMax>:<energía>,<energíaMax>:<serenidad>,-10000,10000:<amor>,10000:<horasDesdeFecundación o -1>:<fecunda>:<efectos>:<cansancio>,240:<reproducciones>,20:`
- `Re+<montura>` montura equipada; `Re-` ninguna; `ReEr` error (`SocketManager.java:247-255`; `GameClient.java:9847-9855`).
- `Rd<montura>` descripción (respuesta a `Rd<id>|<tiempo>` y `Rp<id>`; `GameClient.java:9762-9770`).
- `Rr+`/`Rr-` montado o no (`SocketManager.java:2076-2079`; formato exacto en T1). `Rx<porcentaje>` XP donada. `Rn<nombre>`.
- C→S: `Rd<id>|<tiempo>`, `Rp<id>`, `Rf` liberar, `Rn<nombre>`, `Rr` montar o desmontar, `Rx<0..90>` XP donada, `Rc` castrar, `Ro<celda>` retirar objeto del cercado (`GameClient.java:9707-9860`).
- Cercado (skill 175): `ECK16|<establo>~<cercado>` con monturas separadas por `;` (`client/Player.java:4799-4836`); a los 500 ms, `Ee~<montura>` por cada montura propia de tamaño 50 (bebés). Movimientos C→S `Er<c><id>` (`C` certificado → establo, `c`, `g`, `p`, `f`; T1 captura el resto, `GameClient.java:5179+`) y `Ef<c><id>` (`GameClient.java:5326+`); respuestas `Ee<c><datos>` y `Ef<c><datos>` (`SocketManager.java:676-680, 2092-2100`).
- `Rp<mapa>|<dueño>;<precio>;<tamaño>;<objetosMax>;<nombreGremio>;<emblema>;0` (sin gremio: `…;<objetosMax>;;;0`) al entrar en un mapa con cercado (`SocketManager.java:1983-2003`). `RD<mapa>|<precio>|0` abre compra o venta; C→S `Rb` comprar, `Rs<precio>` vender, `Rv` cerrar; S→C `Rv`.

### Casas, cofres y códigos (VERIFICADO)

- `hP<id>|<pseudoDueño>;<0|1 en venta>[;<nombreGremio>;<emblema>]` por cada casa del mapa al entrar (`game/world/HouseManager.java:35-79`); sin dueño, `hP<id>|;0`.
- Al dueño, además: `hL+|<id>;<acceso>;<0|1>;<precio>` (`HouseManager.java:80-90`).
- `hCK<id>|<precio>` abre el diálogo de compra o venta (`area/map/entity/House.java:156-170`). C→S `hB<precio>` comprar (el servidor ignora el argumento), `hS<precio>` poner en venta → `hV` + `hSK<id>|<precio>`; `hV` cerrar; `hQ<id>` salir o expulsar; `hG[+|-|<derechos>]` casa de gremio → `hG<id>[;…]` (`GameClient.java:8268-8296`; `HouseManager.java:160-182, 272-275`).
- Código: `KCK0|8` pide el código para entrar (8 cifras); `KCK1|8` pide el nuevo código; `KKE` código erróneo; `KV` cerrar (`House.java:56-68, 145-184`; `Trunk.java:38-190`). C→S `KK0|<código>` enviar, `KK1|<código>` cambiar, `KV` cerrar (`GameClient.java:8422-8460`). Ojo: `KK0|<n>` también se usa para repartir `n` puntos de característica cuando el servidor abrió el teclado para eso (`savestat`); el cliente solo lo envía cuando él abrió el teclado de casa o cofre.
- Nombres de casas: `lang.houses.H.h[id] = {n, d}`.

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/zaap/*.jsonl`, `job/*.jsonl`, `mount/*.jsonl`, `house/*.jsonl` | Capturas (T1) |
| `fixtures/scenarios/sprint24-world.jsonl` | Escenario de réplica |
| `packages/protocol/src/packets/{zaap,craft,mount,house}.ts` | Parsers y emisores |
| `packages/game-core/src/state/{zaap,craft,mount,park,house}.ts` | Reducers y selectores |
| `packages/game-core/src/intents/{zaap,craft,mount,house}.ts` | Intenciones |
| `packages/game-core/src/craft/recipes.ts` | Índice de recetas |
| `packages/ui/src/panels/{zaap,craft,mount,park,house}/*` | Ventanas |
| `packages/ui/test/*.test.tsx`, `apps/desktop/e2e/visual/sprint24-*.spec.ts` | Componentes y capturas |
| `tools/bot/e2e/sprint24-world.e2e.ts` | E2E |
| `sprints/reports/sprint-24.md` | Informe |

## Tareas

### T1: capturas de zaap, taller, montura, cercado y casa (SONNET, captura con el oráculo y el bot)

- **Lectura:** `tools/oracle-proxy/CAPTURAS.md`; C9; este sprint («Habilidades sobre objetos», tablas de zaap, artesanía, monturas y casas).
- **Pasos:**
  1. Elige en la BD local (`127.0.0.1:3307`) un mapa con zaap, un mapa de Bonta o Brakmar con zaapi, un taller de un oficio de nivel 1 (por ejemplo panadero), un recurso recolectable cercano, un cercado público y una casa en venta con cofre. Anota mapas, celdas y skills en el informe.
  2. Graba: `zaap/save-list-use.jsonl` (skill 44, skill 114, `WC`, `WU`, `GDM`, `As`, `WV`), `zaap/use-error.jsonl` (sin kamas: silencio; destino roto si existe: `WUE`), `zaap/zaapi.jsonl` (skill 157, `Wc`, `Wu`, `Wv`), `job/harvest.jsonl` (`GA;501`, `GDF`, `IQ`, `JX`), `job/craft-once.jsonl` (`ECK3`, `EMO+`, respuestas, `EK`, `EcK`, `EmKO+`, `IO`), `job/craft-fail.jsonl` (`EcEI` con receta inexistente), `job/craft-repeat.jsonl` (`EMR5`, respuestas, `EMr` a mitad), `job/replay.jsonl` (`EL`).
  3. Monturas: dale una montura a `dctest1` con la consola admin (busca el comando en `command/CommandAdmin.java` y anótalo) y graba `mount/equipped.jsonl` (`Re+`, `Rr` dos veces, `Rx50`, `Rn<nombre>`, `Rd`), `mount/park.jsonl` (skill 175, `ECK16`, `Ee~`, movimientos `Er*` y `Ef*` en las cuatro direcciones con su respuesta), `mount/park-sale.jsonl` (skill 176 en cercado público: `Im196`).
  4. Casas: `house/map-enter.jsonl` (`hP`, `hL+` si el personaje es dueño), `house/buy.jsonl` (skill 97, `hCK`, `hB`, `hV` y el `hP` nuevo; con la consola admin para tener kamas), `house/code.jsonl` (skill 81, `KCK1|8`, `KK1|12345678`; salir; skill 84 con otra cuenta, `KCK0|8`, código erróneo `KKE`, correcto), `house/sell.jsonl` (`hS`, `hSK`), `house/trunk-code.jsonl` (skills 105 y 104).
  5. En el informe, una tabla con el formato **exacto** (campo a campo, ejemplo y método Java) de: respuestas a `EMO+` en el taller, `EMR`/`EMr`, `Rr`, `Er*`, `Ef*`, `Ee`, `Ef`, y el `Im` de guardar posición. T3 y T4 no empiezan sin esa tabla.
  6. Devuelve todo a su estado: vende la casa, libera la montura de prueba, `resetCharacter()`.
- **Checks nombrados:** cada fichero con líneas `in`; `oracle-proxy lint fixtures` en verde; tabla de formatos en el informe.
- **Test primero:** no.

### T2: zaap y zaapi en el núcleo (SONNET, reducer con spec cerrada)

- **Lectura:** este sprint, «Zaap y zaapi»; C3 y C4; `fixtures/golden/zaap/*` (T1); A §5.2 (fila `maps`).
- **Pasos:**
  1. Parsers `zaap.list` → `{ saveMapId, entries:[{mapId, cost}] }`; `zaap.zaapiList` → `{ currentMapId, entries:[{mapId, price}] }` (ignora el vacío final); `zaap.close`, `zaap.zaapiClose`, `zaap.error`.
  2. `ZaapState = { kind:"zaap"|"zaapi", saveMapId?, currentMapId, entries, pending: number|null, error: string|null } | null`. `WC`/`Wc` abren; `WV`/`Wv` cierran; `WUE` pone `error="Destino no disponible"` y `pending=null`; un `GDM` mientras `pending` cierra.
  3. Selector `selectZaapView(state, lang)`: filas `{ mapId, name: "<área> (<subárea>)", coords:"[x, y]", cost, affordable, current, isSave }` ordenadas por área y nombre.
  4. Intenciones: `useZaap{mapId}` (`WU`; rechaza local si el coste > kamas o si es el actual: `reason:"kamas"|"current"`), `useZaapi{mapId}` (`Wu`, misma regla con el precio), `closeZaap` (`WV` o `Wv` según `kind`).
  5. Regla de silencio: si tras `WU` no llega `GDM` ni `WUE` en 5 s, `pending=null` y `error="El servidor no respondió"`.
- **Checks nombrados:** `parses WC first field as save map`, `parses Wc with trailing pipe`, `rejects zaap without kamas locally`, `clears pending on GDM`, `times out silent WU`, golden `zaap/*` en verde.
- **Test primero:** no.

### T3: artesanía y recolección en el núcleo (SONNET, reducer y reglas de recetas)

- **Lectura:** este sprint, «Artesanía y recolección»; tabla de formatos de T1 en su informe; `packages/game-core/src/state/exchange.ts` (sprint 22); A §5.2 (filas `crafts`, `skills`, `jobs`).
- **Pasos:**
  1. Tests primero de `recipes.ts` con el JSON de lang real.
  2. Parsers `job.craftResult` (`{ ok:true, templateId } | { ok:false, reason:"invalid"|"failed" }`), `job.craftMove` (objeto creado), `job.craftRepeat` (formato de T1), `info.quantity`, `info.objectSign`, `job.harvest` (`{ actorId, cell, durationMs }`).
  3. `CraftState = { skillId, slots, ingredients: Map<guid, qty>, result: { templateId, guid? } | { failed:true } | null, repeat: { total, done } | null, lastRecipe: Map<templateId, qty> | null }`; se abre con `ECK3` y se cierra con `EV` (sprint 22).
  4. `recipes.ts`: `recipesForSkill(skillId, lang)`; `matchRecipe(ingredients por plantilla, lang)` → plantilla resultado o `null`; `craftableCount(recipe, inventario)`; filtro por casillas (`ingredientes ≤ slots`).
  5. `HarvestState = { cell, startedAt, durationMs } | null` por el `GA;501` propio; termina con `IQ` (guarda `lastGain`) o con otro `GA`.
  6. Intenciones: `addIngredient{guid, quantity}` (`EMO+`), `removeIngredient{guid, quantity}` (`EMO-`), `craft` (`EK`, rechaza local si no hay ingredientes), `craftRepeat{times}` (`EMR<n>`, 1 a 999), `stopRepeat` (`EMr`), `replayLastCraft` (`EL`, solo si `lastRecipe`).
- **Checks nombrados:** `recipesForSkill: bakery skill lists bread`, `matchRecipe: exact ingredients only`, `craftableCount: limited by scarcest ingredient`, `reduces craft once golden`, `reduces craft fail EcEI`, `tracks repeat progress`, `harvest ends on IQ`, golden `job/*` en verde.
- **Test primero:** sí (interpreta recetas y casillas).

### T4: monturas y cercado en el núcleo (SONNET, parsers de campos fijos)

- **Lectura:** este sprint, «Monturas»; tabla de formatos de T1; C3 y C4; `fixtures/golden/mount/*` (T1).
- **Pasos:**
  1. `parseMount(s)` con los campos del contexto → `Mount = { id, color, ancestors, capacities:number[], name, sex, xp:{cur,min,max}, level, mountable, podsMax, wild, stamina, maturity:{cur,max}, energy:{cur,max}, serenity, love, fecundHours, fecund, effects, tiredness, reproductions }`. Un campo que no sea número donde se espera → `malformed`, sin excepción.
  2. `MountState = { equipped: Mount|null, riding: boolean, xpShare: number, lastDescription: Mount|null }`; `ParkState = { mapId, owner, price, size, maxObjects, guild:{name, emblem}|null, stable: Mount[], paddock: Mount[] } | null` (`Rp` rellena la cabecera; `ECK16` las listas; `Ee`/`Ef` las mueven).
  3. Intenciones: `toggleRide` (`Rr`), `setMountXpShare{percent}` (`Rx`, 0 a 90), `renameMount{name}` (`Rn`, 1 a 20 caracteres sin `|`), `castrateMount` (`Rc`), `freeMount` (`Rf`, la UI pide confirmación), `describeMount{id}` (`Rd<id>|<tiempo>`), y los movimientos del cercado con los prefijos de T1. Reglas: no en pelea; `toggleRide` exige montura equipada y `mountable`.
- **Checks nombrados:** `parses mount string fields`, `malformed mount yields malformed kind`, `reduces ECK16 stable and paddock`, `applies Ee and Ef moves`, `rejects ride without mount`, golden `mount/*` en verde.
- **Test primero:** no.

### T5: casas, cofres y teclado de código en el núcleo (SONNET, reducer con spec cerrada)

- **Lectura:** este sprint, «Casas, cofres y códigos»; `fixtures/golden/house/*` (T1); C3 y C4.
- **Pasos:**
  1. Parsers `house.properties` (`{ houseId, ownerPseudo|null, forSale, guild:{name, emblem}|null }`), `house.owned`, `house.saleDialog` (`hCK<id>|<precio>` → `{ houseId, price }`), `house.saleSet`, `house.close`, `house.guild`, `house.code` (`KCK<0|1>|<cifras>` → `{ mode:"enter"|"set", digits }`; `KKE` → `{ wrong:true }`; `KV` → `{ close:true }`).
  2. `houses` por mapa (se vacía en cada `GDM`); `CodePadState = { mode, digits, wrong, target:"house"|"trunk" }` (`target` según la última skill enviada: 81/84/97 casa, 104/105/153 cofre).
  3. Intenciones: `submitCode{code}` (`KK0|` en `enter`, `KK1|` en `set`; solo dígitos; longitud ≤ `digits`; rechaza si no hay teclado abierto por casa o cofre), `closeCode` (`KV`), `buyHouse` (`hB<precio>`), `sellHouse{price}` (`hS`, 1 a 2 000 000 000), `closeHouseDialog` (`hV`), `leaveHouse{id}` (`hQ`).
- **Checks nombrados:** `parses hP with and without guild`, `parses KCK modes`, `submitCode refuses without open pad`, `submitCode refuses non digits`, `clears houses on map change`, golden `house/*` en verde.
- **Test primero:** no.

### T6: textos y datos de lang para las ventanas (SONNET, selectores sin maquetación)

- **Lectura:** A §5.2; selectores de T2 a T5.
- **Pasos:** `selectCraftView(state, lang)` (receta detectada, recetas del oficio con `craftableCount`, nivel del oficio de `JX`), `selectMountView(state, lang)` (nombre de raza por `RI`, barras con sus máximos), `selectParkView`, `selectHouseView(state, lang)` (nombre de casa por `H.m[mapa]`). Campos que falten → `null`.
- **Checks nombrados:** `selectCraftView: highlights matching recipe`, `selectMountView: race name from rides`, `selectHouseView: name from houses lang`.
- **Test primero:** no.

### T7: ventana de zaap y zaapi (SONNET, UI)

- **Lectura:** `docs/design-system.md`; `selectZaapView` (T2).
- **Maqueta:** `<Window id="zaap" title="Zaap">` (o «Zaapi») de 420×520. Arriba, búsqueda de 388 (sin tildes ni mayúsculas). Lista virtualizada con filas de 40: nombre del destino, coordenadas `[x, y]` en `--fs-xs` `--c-text-muted`, y a la derecha el coste con el icono de kamas; icono de casa en el destino guardado; la fila del mapa actual deshabilitada con «Aquí». Pie: «Tus kamas: N» y botones «Viajar» (`primary`) y «Cerrar». Doble clic viaja.
- **Estados:** cargando (`pending`: lista bloqueada y «Viajando…»), error (franja `--c-danger` con el texto de `error`), normal, destino sin kamas (fila con coste en `--c-danger` y botón deshabilitado con tooltip «No tienes kamas suficientes»), vacío («No conoces ningún otro zaap en esta zona»).
- **Checks nombrados:** `ZaapWindow disables unaffordable destination`, `ZaapWindow travels on double click`; captura `sprint24-zaap.png` aprobada (umbral 1 %).
- **Test primero:** no.

### T8: taller de artesanía y barra de recolección (SONNET, UI)

- **Lectura:** `docs/design-system.md`; `selectCraftView` (T6); ventana de inventario del sprint 21.
- **Maqueta:** `<Window id="craft" title="<oficio> · Nivel N">` de 720×480 en dos columnas: izquierda 380 con las casillas de ingredientes (`ItemSlot` de 48 en rejilla de 4 columnas, tantas como `slots`), la casilla de resultado de 64 con flecha, botones «Fabricar», «Repetir…» (`NumberInput` 1 a 999) y «Detener», y la barra de serie `done/total`; derecha 316 con el libro de recetas (búsqueda, lista de filas de 40: icono, nombre, nivel y «×N posibles»; la que coincide con los ingredientes, resaltada con `--c-accent-soft`). Arrastrar desde el inventario añade; clic derecho en una casilla quita; clic en una receta coloca sus ingredientes si hay existencias.
- **Recolección:** barra de 64×6 sobre el personaje durante `durationMs` (capa de UI sobre el mundo, posición de `world` por evento del actor) y texto flotante «+N <recurso>» con `IQ`.
- **Estados:** vacío, receta detectada, fabricando (botones deshabilitados), éxito (resultado con brillo 600 ms), fallo («Fallo al fabricar» en `--c-danger`), receta no válida («Esta combinación no es una receta»), serie en curso.
- **Checks nombrados:** `CraftWindow places recipe ingredients`, `CraftWindow shows repeat progress`, `HarvestBar lasts duration`; capturas `sprint24-craft.png`, `sprint24-harvest.png` aprobadas.
- **Test primero:** no.

### T9: montura y cercado (SONNET, UI)

- **Lectura:** `docs/design-system.md`; `selectMountView`, `selectParkView` (T6).
- **Maqueta montura:** `<Window id="mount" title="Montura">` de 380×520: retrato 160×160 (sprite de la montura del sprint 13 si existe; si no, icono de raza), nombre editable (lápiz), raza, sexo, nivel y barra de XP; barras de energía, madurez, amor, resistencia, serenidad (de −10 000 a 10 000 con el cero marcado) y cansancio; pods; capacidades como etiquetas. Abajo: `Slider` «XP donada» 0 a 90 % con pasos de 10, botones «Montar»/«Desmontar», «Castrar» (solo si fecunda) y «Liberar» (con `Dialog` de confirmación).
- **Maqueta cercado:** `<Window id="park" title="Cercado">` de 760×480 en tres columnas de 240: establo, cercado e inventario de certificados; cada montura es una fila de 48 con icono, nombre, nivel y sexo; botones de flecha entre columnas que llaman a los movimientos; cabecera con dueño, precio y tamaño.
- **Estados:** sin montura («No tienes montura equipada»), cargando, normal, deshabilitado en pelea, error (`Im` traducido).
- **Checks nombrados:** `MountPanel confirms free`, `MountPanel xp slider sends Rx on release`, `ParkWindow moves mount to paddock`; capturas `sprint24-mount.png`, `sprint24-park.png` aprobadas.
- **Test primero:** no.

### T10: casa, compra y venta, y teclado de código (SONNET, UI)

- **Lectura:** `docs/design-system.md`; `selectHouseView` (T6); `CodePadState` (T5).
- **Maqueta:** etiqueta sobre la puerta (capa de UI del mundo) con el dueño o «En venta». `Dialog` de compra o venta de 360×200: nombre de la casa, precio con icono de kamas, campo de precio (solo en venta) y botones. Teclado de código `Dialog` de 280×360: visor de `digits` casillas de 24 con puntos, rejilla 3×4 de botones de 64 (1-9, «Borrar», 0, «Aceptar»), y el texto «Introduce el código» o «Elige un código nuevo»; con `KKE`, el visor vibra 300 ms y muestra «Código incorrecto». El teclado físico (dígitos, Retroceso, Enter, Esc) también funciona.
- **Estados:** comprar, vender, poner código, introducir código, código erróneo, cerrado.
- **Checks nombrados:** `CodePad submits typed digits`, `CodePad shakes on wrong code`, `HouseSaleDialog validates price`; capturas `sprint24-house.png`, `sprint24-codepad.png` aprobadas.
- **Test primero:** no.

### T11: e2e de sistemas del mundo (SONNET, test contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot; informe de T1 (mapas, celdas y skills elegidos).
- **Pasos:** `tools/bot/e2e/sprint24-world.e2e.ts` con `dctest1`: guardar en un zaap y viajar a otro (comprueba kamas antes y después y el mapa de destino); zaapi en Bonta o Brakmar; recolectar un recurso (espera `IQ` y `JX`); fabricar una receta de nivel 1 una vez y en serie de 3 (resultado en el inventario); montar y desmontar la montura de prueba; entrar en el cercado y salir; comprar la casa de prueba, ponerle código, salir, entrar con el código y venderla. Deja kamas, inventario y posición como estaban (`resetCharacter()`).
- **Checks nombrados:** `pnpm test:e2e -- sprint24` con `1 passed`.
- **Test primero:** no.

### T12: mapa del mundo (SONNET, UI; añadida por la revisión final, decisión 8)

- **Lectura:** «Maqueta aprobada», punto «Mapa del mundo (M)»; `docs/maquetas/fuente/menu/menus.js`; `docs/design-system.md`.
- **Pasos:** selector `selectWorldMap`/`selectWorldMapView` (`packages/game-core/src/selectors/worldMap.ts`) con las casillas exteriores del lang `maps` (superárea 0, sin mazmorras ni interiores); ventana `packages/ui/src/panels/worldMap/` con canvas 2D (zonas, bordes, nombres, arrastre, zoom de 50 % a 250 %, marca con doble clic) y panel lateral («Estás en», casilla bajo el ratón, capas, «Ir a», «Centrar en mí»); tecla M y botón del HUD.
- **Checks nombrados:** `WorldMapWindow centers on player`, `WorldMapWindow shows hovered cell info`, `WorldMapWindow zooms within limits`; captura `sprint24-worldmap.png` aprobada.
- **Fuera:** piloto automático (`YAP`) y capa de misiones con datos (sprint 29; backlog).

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parses WC first field as save map`, `parses Wc with trailing pipe` | `packages/protocol/test/packets/zaap.test.ts` | Formatos de zaap |
| `rejects zaap without kamas locally`, `times out silent WU` | `packages/game-core/test/state/zaap.test.ts` | Reglas de viaje |
| `recipesForSkill: *`, `matchRecipe: *`, `craftableCount: *` | `packages/game-core/test/craft/recipes.test.ts` | Recetas |
| `reduces craft once golden`, `tracks repeat progress` | `packages/game-core/test/state/craft.test.ts` | Taller |
| `parses mount string fields` | `packages/protocol/test/packets/mount.test.ts` | Montura |
| `parses hP with and without guild`, `parses KCK modes` | `packages/protocol/test/packets/house.test.ts` | Casas y código |
| `submitCode refuses without open pad` | `packages/game-core/test/intents/house.test.ts` | Seguridad del teclado |
| Goldens `zaap/*`, `job/*`, `mount/*`, `house/*` | `packages/protocol/test/golden` | Ida y vuelta |
| Componentes T7 a T10 y capturas `sprint24-*.png` | `packages/ui/test`, `apps/desktop/e2e/visual` | UI |
| `sprint24 world systems` | `tools/bot/e2e/sprint24-world.e2e.ts` | Flujo real |

## Criterios de aceptación

```bash
pnpm check
pnpm test:ui -- sprint24       # 8 capturas aprobadas
pnpm test:e2e -- sprint24      # 1 passed
```

## Fuera de alcance

- Prismas (`Wp`/`Ww`) y conquista: backlog.
- Libro de artesanos (`ECK14`, `EJ`) y oficio público (`EW`): backlog.
- Taller seguro entre dos jugadores (`ER12`/`ER13`) y forjamagia a varios: backlog.
- Forjamagia moderna (`YFM`): sprint 26. La forjamagia nativa usa el taller de este sprint (T8), sin reglas propias.
- Lista de oficios y ficha nativa del oficio (`JS`, 33 oficios): sprint 21.
- Crianza (fecundación, apareamiento automático en el cercado) más allá de mostrar los datos: backlog.

## Trampas conocidas

- **`WC` empieza por el mapa de guardado**, no por el actual (P §5.7).
- **`Wc` acaba en `|`**: al partir sale un elemento vacío que se ignora.
- **`WU` sin kamas no responde**: hay que tener tiempo de espera, no esperar `WUE`.
- **`KK0|<n>` también reparte puntos de característica** si el servidor abrió el teclado para eso: no enviar `submitCode` si el teclado no lo abrió una skill de casa o cofre.
- **Guid decimal en `EMO`** y hexadecimal en el inventario (sprint 21).
- **`Em` trae los efectos con `#` en lugar de `;`** (`JobAction.java:451`): el parser de efectos los recibe ya separados por `#`, no hay que volver a sustituir.
- **Monturas: `,,` delante de las capacidades** forma parte del cuarto campo.
- **Seguidores en zaap**: el servidor los lleva solos; el orquestador de seguimiento del sprint 20 no debe mandar `WU` desde los seguidores.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Formatos de `EMR`/`EMr`, `Rr`, `Er*`, `Ef*`, `Ee`, `Ef` | Resuelta (T1, 23-oct-2026) | Capturados en `fixtures/golden/{job,mount}/`; tabla campo a campo en `reports/sprint-24-t1.md` |
| 2 | ¿El campo `c` de `lang.skills` es la lista de recetas de la habilidad? | Resuelta (T3, 23-oct-2026) | No: `c` es una condición (`J?V:-`); la lista de resultados es `cl`, cruzada con `CR` |
| 3 | Sprite de montura en el panel (sprint 13) frente a icono de raza | Bajo | Marcador con los colores de la raza (`RaceSwatch`) porque el 7002 no está horneado con zonas de color; el muñeco teñido queda en backlog |
| 4 | ¿Mostrar la etiqueta de dueño sobre todas las puertas del mapa? | Bajo | Solo al pasar el ratón por la puerta; el componente `HouseTag` existe pero no se monta, porque el protocolo no da la celda de la puerta (`hP` solo trae el id de la casa). En backlog |
| 5 | `EcEI` vacía la mesa del servidor solo si la receta no existe (`JobAction.java:364-368, 482-486`) y no en las otras causas, y el paquete no las distingue | Resuelta (orquestador, 23-oct-2026) | El cliente vacía su mesa si al fabricar los ingredientes no coincidían con ninguna receta del lang (`CraftState.noRecipe`); si coincidían, la conserva |
| 6 | Cofres con código (skills 104/105) no funcionan en el servidor | Resuelta (orquestador, 23-oct-2026) | Anotado en `docs/server-issues.md`; el cliente implementa el teclado según el Java y no se toca el servidor |
| 7 | Botón de montura en el menú del HUD | Bajo | Solo tecla D: el banner tiene los 9 botones fijos de la maqueta |
| 8 | Mapa del mundo (M) de la maqueta v13: ninguna tarea lo cubría y el botón del HUD lo prometía para el sprint 24 | Resuelta (orquestador, 23-oct-2026) | Se hace en este sprint como T12 (tarea añadida por la revisión final); su captura es la octava del criterio de aceptación |
