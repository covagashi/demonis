# Sprint 21: personaje (inventario, ficha, características, hechizos y oficios)

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN + SONNET (DEVIN: protocolo, reducers y reglas con spec cerrada; SONNET: los cuatro paneles React con el sistema de diseño) |
| Revisión | SONNET por tarea en T6, T7 y T8 (criterio visual); OPUS final del sprint |
| Depende de | 20 (`HECHO`); usa el sistema de diseño del 15, el HUD del 16 y los datos de lang del 06 |
| Carril | Serie |
| Acerca al modo Héroes | Indirecto: los reducers de inventario, características y hechizos son por sesión, y el panel Héroes (pestañas Inventarios, Características y Hechizos) los reutiliza sin código nuevo |

## Objetivo

Al terminar, cada sesión mantiene en `game-core` su inventario (con rareza Demonis), su ficha de
estadísticas completa (`As`), su grimorio (`SL`) y sus oficios (`JS`/`JX`/`JO`/`JN`), y puede
equipar, desequipar, destruir, tirar y usar objetos, repartir puntos de característica (`AB`),
subir y bajar hechizos y colocarlos en la barra. La app muestra cuatro paneles: Inventario,
Características, Hechizos y Oficios. Se comprueba con tests unitarios y golden en `pnpm check`, con
el e2e `sprint21` contra Demonis y con capturas Playwright aprobadas de los cuatro paneles.

## Contexto mínimo

### Maqueta aprobada (manda sobre las maquetas de texto de este sprint)

Aprobada por el usuario en octubre de 2026 (índice y decisiones globales en `docs/maquetas/README.md`). Si el texto de una tarea y la maqueta no coinciden en lo visual, manda la maqueta; los datos y las reglas de protocolo siguen saliendo del Java de Demonis.

Ficha, inventario y hechizos v9 (18-oct-2026) y Oficios v12 (20-oct-2026). Capturas `docs/maquetas/capturas/21-ficha-inventario.webp`, `21-hechizos.webp` y `21-oficios-{recetas,recoleccion}.webp`; comportamiento en `docs/maquetas/fuente/win/ventanas.js` y `job/oficios.js`.

- **Ficha (C):** cabecera con retrato, nombre, clase, nivel y barra de XP; pestañas «Características» y «Resistencias»; vida, PA, PM, iniciativa, prospección y alcance; las seis características con su base, el bonus del equipo en verde y el botón `+` para repartir capital (coste por tramos de lang `classes`); «Capital para repartir» abajo.
- **Inventario (I):** a la izquierda, el muñeco teñido del personaje con las casillas de equipo alrededor y la fila de dofus debajo; las panoplias activas con sus piezas; a la derecha, pestañas Todo / Equipo / Varios / Recursos / Búsqueda, rejilla de objetos con cantidad, barra de pods y kamas; panel de detalle del objeto. Doble clic equipa; se arrastra a la barra del HUD.
- **Hechizos (S):** lista con icono, nivel y puntos (6 marcas por hechizo; los no aprendidos, apagados con «Se aprende a nivel N»); detalle con los 6 niveles, coste, alcance, críticos, fallos, lanzamientos por turno, línea de visión, efectos y golpe crítico; «Subir a nivel N» (cuesta N puntos) y «A la barra»; arrastrar al HUD.
- **Oficios (J):** tres huecos de oficio y tres de especialización con medallón (`clips/jobs/<g>.swf`), nivel y barra de XP; detalle del oficio con «N casillas en el taller»; pestañas Recolección (recurso, nivel mínimo, cantidad `1 a base + nivel / 5`, tiempo `12 s - nivel × 0,1 s`, XP), Recetas (buscador por receta o ingrediente, filtro «Solo hasta N casillas», ingredientes con lo que se lleva y en rojo lo que falta, «Al taller») y Habilidades. Casillas: 2 por debajo de nivel 10, `nivel / 20 + 3`, 9 a nivel 100 (`JobConstant.kt` y su Java). Un hueco libre dice «Aprende un oficio con su maestro». El taller es del sprint 24.

Regla general: **antes de crear un parser, busca su prefijo en `PACKET_TABLE`**. Si ya existe (los
sprints 04, 16 y 17 pueden haber creado `stats.full`, `item.*` o `spell.list` para el HUD y el
combate), la tarea se limita a completar campos, goldens y tests que falten. No se duplica ningún
`kind`.

### Ampliaciones de contratos

- **Ampliación de C3**: kinds nuevos `item.add`, `item.addError`, `item.change`, `item.remove`,
  `item.quantity`, `item.move`, `item.weight`, `item.setBonus`, `item.deleteError`, `item.tool`,
  `stats.full`, `stats.levelUp`, `spell.list`, `spell.upgradeOk`, `spell.upgradeError`,
  `spell.barMove`, `spell.barRemove`, `spell.boost`, `job.skills`, `job.xp`, `job.options`,
  `job.level`.
- **Ampliación de C4**: `SessionState` gana `jobs: JobsState` (antes no existía). Se detallan
  `InventoryState`, `StatsState` y `SpellsState` (ver T3, T4 y T5).
- **Ampliación de `LangData`**: familias `items`, `itemstats`, `itemsets`, `effects`, `spells`,
  `classes`, `jobs`, `skills` (JSON del sprint 06, estructura en A §5.2).

