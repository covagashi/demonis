# Sprint 29, T1: informe de capturas de misiones, navegación, `.fouiller` y Gladiatrool

Fecha: 24-oct-2026. Ejecutor: `s29_t1` (Sonnet). Rama del worktree: `worktree-agent-af2bc6340b68840f7`.

## Qué se hizo

- Script `tools/bot/scripts/record-sprint29.ts` (modelo: `record-sprint28.ts`). Cuatro sesiones contra el Docker real: s1 (Dcuno,
  misiones, `.fouiller`, navegación, archimonstruos), s2 (reconexión en Frigost, escenario), s3 (Dctres y Dcuno en Gladiatrool) y
  s4 (reconexión con la partida en SHOP, escenario).
- Cambio en `tools/bot/src/flows/worldSnapshot.ts`: la foto guarda y restaura ahora, enteras, `demonis_frigost_quest_state`,
  `demonis_frigost_receipt`, `demonis_gladia_accounts` y `demonis_gladia_receipts` (las misiones de Frigost y Gladiatrool escriben ahí
  y no estaban cubiertas). Los `DELETE` van en orden inverso por la clave foránea de los recibos.
- Goldens (`fixtures/golden/`, en `line`/`in` de C9): `quest/{start-im054,complete-frigost,native-im055,list-detail}`,
  `demonis/{fouiller,nav-edges,nav-autopilot,nav-autopilot-cancel,nav-errors,archimonster,gladia-view,gladia-start-exit,gladia-stale,gladia-shop}`.
  Escenarios: `sprint29-frigost.jsonl` y `sprint29-gladiatrool.jsonl`.
- Personajes restaurados: Dcuno nivel 10, Dctres nivel 1, ambos en 10298/314, sin misiones, tablas de Frigost y Gladiatrool idénticas
  (comprobado por SQL: 0 misiones nativas, 8 filas de estado de Frigost, 134 recibos de Gladiatrool). El game se paró y arrancó una vez
  (22 s). No se pararon los contenedores. No se tocó `server/` ni `server/game/gladiatrool/outcomes/`.

## Recuento de líneas `in` (todas mayor que 0)

| Fichero | líneas | in |
|---|---|---|
| quest/start-im054 | 21 | 15 |
| quest/complete-frigost | 19 | 14 |
| quest/native-im055 | 28 | 24 |
| quest/list-detail | 12 | 6 |
| demonis/fouiller | 23 | 18 |
| demonis/nav-edges | 27 | 21 |
| demonis/nav-autopilot | 44 | 36 |
| demonis/nav-autopilot-cancel | 10 | 6 |
| demonis/nav-errors | 7 | 3 |
| demonis/archimonster | 76 | 68 |
| demonis/gladia-view | 13 | 7 |
| demonis/gladia-start-exit | 54 | 45 |
| demonis/gladia-stale | 4 | 2 |
| demonis/gladia-shop | 115 | 99 |
| scenarios/sprint29-frigost | 112 | 91 |
| scenarios/sprint29-gladiatrool | 106 | 90 |

## Pendiente

- Paso 6 (oráculo con el cliente Flash): no hay Flash aquí. No se sabe qué manda el loader real para abrir el diario, ni cómo abre Gladiatrool.
- No se grabó el `Im054` de la misión 556 como golden propio (está en la sesión pero fuera de los tramos volcados); sí el de la 613 y el de la 181.
- `Im055` y `Im056` solo se vieron con misiones nativas (`ADDQUEST`/`SKIPQUEST`); las de Frigost no los mandan (ver abajo).

## Comprobaciones

- `pnpm exec vitest run packages/protocol/test/golden/golden.test.ts`: 564 pasan; los 14 goldens nuevos escriben snapshots `unknown` que se
  revirtieron con `git checkout` (no commiteados).