### Formato del objeto (VERIFICADO `object/GameObject.java:867-874`, `:897-903`)

```
<guidHex>~<plantillaHex>~<cantidadHex>~<posicionHex o vacio>~<efectos>~<rarezaDecimal>;
```

Ejemplo: `1a2b~9a5~1~2~76#c#0#0#0d0+0,f186#65#0#0#0d0+0~101;`
(guid 0x1a2b, plantilla 2469, cantidad 1, posición 2 = anillo 1, +12 daños, rareza Rara).

- Los cuatro primeros campos van en **hexadecimal**; el sexto (rareza) en **decimal**.
- `efectos` = lista separada por `,` de `<idHex>#<p1Hex>#<p2Hex>#<p3Hex o texto>[#<dados>]`. Un
  parámetro vacío = ausente (AS2 `Item.setEffects`, parseo con base 16 si no está vacío).
- **Rareza Demonis** (VERIFICADO `feature/rarity/ItemRarity.java:12-21`):
  - campo 6 `raw`: `tier = raw ∈ [100..103] ? raw - 100 : 0` (valores 0..5 son Común heredado);
  - pseudo-efecto `f186#<64..67 hex>#0#0#0d0+0` solo en tipos 10, 11, 16 y 17. Ojo: el id es
    **0xF186 = 61830**, no el efecto 186 (0xBA, "Diminue les dommages"). Nunca se pinta como efecto;
    se quita de la lista y da el mismo tier (`0x64`=100 Común, `0x65` Rara, `0x66` Épica,
    `0x67` Legendaria).
  - Nombres y colores: Común `#FFFFFF`, Rara `#0070DD`, Épica `#A335EE`, Legendaria `#FF8000`.
- La lista `ASK` y `OAKO` usan este formato; el bloque se termina siempre en `;`.

### Guid: hexadecimal en la lista, decimal en el resto (trampa importante)

| Paquete | Formato | Guid en | Fuente |
|---|---|---|---|
| `OAKO` | `OAKO<objeto>` (formato de arriba) | hex | `SocketManager.java:1511-1515` |
| `OCO` | `OCO<objeto>` (actualiza objeto existente) | hex | `SocketManager.java:241-245` |
| `OR` | `OR<guid>` | **decimal** | `SocketManager.java:1529-1533` |
| `OQ` | `OQ<guid>\|<cantidad>` | **decimal** | `SocketManager.java:1504-1509` |
| `OM` | `OM<guid>\|<posicion o vacio>` (vacío = mochila, -1) | **decimal** | `SocketManager.java:1541-1548` |
| `Ow` | `Ow<podsUsados>\|<podsMax>` | | `SocketManager.java:305-309` |
| `OAE<c>` | `OAEL` nivel insuficiente; el cliente conoce también `F` lleno y `A` ya equipado | | `SocketManager.java:1569-1573` |
| `OdE` | fallo al destruir | | `SocketManager.java:1535-1539` |
| `OT` | `OT` sin herramienta / `OT<idOficio>` | | `SocketManager.java:311-317` |
| `OS` | `OS+<pano>\|<plantillas;>\|<efectos>` / `OS-<pano>` | | `SocketManager.java:2005-2066` |

El cliente envía el guid en **decimal** (`Long.parseLong`, `GameClient.java:8581-8700`).

### Envíos de objetos (VERIFICADO AS2 `dofus/aks/Items.as:17-49` y Java)

| Intención | Línea | Java |
|---|---|---|
| mover/equipar | `OM<guid>\|<posicion>[\|<cantidad>]` (posición -1 = mochila) | `movementObject` `GameClient.java:8681` |
| destruir | `Od<guid>\|<cantidad>` | `destroyObject` `:8581` |
| tirar | `OD<guid>\|<cantidad>` | `dropObject` `:8622` |
| usar | `OU<guid>\|<idObjetivo o vacío>\|<celda o vacío>\|<cantidad>` | `useObject` `:9242` |

Posiciones (VERIFICADO `kernel/Constant.java:55-90`): -1 mochila, 0 amuleto, 1 arma, 2 anillo 1,
3 cinturón, 4 anillo 2, 5 botas, 6 sombrero, 7 capa, 8 mascota, 9-14 dofus 1-6, 15 escudo,
16 montura, 20 mutación, 21 buff de rol, 22 maldición, 23 bendición, 24 PNJ seguidor, 25 caramelo,
65-74 tónicos.

Posiciones permitidas por objeto: `lang.items.I.ss[ I.t[plantilla.t].t ]` (supertipo a lista de
posiciones). Ejemplo verificado en el JSON es: `ss["3"] = [2,4]` (anillos), `ss["13"] = [9..14]`
(dofus), `ss["9"] = []` (no equipable). El servidor decide; la regla local solo evita enviar algo
imposible (`IntentResult { ok:false, reason:"slot" }`).

### `As` (VERIFICADO `client/Player.java:2877-2925`)

```
As<xp>,<xpMin>,<xpMax>|<kamas>|<capital>|<puntosHechizo>|<alin>~<alin>,<nivelAlin>,<grado>,<honor>,<deshonor>,<alas 0/1>|<pdv>,<pdvMax>|<energia>,10000|<iniciativa>|<prospeccion>|<42 bloques>
```

Cada bloque: `<base>,<equipo>,<dones>,<buff>,<total>|` (el paquete acaba en `|`). Índices tras
`split("|")`: 0 xp, 1 kamas, 2 capital, 3 puntos de hechizo, 4 alineación, 5 vida, 6 energía,
7 iniciativa, 8 prospección, 9..50 los 42 bloques en este orden de efectos
(`Player.java:2911-2912`): `111 PA, 128 PM, 118 fuerza, 125 vitalidad, 124 sabiduría, 123 suerte,
119 agilidad, 126 inteligencia, 117 alcance, 182 invocaciones, 112 daños, 142 daños físicos,
165 dominio de arma, 138 % daños, 178 curas, 225 daños trampa, 226 % trampa, 220 reenvío,
115 críticos, 122 fallos críticos, 160 esquiva PA, 161 esquiva PM, 244, 214, 264, 254, 240, 210,
260, 250, 241, 211, 261, 251, 242, 212, 262, 252, 243, 213, 263, 253` (resistencias: fija neutra,
% neutra, fija neutra PvP, % neutra PvP, y lo mismo para tierra, agua, aire y fuego).

Ejemplo (sintético, para el test de forma): `As5000,4200,6000|1520|5|2|0~0,0,0,0,0,0|245,245|10000,10000|300|100|6,0,0,0,6|3,0,0,0,3|` seguido de 40 bloques `0,0,0,0,0|`.

### Boost de características `AB` (VERIFICADO `GameClient.java:1961-1975`, `Player.java:7458-7500`)

- Envío: `AB<idStat>|<cantidadDePuntosDeStat>`. Ids: 10 fuerza, 11 vitalidad, 12 sabiduría,
  13 suerte, 14 agilidad, 15 inteligencia. Otro id: el servidor no hace nada.
- El servidor gasta capital por tramos hasta sumar la cantidad pedida o quedarse sin capital, y
  responde `As...` solo si cambió algo. Sin respuesta si no había capital.
- Tramos por clase (solo para la vista previa local): `lang.classes.G[clase].b10..b15`, lista de
  `[umbral, coste]` o `[umbral, coste, ganancia]`. Ejemplo Feca (verificado en el JSON es):
  `b15 = [[0,1],[100,2],[200,3],[300,4],[400,5]]`, `b12 = [[0,3]]`. El tramo aplicable es el de
  mayor umbral `<= valorBaseActual`; la ganancia por defecto es 1.
- Clases modernas 21-27 no están en `lang.classes`: sin vista previa (ver Preguntas abiertas).

### Hechizos (VERIFICADO)

| Paquete | Formato | Fuente |
|---|---|---|
| `SL` | `SL<idHechizo>~<nivel>~<posBarra>;...`; `posBarra` en **hex** 1..1f o `_` (sin colocar) | `Player.java:2236-2263` |
| `SUK` / `SUE` | `SUK<id>~<nivel>` / `SUE` | `SocketManager.java:1162-1173` |
| `SM` | eco `SM<id>\|<pos decimal>` seguido de `SL` completo | `GameClient.java:9983-10000` |
| `SR` | eco `SR<pos>` (pos 1..31) seguido de `SL` | `GameClient.java:10002-10015` |
| `SB` | `SB<efecto>;<hechizo>;<valor>` boost de hechizo | `SocketManager.java:1048-1051` |

Envíos: `SB<id>` subir, `SD<id>` bajar (Demonis; no en combate), `SM<id>|<pos>` colocar en barra,
`SR<pos>` quitar de la barra (AS2 `dofus/aks/Spells.as:10-26`).

Regla de subida (VERIFICADO `Player.java:1982-2007`): coste en puntos = **nivel actual**; máximo
nivel 6; requiere `nivelPersonaje >= nivelMinimo(nivel+1)`, que es
`lang.spells.S[id]["l"+(nivel+1)][18]` (índice 18 = nivel mínimo del personaje, AS2
`Spell.minPlayerLevel`). Ejemplo verificado (hechizo 161): `l6[18] = 101`.

### Oficios (VERIFICADO)

| Paquete | Formato | Fuente |
|---|---|---|
| `JS` | `JS\|<oficio>;<skill>~<min>~<max>~0~<tiempo>,...\|<oficio>;...`; en skills de craft: `<skill>~<casillas>~0~0~<probabilidad>` | `SocketManager.java:1888-1895`, `job/JobStat.java:136-152` |
| `JX` | `JX\|<oficio>;<nivel>;<xpMinNivel>;<xp>;<xpSiguiente>;\|...` | `SocketManager.java:1864-1871`, `JobStat.java:115-117` |
| `JO` | `JO<indiceCliente>\|<opciones bits>\|<casillasPublicas>`; bits 1 barato, 2 gratis si falla, 4 sin recursos | `SocketManager.java:1873-1886`, `JobStat.java:154-170` |
| `JN` | `JN<oficio>\|<nivel>` subida de nivel | `SocketManager.java:1774-1778` |
| envío `JO` | `JO<indiceCliente>\|<opciones>\|<casillas>` | `GameClient.java:8400-8414` |

`indiceCliente` = posición del oficio en el orden en que llegan en `JS` (`Player.java:4934-4936`).
Demonis da hasta 33 oficios a la vez (D §3.16); el número exacto que llega en `JS` lo fija la
captura de T1.

### Texto de efectos (patrón de lang)