- `pnpm exec vitest run --project protocol-golden`: falla `coverage.golden.test.ts` por el prefijo `AlE` (ajeno a T1: no hay golden `AlE` en este árbol).
- `tsc --noEmit` en `tools/bot` y `biome check` de los dos ficheros TS tocados: limpios. `pnpm check` completo no se ejecutó (falta `assets-out` en el worktree).
- Efecto lateral fuera de la foto: Dctres (`C:40`) desbloqueó 3 logros (ids 3, 4 y 5) y subió contadores en `demonis_achievement_*` por `LEVEL 55`. No se
  restauró (esas tablas no están en la foto; los sprints anteriores con `LEVEL 200` tampoco). Se puede borrar a mano.

## Variante de `.fouiller` que funciona

**Las dos.** El Kotlin parte el paquete con `split("\\|", 3)[1]` (`game/handler/BasicsPackets.kt:~114`), así que tanto `BM*|.fouiller|` (como `say`) como
`BM*|.fouiller` llegan a `CommandPlayer.analyse` como `.fouiller` y producen la misma respuesta, seguida de `BN`. La trampa del sprint (el `|` final)
no existe en este servidor. Recomendación para T2: emitir `BM*|.fouiller|` (formato de `say`, sin ramas nuevas) y respetar los 500 ms del antiflood
(la segunda en menos de 500 ms recibe `M10`).

Textos reales (color `#B9121B`, en español, no en francés como dice el sprint):

- Sin misión que lo necesite: `cs<font color='#B9121B'>Actualmente no se busca ningún préstamo de misión.</font>` (también estando la 613 activa).
- Hay muestras pendientes (misión 556 activa, mapa sin sitio): `cs<font color='#B9121B'>Muestras a buscar con .fouiller : Graine d'Engrain [-79,-47] ; Graine d'Engrain [-78,-47] ; ... ; Frostiz [-78,-47] ; ...</font>` (los nombres de muestra siguen en francés).
- En un mapa con sitio (21650): `OAKO<objeto>` y `cs<font color='#B9121B'>Búsqueda terminada : 1 acción(es) de misión registrada(s).</font>`.
- Otros previstos en el código pero no capturados: `Ninguna nueva acción validada...`, `Termina tu acción antes de registrar los lugares.`, citas horarias y de grupo.

## Diferencias entre el servidor real y el sprint

### Misiones

- `QL`: igual que el sprint. `QL+` vacío; `QL+613;0`; `QL+613;1|556;0|181;1|172;0` (las de Frigost y las nativas conviven en la misma lista).
- `QS`: **termina en `;`**, no en `|`. Real: `QS613|1201|3994,0|||32014;`, `QS556|1242|4072,0;4073,0;4074,0|||32041;`, nativa en curso
  `QS181|343|745,0||342|3646;` (anterior vacía, siguiente 342), nativa terminada `QS181|342|744,1|||3646;`, terminada de Frigost `QS613|1201|3994,1|||32014;`.
  Un id sin misión (`QS999`) o `QS` sin id no responde nada. Para las de Frigost, anterior y siguiente van siempre vacías aunque haya varias etapas
  (556 tiene etapa 1242 con tres objetivos); la etapa actual trae todos sus objetivos.
- `Im054;<id>` llega al aceptar (613, 556, 181). **Las misiones de Frigost no mandan `Im055` ni `Im056`**: al terminar la 613 solo llega
  `cs<font color='#B9121B'>Misión terminada : La maire de glace</font>` y `DV`; el progreso de la 556 (recoger muestra) tampoco manda `Im055`.
  Las nativas sí: `SKIPQUEST 181` produce `Im055;181`, `Im08;150`, `OAKO...`, `Im021;1~8528`, `Im055;181`, `Im056;181`, `OQ<id>|2`, `Im021;1~8528`, `Im045;75`.
  Consecuencia para T2: refrescar `QL` también tras `Im054`, tras el `cs` «Misión terminada», tras `.fouiller` con éxito y, para las nativas, tras `Im055/056`.
- Diálogo real de la Maire Cantile (PNJ 98634, mapa 21605): `DQ32014|31018;32144` sin misión (31018 = aceptar), `DQ32014|31019;32144` con la 613 activa
  (31019 = hablar, termina la etapa). Respuesta de aceptar: `Im054;613` y `DV`. El nivel mínimo se aplicó (Dcuno a 95 con `LEVEL`; la 556 exige 90).