`lang.effects.E[id].d` es una plantilla. Ejemplos del JSON es: 112 `"+#1{~1~2 a }#2 de dommages"`,
138 `"Augmente les dommages de #1{~1~2 a }#2%"`, 10 `"Permet d'utiliser l'emoticon #3"`. Algoritmo
(AS2 `ank/utils/PatternDecoder.as`, descrito aquí para no tener que leerlo):

1. Se recorre la cadena carácter a carácter con un vector `params` de 4 posiciones (p1, p2, p3, dados).
2. `#n` (n dígito): se sustituye por `params[n-1]`; si es ausente, se borra `#n`.
3. `~n` dentro de un grupo: si `params[n-1]` es ausente, **se corta el grupo en ese punto** (se
   devuelve lo anterior); si no, se borra `~n` y se sigue.
4. `{...}`: se decodifica el interior recursivamente con las mismas reglas y se sustituye el bloque
   por el resultado.
5. `[n]`: se sustituye por `params[n] + " "`.

Regla de ausencia para objetos (INFERIDO del cliente Flash, que muestra `+12 de dommages` para
`70#c#0#0#0d0+0`): en efectos de **instancia**, `p2` y `p3` iguales a 0 cuentan como ausentes; en
efectos de **plantilla** (`itemstats`), cualquier parámetro `"0"` o vacío es ausente (AS2
`Item.getBaseItemEffects`). Los casos de T2 lo fijan con tests.

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/item/*.jsonl`, `fixtures/golden/stats/*.jsonl`, `fixtures/golden/spell/*.jsonl`, `fixtures/golden/job/*.jsonl` | Capturas reales (T1) |
| `fixtures/scenarios/sprint21-character.jsonl` | Escenario para el modo réplica y las capturas visuales |
| `packages/protocol/src/packets/item.ts`, `stats.ts`, `spell.ts`, `job.ts` | Parsers y emisores (en la carpeta de familias del sprint 02 si tiene otro nombre) |
| `packages/protocol/src/items/itemString.ts` | `parseItemString`, `parseEffects`, rareza |
| `packages/game-core/src/items/effectText.ts` | `formatEffect(template, params)` y `describeItemEffects` |
| `packages/game-core/src/state/inventory.ts`, `stats.ts`, `spells.ts`, `jobs.ts` | Reducers y selectores |
| `packages/game-core/src/intents/item.ts`, `stats.ts`, `spell.ts`, `job.ts` | Intenciones |
| `packages/game-core/src/rules/equipment.ts`, `boostCost.ts`, `spellUpgrade.ts` | Reglas locales |
| `packages/ui/src/panels/inventory/*`, `characteristics/*`, `spells/*`, `jobs/*` | Paneles |
| `packages/ui/test/*.test.tsx` | Tests de componente |
| `apps/desktop/e2e/visual/sprint21-*.spec.ts` | Capturas aprobadas |
| `tools/bot/e2e/sprint21-character.e2e.ts` | E2E contra Demonis |
| `sprints/reports/sprint-21.md` | Informe |

## Tareas

### T1: capturas golden del personaje (DEVIN, mecánico con el oráculo y el bot)

- **Lectura:** `tools/oracle-proxy/README.md` (sprint 01); `docs/TESTING.md`; C9 de
  `docs/CONTRACTS.md`; este sprint, sección "Contexto mínimo".
- **Pasos:**
  1. Con `dctest1` (GM) y el bot, prepara el personaje con la consola admin `BA<cmd>`:
     `LEVEL 100` (el Gelano pide nivel 60), `ITEM 2469 1` (Gelano, anillo, tipo 9),
     `ITEM <id> 1` con un amuleto de nivel <= 100 elegido de `lang.items` (tipo 1), `CAPITAL 20`,
     `SPELLPOINT 10`, `LJOB 24` (minero), `KAMAS 100000`. Sintaxis en `command/CommandAdmin.java`
     (`ITEM` :2159, `CAPITAL` :2364, `SPELLPOINT` :2266, `LJOB` :2503, `KAMAS` :2085; `LEVEL` en
     el mismo fichero). Anota en el informe el id del amuleto usado.
  2. Graba con el oráculo (cliente Flash) o con el bot, un caso por fichero:
     `item/equip-ring.jsonl` (OM a 2 y vuelta a -1), `item/destroy-partial.jsonl` (Od con cantidad
     menor), `item/drop.jsonl`, `item/add-and-weight.jsonl` (OAKO + Ow tras `ITEM`),
     `stats/full-after-boost.jsonl` (AB10|5 y As), `spell/upgrade-ok.jsonl`, `spell/upgrade-error.jsonl`,
     `spell/bar-move.jsonl` (SM + SL), `spell/bar-remove.jsonl` (SR + SL),
     `job/learn-miner.jsonl` (JS, JX, JO, JN), `job/options.jsonl` (envío y eco de JO).
  3. Si el servidor arranca con `-Ddemonis.rarity.debug=true`, graba `item/rarity.jsonl` con
     `ITEM <plantilla tipo 10> RARITYTEST 102`. Si no, escribe un golden sintético marcado
     `"synthetic":true` en la primera línea y apúntalo en el informe.
  4. Anonimiza según C9 y guarda. Genera `fixtures/scenarios/sprint21-character.jsonl` uniendo
     entrada al mundo + los casos anteriores en una sola sesión.
  5. Anota en el informe el número de entradas que trae `JS` para un personaje nuevo.
- **Checks nombrados:** `node -e` que cuente líneas `"dir":"in"` por fichero (todas > 0);
  `pnpm test -- golden` sigue en verde (los nuevos casos aún sin parser cuentan como `unknown`).
- **Test primero:** no.

### T2: objeto, efectos, rareza y texto de efectos (DEVIN, test primero)

- **Lectura:** este sprint ("Formato del objeto", "Texto de efectos"); `docs/CONTRACTS.md` C3;
  `docs/research/03-pipeline-assets.md` §5.2 (fila `items`, `itemstats`, `effects`).
- **Pasos:**
  1. Escribe primero los tests (rojo) con los casos de la tabla de abajo y deja la salida en rojo
     en el informe.
  2. `parseItemString(s): ItemInstance` en `protocol`: `{ guid:number, templateId:number,
     quantity:number, position:number /* -1 si vacío */, effects: ItemEffect[], rarity:{raw:number,
     tier:0|1|2|3}, raw:string }`. `ItemEffect = { id:number, p1?:number, p2?:number,
     p3?:number|string, dice?:string }`. Acepta el bloque con o sin `;` final y una lista
     `a;b;c;` (`parseItemList`).
  3. Rareza: si el campo 6 existe, manda; si no, se usa `f186`. El efecto 0xF186 se elimina de
     `effects`.
  4. `formatEffect(template, params)` en `game-core/items/effectText.ts` con el algoritmo de 5
     reglas del contexto. `describeItemEffects(item, lang)` aplica la regla de ausencia (instancia
     o plantilla) y devuelve `{ id, text, kind:"normal"|"over"|"exo" }`. `over` si el valor
     supera el máximo de la plantilla (`itemstats`); `exo` si la plantilla no tiene ese efecto.
- **Casos obligatorios:**

  | Entrada | Esperado |
  |---|---|
  | `1a2b~9a5~1~2~76#c#0#0#0d0+0~100;` | guid 6699, plantilla 2469, pos 2, efecto 0x76=118 p1 12 |
  | `ff~1~5~~~0;` | pos -1, sin efectos, tier 0 |
  | rareza `~102` | tier 2 |
  | efectos con `f186#66#0#0#0d0+0` sin campo 6 | tier 2 y `effects` sin 0xF186 |
  | `formatEffect("+#1{~1~2 a }#2 de dommages", [12])` | `+12 de dommages` |
  | `formatEffect("+#1{~1~2 a }#2 de dommages", [3, 7])` | `+3 a 7 de dommages` |
  | `formatEffect("Permet d'utiliser l'emoticon #3", [undefined, undefined, "Saludar"])` | `Permet d'utiliser l'emoticon Saludar` |
  | plantilla `6f#1###0d0+1` | efecto 111 p1 1, p2 y p3 ausentes |

- **Checks nombrados:** `parses item string with rarity field`, `strips f186 pseudo effect`,
  `formats effect pattern with optional range`, `treats zero p2 as absent on instances`,
  `marks over and exo effects`.
- **Test primero:** sí (interpreta reglas de formato y de rareza).

### T3: inventario en el núcleo (DEVIN, reducer con spec cerrada)

- **Lectura:** este sprint ("Guid", "Envíos de objetos", posiciones); C3 y C4 de
  `docs/CONTRACTS.md`; el reducer de sesión existente (`packages/game-core/src/reduce.ts` o
  equivalente del sprint 04).
- **Pasos:**
  1. Parsers `item.add` (`OAKO`, puede traer varios objetos separados por `;` y bloques por `*`),
     `item.change` (`OCO`), `item.remove` (`OR`, guid decimal), `item.quantity` (`OQ`),
     `item.move` (`OM`, posición vacía = -1), `item.weight` (`Ow`), `item.addError` (`OAE<c>`),
     `item.deleteError` (`OdE`), `item.tool` (`OT`), `item.setBonus` (`OS+`/`OS-`). Cada uno cita
     `archivo:línea` y tiene su golden de T1.
  2. `InventoryState = { items: ReadonlyMap<number, ItemInstance>, kamas: number, pods:{used,max},
     setBonuses: ReadonlyMap<number, string>, tool: number|null, lastError: string|null }`.
     El inventario inicial sale del campo 10 de `ASK` (ya parseado en el sprint 04: reutilizar
     `parseItemList`). `kamas` se actualiza desde `stats.full`.
  3. Selectores: `selectEquipped(state)` (mapa posición a objeto), `selectBag(state, filter)` con
     filtro por categoría (supertipo) y orden `name|level|quantity|rarity` asc/desc.
  4. Intenciones en `intents/item.ts`: `equipItem{guid, position}`, `unequipItem{guid}`,
     `moveItem{guid, position, quantity?}`, `destroyItem{guid, quantity}`,
     `dropItem{guid, quantity}`, `useItem{guid, targetId?, cell?, quantity}`. Reglas locales en
     `rules/equipment.ts`: posición permitida por `I.ss`, nivel (`I.u[id].l <= nivel`), no en
     combate salvo `useItem`, cantidad entre 1 y la del objeto. Si fallan, `{ok:false, reason}` y no
     se envía nada.