- `lang.quests` no hizo falta para las capturas.

### Navegación

- `YEQ` -> `YEM|7411|bas:456,droite:376,gauche:247,haut:22` (orden alfabético, mismo formato que el sprint). **Las claves se repiten**:
  en Frigost `YEM|20605|bas:555,bas:556,bas:557,...,droite:202,droite:216,...` (una entrada por celda, varias por dirección). T3 debe tolerar duplicados.
  Las direcciones salen en francés (`bas`, `droite`, `gauche`, `haut`). No hay `YEM` automático al cargar el mapa: hay que pedirlo con `YEQ`.
- `YED|haut`: `cs<font color='#B9121B'><b>Navigation :</b> sortie haut selectionnee.</font>` (en la mezcla francés/español del servidor) y `GA0;1;38;ag0ag0...` (ruta larga hasta el borde). Tras el `GKK0`
  del bot llegan `BN`, `GA;2;38;`, `GM|-38`, `GDM|7410|...`, y al final `cs ... <b>Autopilot :</b> destination atteinte.`. `YED|zzz`:
  `cs ... <b>Navegación :</b> ninguna salida accesible en este borde. Usa .navinfo para mostrar las transiciones detectadas.`.
- `YAP|4|-17` (dos mapas): `cs<font color='#B9121B'><b>Autopilot activo :</b> 2 cambio(s) de mapa previsto(s).</font>`, luego `GA1;1;38;<ruta>`, el bot responde `GKK1`, llegan `BN`, `GA;2;38;`
  (parada), `GM|-38`, `GDM`..., y el servidor manda **por sí solo** `GA2;1;38;<ruta>` tras el `GI` del cliente. El id de `GA` es un contador del servidor (0, 1, 2, 3...), no `GA001`.
  La ruta del `GA` es la habitual (`a` + celdas), no se pudo distinguir de un movimiento normal salvo por el id del actor propio.
  Textos de error: `Autopilot : ningún mapa accesible en [999,999].`, `Autopilot : ya estás en [4,-19].`, `Autopilot : coordonnees invalides.` (sin acentos, francés).
- `YAC` no responde. Tras `YAP|4|-14` + `YAC` el primer `GA3` sigue, el cliente manda `GKK3` y no llegan más `GA`: el personaje queda en el mismo mapa (7411).
- El bot ya manda `YAC` antes de cada `GA001` propio (intención `moveTo`).

### Archimonstruos

- Real y de acuerdo con el sprint: `YAM|-6,-5` (ids negativos, **ordenados de menor a mayor**: `-7,-6,-5`). Llega tras cada `GM` de grupos, tras `SPAWN` y tras `GI`, y vacío (`YAM|`) en mapas sin archimonstruo.
  Tras ganar la pelea contra el -6 llegó `YAM|-7,-5`. Un grupo normal (`SPAWN 31,2,2`) no cambia la lista. En el mapa 7411 ya había un archimonstruo natural (-5).
- Se usó `SPAWN 2273,42,42` (Ratlbol l'Aigri, tipo 78; el formato es `monstruo,nivelMin,nivelMax` con niveles reales: `2273,5,5` falla con «Imposible generar este grupo»). `attackGroup` sale como `YAM|-6`.
- El escenario de Frigost (mapa 20605) trae `YAM|-1`.

### Gladiatrool

- Entrada: PNJ 1455 en 12277, `DQ9041|53000;53001;53002`; `DR9041|53000` responde `DV` y `YGS`. **No basta con nivel 50**: para `canStart` hay que elegir encarnación pisando una casilla de arma
  (`scripted_cells` del mapa 12277: 181 Iop, 355 Feca, etc., con condición `PL>49;PO=12804`, el jeton de entrada; `ITEM 12804 1 <nombre>`). Al pisarla: `cs<font color='#B9121B'>Encarnación Gladiatrool seleccionada. Tu equipo ordinario queda conservado.</font>` + `YGS` con `incarnation` y `canStart:true`.
  Pisar otra casilla del camino puede elegir otra arma (Dctres caminó por la 181 y quedó con `incarnation` 8 = Iop).
- `YGS|<JSON URL-encoded>` con `%20` y `schema:1`: claves reales de primer nivel `schema, revision, owner, gladiatons, medals, valiant, karnage, entries, incarnation, run, server, actions, canStart, quests, rewards, legacyRewards, rewardShop, bouftea`.
  Sin partida no hay `run` ni `incarnation` (`null`). `rewards[]` = `{key,template,name,enabled,price,reason}`; `legacyRewards[]` = `{key,name,template,price,currency,reason,enabled}`;
  `actions` = `{"reroll":4,"resale":[null,1,null,null,null]}` (en vista sin partida `reroll:null`).
  `run` real: `{id, incarnation, room, phase, coins, unconfirmedGains, shop, slots, passive, spells}` (**sin** `fightKey`; el sprint no lo cita). `spells` = `{"30094":{"tier":1,"bestElement":false},...}`.
  `shop[]` = `{id:"<run.id>-<sala>-0-<n>", tonic:{family,kind,grade,tier,spell,resale,stats,triggers}, price, bought, available, unavailableReason}`; `stats` con claves numéricas (`{"112":20}`), `triggers` = `[{effect,attribute,value,threshold,counter}]`.
  Ejemplo SHOP real: `rev 5, phase SHOP, coins 10, 6 ofertas` (LUCRUM/FORTIS/TERRA STAT, MUTATIO/EVOLUTIO SPELL, SADIDA PASSIVE).
- `YGA|view`: dos vistas en 60 ms producen solo 1 `YGS` (la segunda se ignora). Más de una `YGS` sin pedirla llega tras entrar en la sala (`YGS` duplicada con la misma `revision`).
- `YGA|start|<id>|<rev>||0`: salida del mapa y `GDM|15000|...`, `SL` con los hechizos 30xxx, `GM|~338;...`, dos `YGS` `phase READY room 1 canStart false` (rev 2). La sala 1 trae un grupo de monstruos y un PNJ (el 405).
  Ganada la pelea (`ENDFIGHT 1` del MJ sobre su propia pelea): `YGS` `phase SHOP`, `coins 10` (rev 5).
- Tienda: `buy` -> `SL`, `Ow`, `GM`, `YGS` rev 6 (`coins 7`, `slots[0]` = `TENACITAS`); `reroll` -> rev 7 (`coins 5`).
- Vista obsoleta, texto real: `cs<font color='#B9121B'>Gladiatrool : Vista obsoleta : actualiza antes de reintentar</font>` (el sprint dice «Vue obsolète…»). Es la misma con `next` (revisión vieja o futura) y `reroll` con revisión 0.
- `YGA|exit` (en READY o SHOP): `GA;2;..`, `GM|-id`, `GDM` al mapa 12277 celda 181, `SL` de las clases normales, `YGS` `phase ABANDONED` (`canStart:true`), `YAM|`.
- Reconectar con partida en curso: entrada directa al mapa 15000 con `YGS` en la fase guardada (escenario `sprint29-gladiatrool`: rev 7, `SHOP`, `coins 5`).
- No se capturó el bloqueo `BN` por confirmación pendiente (no se pudo provocar sin tocar el servidor).

### Otros textos reales

- `ITEM`: `cs<font color='#B9121B'>Creación del objeto 12804 reussie.</font>`.
- Pelea: `GJK`, `GP`, `GA;950`, `GTS`, `GE`, `GCK`. Sin diferencias con lo ya conocido.

## Comandos

```
cd client && pnpm install
DOCKER_HOST=unix:///run/user/1000/podman/podman.sock pnpm exec tsx tools/bot/scripts/record-sprint29.ts --snap-file=/tmp/s29.snap.json
```

Admin usado desde Dcuno: `LEVEL`, `TP`, `ITEM`, `SPAWN`, `ENDFIGHT`, `ADDQUEST`, `SKIPQUEST`. Dctres se sube con `LEVEL 55 Dctres` desde la sesión de Dcuno.