- **Checks nombrados:** `reduces OAKO OR OQ OM sequence from golden`,
  `parses OR guid as decimal and OAKO guid as hex`, `rejects equip to wrong slot locally`,
  `emits OM with quantity only when given`, golden de `item/*` en verde.
- **Test primero:** no (spec cerrada); los goldens van antes que el código por la regla 9.

### T4: ficha, boost y grimorio (DEVIN, test primero)

- **Lectura:** este sprint (`As`, `AB`, "Hechizos"); `docs/research/03-pipeline-assets.md` §5.2
  (filas `classes` y `spells`); C4.
- **Pasos:**
  1. Tests primero (rojo) de `boostCost` y `spellUpgrade`.
  2. Parser `stats.full` (`As`) a `StatsState = { xp:{cur,min,max}, kamas, capital, spellPoints,
     alignment:{id, fakeId, level, grade, honor, dishonor, wings}, hp:{cur,max}, energy:{cur,max},
     initiative, prospection, effects: Record<number,{base,equip,gifts,buff,total}> }` indexado por
     id de efecto (111, 128, ...). Parser `stats.levelUp` (`AN<nivel>`).
  3. `rules/boostCost.ts`: `previewBoost(classTiers, statBase, points) => { capitalSpent,
     pointsGained }` con tramos `[umbral, coste, ganancia=1]`, recalculando el tramo tras cada
     punto. Intención `boostStat{statId:10..15, points}` que envía `AB<id>|<points>` si
     `capital >= coste del primer punto`.
  4. Hechizos: `spell.list` (`SL`, posición hex o `_` = sin barra), `spell.upgradeOk`,
     `spell.upgradeError`, `spell.barMove` (`SM`), `spell.barRemove` (`SR`), `spell.boost` (`SB`).
     `SpellsState = { byId: ReadonlyMap<number,{level, barPos:number|null}>, boosts: ... }`.
  5. `rules/spellUpgrade.ts`: `canUpgrade(level, spellPoints, charLevel, minLevelOf)`; intenciones
     `upgradeSpell{spellId}` (`SB`), `downgradeSpell{spellId}` (`SD`, prohibido en combate),
     `placeSpell{spellId, pos 1..31}` (`SM`), `unplaceSpell{pos}` (`SR`).
- **Casos obligatorios:** Feca inteligencia base 99 con 3 puntos: coste 1+2+2 = 5 si el tramo de
  100 cuesta 2 (aplica el tramo al valor base antes de cada punto); sabiduría Feca 1 punto = 3 de
  capital; hechizo nivel 5 con 4 puntos: no se puede (coste 5); hechizo nivel 6: no se puede.
- **Checks nombrados:** `parses As with 42 effect blocks`, `previews boost cost across tiers`,
  `blocks spell upgrade without points or level`, `parses SL hex bar positions`, golden
  `stats/*` y `spell/*` en verde.
- **Test primero:** sí (aritmética de costes).

### T5: oficios (DEVIN, reducer con spec cerrada)

- **Lectura:** este sprint ("Oficios"); `docs/research/03-pipeline-assets.md` §5.2 (filas `jobs`,
  `skills`); C4.
- **Pasos:**
  1. Parsers `job.skills` (`JS`), `job.xp` (`JX`), `job.options` (`JO`), `job.level` (`JN`).
  2. `JobsState = { list: Array<{ jobId, clientIndex, level, xp:{min,cur,next}, skills:
     Array<{skillId, min, max, time?, chance?, craft:boolean}>, options:{cheap, freeOnFail,
     noResource}, publicSlots }> }`. `clientIndex` = orden de llegada en el primer `JS`; un `JS`
     posterior de un solo oficio actualiza ese oficio sin reordenar.
  3. Intención `setJobOptions{jobId, cheap, freeOnFail, noResource, publicSlots}` que traduce
     `jobId` a `clientIndex` y envía `JO<idx>|<bits>|<slots>`.
  4. Selector `selectJobsPage(state, page, perPage=8)` ordenado por nivel desc y nombre.
- **Checks nombrados:** `parses JS craft and harvest skills`, `keeps client index order`,
  `emits JO with option bits`, golden `job/*` en verde.
- **Test primero:** no.

### T6: panel Inventario (SONNET, UI con el sistema de diseño)

- **Lectura:** `packages/ui/src/tokens.css` y el componente `<Window>` (sprint 15); C8; las
  intenciones y selectores de T3; este sprint (posiciones y colores de rareza).
- **Captura de referencia:** no hay captura de Demonis de este panel. La disposición de la pestaña
  Inventario del panel Héroes está descrita en D §2.8; esta maqueta manda.
- **Maqueta** (px lógicos sobre 1280×800, multiplicados por `--ui-scale`):
  - `<Window id="inventory" title="Inventario">` de 720×520, anclada a la derecha (margen 16).
  - Columna izquierda 280 de ancho: silueta del personaje 120×200 centrada (sprite del sprint 13
    en un `canvas` aparte si existe; si no, retrato), con 16 huecos de equipo de 44×44 alrededor:
    amuleto, sombrero, capa, arma, escudo, anillo 1, anillo 2, cinturón, botas, mascota y 6 dofus
    en una fila inferior. Debajo: barra de pods (altura 8, verde hasta 80 %, naranja hasta 100 %,
    rojo si sobrecarga) con texto `usados / máx` y kamas con icono.
  - Columna derecha 424: fila de pestañas de categoría (Todo, Equipo, Consumibles, Recursos,
    Misión) de 28 de alto; campo de búsqueda de 200 y selector de orden (nombre, nivel, cantidad,
    rareza; asc/desc); rejilla de casillas 44×44 con 8 columnas y separación 4, scroll vertical;
    cantidad abajo a la derecha (fuente 11, sombra), marco de 2 px con el color de rareza (Común sin
    marco).
  - Tooltip de objeto (componente del 15): nombre en color de rareza, nivel, tipo, pods, efectos
    de `describeItemEffects` (`over` en azul, `exo` en morado), panoplia si la tiene.
- **Estados:** vacío ("No tienes objetos en esta categoría"), cargando (antes del primer `ASK`:
  esqueleto gris de la rejilla), error (`lastError` en una franja roja de 24 bajo las pestañas, se
  cierra sola a los 4 s), normal, deshabilitado (en combate: arrastre desactivado, opacidad 0,6 en
  la rejilla y aviso "En combate").
- **Interacciones:** doble clic en la mochila equipa en la primera posición libre permitida;
  doble clic en un hueco desequipa; arrastrar de la rejilla a un hueco equipa (resalta en verde los
  huecos válidos durante el arrastre); clic derecho abre menú Usar / Equipar / Tirar / Destruir;
  Destruir y Tirar piden cantidad (selector numérico 1..cantidad) y confirmación. La UI solo llama
  intenciones; si `IntentResult.ok` es falso, muestra `reason` en la franja de error.
- **Checks nombrados:** test de componente `InventoryPanel renders rarity frames and empty state`,
  `InventoryPanel calls equipItem on drop to valid slot`, `InventoryPanel disables drag in fight`;
  captura `sprint21-inventory.png` aprobada en `apps/desktop/e2e/visual/sprint21-inventory.spec.ts`
  (modo réplica con `sprint21-character.jsonl`, umbral 1 % de píxeles).
- **Test primero:** no.

### T7: paneles Características y Hechizos (SONNET, UI)

- **Lectura:** `tokens.css` y `<Window>`; selectores y reglas de T4; este sprint (`As`, `AB`,
  hechizos); D §2.8 punto 3.
- **Maqueta Características:** `<Window id="characteristics">` 380×560.
  - Cabecera 72: nombre, clase, nivel, barra de XP (alto 10, texto `xp / siguiente`), barra de
    energía.
  - Bloque "Vitales": PV, PA, PM, iniciativa, prospección (filas de 24).
  - Bloque "Características": fuerza, vitalidad, sabiduría, suerte, agilidad, inteligencia; cada
    fila 28: icono 16, nombre, total en negrita, `(base + equipo)` en gris, botón `+` de 22×22 a la
    derecha. Encima, "Capital: N".
  - Bloque "Daños y resistencias": tabla plegable con los 42 efectos agrupados (daños, críticos,
    esquivas, resistencias fijas y %, PvP). Resistencias positivas en rojo y negativas en verde
    (convención Demonis, D §3.18).
- **Interacciones:** clic en `+` = 1 punto; `Shift`+clic abre un selector numérico 1..10000 con la
  vista previa `previewBoost` ("Gastarás X de capital para +Y"); `+` deshabilitado si capital 0 o
  en combate. Tooltip en cada fila con base, equipo, dones y buff.
- **Maqueta Hechizos:** `<Window id="spells">` 520×560. Cabecera: "Puntos de hechizo: N", búsqueda
  (200) y filtros (Todos, Se pueden subir, Al máximo). Lista de filas de 48: icono 40, nombre,
  nivel `Nv. n/6`, PA y alcance del nivel actual (de `lang.spells`), botones `−` y `+` de 22×22, y
  posición en barra si la tiene. Panel inferior de 140 con la descripción y efectos del nivel
  seleccionado (`formatEffect`).
- **Interacciones Hechizos:** `+` llama `upgradeSpell` (deshabilitado si `canUpgrade` es falso, con
  tooltip del motivo); `−` llama `downgradeSpell`; arrastrar un hechizo a la barra del HUD
  (sprint 16) llama `placeSpell`.
- **Estados (ambos):** cargando (sin `As`/`SL` todavía), normal, deshabilitado (combate), error
  (`SUE`: toast "No se pudo subir el hechizo").
- **Checks nombrados:** `CharacteristicsPanel shows boost preview on shift click`,
  `SpellsPanel disables plus when not upgradable`; capturas `sprint21-characteristics.png` y
  `sprint21-spells.png` aprobadas (umbral 1 %).
- **Test primero:** no.

### T8: panel Oficios (SONNET, UI)

- **Lectura:** `tokens.css` y `<Window>`; selectores de T5; D §3.16.
- **Maqueta:** `<Window id="jobs">` 420×480. Selector paginado de 8 filas de 52: icono del oficio
  40 (de `lang.jobs.J[id].g`), nombre, `Nv. n`, barra de XP (alto 8) con `xp / siguiente`. Paginación
  `< 1/5 >` abajo. Al elegir una fila se abre la ficha del oficio en la misma ventana: lista de
  skills (nombre de `lang.skills`, casillas o rango de cosecha, probabilidad o tiempo) y bloque
  "Opciones de artesano público" con tres casillas (barato, gratis si falla, sin recursos) y un
  selector de casillas mínimas 1..8, botón "Guardar".
- **Estados:** vacío ("Aún no tienes oficios"), normal, deshabilitado (combate), error.
- **Checks nombrados:** `JobsPanel paginates eight per page`, `JobsPanel saves options through
  setJobOptions`; captura `sprint21-jobs.png` aprobada.
- **Test primero:** no.

### T9: e2e del personaje (DEVIN, test contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot (`waitForPacket`, `resetCharacter`, comandos
  admin) del sprint 04; este sprint, T1.
- **Pasos:** `tools/bot/e2e/sprint21-character.e2e.ts` con `dctest1`: prepara con comandos admin
  (T1 paso 1), equipa el anillo con la intención y espera `OM<guid>|2`; desequipa; destruye 1 de
  una pila de 2 y espera `OQ`; `AB11|1` y espera `As` con vitalidad +1; sube un hechizo y espera
  `SUK`; coloca y quita de la barra; aprende minero y comprueba `JobsState`. Al final
  destruye solo los objetos creados por el test (nunca `DELINVENTORY`) y llama a
  `resetCharacter()`.
- **Checks nombrados:** `pnpm test:e2e -- sprint21` con `1 passed`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parses item string with rarity field` | `packages/protocol/test/items/itemString.test.ts` | Formato de objeto y rareza |
| `strips f186 pseudo effect` | ídem | 0xF186 fuera de la lista |
| `formats effect pattern with optional range` | `packages/game-core/test/items/effectText.test.ts` | Algoritmo de plantillas |
| `treats zero p2 as absent on instances` | ídem | Regla de ausencia |
| `reduces OAKO OR OQ OM sequence from golden` | `packages/game-core/test/state/inventory.test.ts` | Reducer de inventario |
| `parses OR guid as decimal and OAKO guid as hex` | `packages/protocol/test/packets/item.test.ts` | Trampa de bases |
| `rejects equip to wrong slot locally` | `packages/game-core/test/rules/equipment.test.ts` | Regla de posición |
| `parses As with 42 effect blocks` | `packages/protocol/test/packets/stats.test.ts` | Ficha |
| `previews boost cost across tiers` | `packages/game-core/test/rules/boostCost.test.ts` | Aritmética de capital |
| `blocks spell upgrade without points or level` | `packages/game-core/test/rules/spellUpgrade.test.ts` | Regla de hechizos |
| `parses JS craft and harvest skills` | `packages/protocol/test/packets/job.test.ts` | Oficios |
| Golden `item/*`, `stats/*`, `spell/*`, `job/*` | `packages/protocol/test/golden` | Ida y vuelta |
| Componentes T6-T8 | `packages/ui/test/*.test.tsx` | Comportamiento |
| Capturas `sprint21-*.png` | `apps/desktop/e2e/visual` | Aspecto aprobado |
| `sprint21 character flow` | `tools/bot/e2e/sprint21-character.e2e.ts` | Flujo real |

## Criterios de aceptación

```bash
pnpm check                     # verde, sin .skip ni .only
pnpm test:ui -- sprint21       # 4 capturas aprobadas
pnpm test:e2e -- sprint21      # 1 passed contra Demonis en docker
```

## Fuera de alcance

- Transferir objetos entre héroes (sprint 20) y la pestaña Inventarios del panel Héroes (19/20).
- Equipos rápidos `x*` y barra de objetos `Or*` (sprint 28).
- Doble clase, prestigio y clases modernas en la ficha (sprint 28).
- Mimibiote, obvijevan (`Ox`, `Of`, `Os`) y cambio de colores (`AEc`): backlog.
- Bancos, intercambio y tiendas (sprint 22); artesanía (sprint 24).

## Trampas conocidas

- Guid hexadecimal en `OAKO`/`OCO`/`ASK` y decimal en `OR`/`OQ`/`OM`/envíos. Mezclarlos deja
  objetos fantasma.
- `OM<guid>|` con posición vacía significa mochila (-1), no 0 (amuleto).
- El efecto `f186` (0xF186) no es el efecto 186 de lang. Si se busca en `lang.effects` sale un
  texto falso ("Diminue les dommages").
- El AS2 lee `Ow` con tres campos; Demonis manda dos. No esperar el tercero.
- `AB` sin capital no recibe respuesta: la UI no debe quedarse esperando; se desbloquea con el
  siguiente `As` o a los 2 s.
- `SL` llega después de `SM` y `SR`: el estado final lo fija `SL`, no el eco.
- `OAKO` puede traer varios bloques separados por `*` y varios objetos por `;`.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Las cuentas `dctest*` del sprint 01 tienen rango GM para `BA<cmd>`? | Bajo | Si no, T1 añade el rango en el SQL idempotente de cuentas y lo anota |
| 2 | Vista previa de coste de características para clases 21-27 (no están en `lang.classes`) | Bajo | Sin vista previa: el `+` envía y la UI espera el `As` |
| 3 | Regla de ausencia de `p2 = 0` en instancias (INFERIDA del aspecto del cliente Flash) | Bajo | La de este sprint; si una captura de pantalla del Flash la contradice, se corrige con test |
| 4 | Número exacto de oficios en `JS` (33 según la doc) | Bajo | El que diga la captura de T1 |
