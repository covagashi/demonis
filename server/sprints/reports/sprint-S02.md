# Informe sprint S02: auditoría de la conversión Java a Kotlin

Estado: **HECHO** (15-oct-2026), con T3 parcial según lo previsto en la spec (ver abajo).
Ejecutor: Claude (sesión única).

Referencia Java: la 1.8.60 del commit `39c3fe6`. `Demonis/` es ya la 1.8.102, así que
`tools/audit/audit_common.py` extrae la 1.8.60 a `build/java-ref-1.8.60/` (o usa
`DEMONIS_JAVA_REF`). Todas las citas `archivo:línea` de este informe son de la 1.8.60.

## Qué existe ahora

| Entregable | Resultado |
| --- | --- |
| `tools/audit/audit_common.py` | Lexer mínimo Java/Kotlin (literales, comentarios, plantillas `${}`), emparejado de los 587 ficheros, extracción automática de la referencia 1.8.60 |
| `tools/audit/literal-diff.py` + `literal-verdicts.tsv` | T1: literales solo-Java clasificados en traducción, regex, texto y contrato; 33 veredictos |
| `tools/audit/traps.py` + `traps-verdicts.tsv` | T2: split con regex, split que conserva vacíos, caída de `switch` (con análisis de ramas `if/else`, `try/finally`), `return` en lambdas, `equals`, casts, cierre tras envío; 32 veredictos |
| `sprints/reports/s02-literales.md`, `s02-trampas.md` | Salidas revisadas: 0 sospechosos y 0 trampas sin veredicto |
| `.github/workflows/server-check.yml` | Las dos auditorías corren en CI y fallan si aparece algo sin veredicto |
| Correcciones en `game/src` y `login/src` | Lista abajo |

## Correcciones

Literales de protocolo corrompidos por la conversión mecánica (el conversor tradujo
operadores dentro de cadenas). Todos viajaban por el socket:

| Kotlin antes | Java | Efecto |
| --- | --- | --- |
| `"301651.inv()~"` | `"30165~1~"` (`client/Player.java:2243`) | Lista de hechizos con el Bouftou cargado mal formada |
| `"16.inv()~"`, `"17.inv()~"` | `"~16~"`, `"~17~"` (`client/Player.java:2742,2764`) | Apariencia de obvijevans en el `GM` rota |
| `"022;19035.inv()"`, `"022;18883.inv()"` | `"022;1~9035"`, `"022;1~8883"` (`game/GameClient.java:7778,7835`) | Mensaje `Im022` sin parámetros |
| `" xor "` | `"^"` (`entity/monster/Monster.java:1207`) | Gráfico de los grupos de monstruos |
| `"021!!;"` | `"021;"` (`client/Player.java:7893`) | Mensaje `Im021` al crear tónico (el `!!` lo metió la herramienta de nulabilidad) |
| `"?,?,...,?"` con 15 | 14 (`feature/gladiatrool/GladiaRewards.java:29,139`) | Monturas de recompensa con un ancestro de más |

Otras:

- `SocketManager.GAME_SEND_Re_PACKET`: el parámetro `Mount` era no nulo y tres llamadas
  pasaban `uncheckedCast<Mount>(null)`; Kotlin lanzaba NPE al entrar y los avisos `ReEr` y
  `Re-` no salían nunca (`common/SocketManager.java:247`). Ahora el parámetro es nulable.
- Caídas de `switch` del Java que el `when` no reproducía:
  `AE` responde también `Af` (`game/GameClient.java:1766`), la IA da -1000 al efecto 265
  (`fight/ia/util/Function.java:4903`) y `tpCim` con el área 26 acaba en 8534/196 tras los dos
  teleport (`kernel/Constant.java:3385`).
- `SmartLootEngine`: el `split` del Kotlin conservaba un vacío final y aceptaba reglas que el
  Java descarta por tamaño (`game/world/SmartLootEngine.java:186`).
- `GameplayOptions`: sin la ruta fija de Windows; `DEMONIS_GAME_CONFIG` opcional.
- Login (T4, commit `23b65c8`): `kick()` con `closeOnFlush()` para que llegue el `AlEf`; lo
  que llega tras el kick se ignora.
- Restos del conversor en textos y nombres: `setCurJobAction!!$bridge`, "mercenario!!",
  "Objeto Interactivo!!", "[v1.5.4]!!".

## T3: nulabilidad escondida

`World.uncheckedCast` es `v as T` sin comprobar: un getter declarado no nulo podía devolver
null. Comprobado en bytecode: el compilador conserva los `x != null` sobre esos valores, así
que el riesgo real era pasar el null a un parámetro no nulo de Kotlin (caso `Re`).

Hechos (a): `Player.getGroupe/getSlaveLeader/getCurrentCompagnon/getAllTitle/getParty/
getGuildMember/get_traque/getInHouse/getCurJobAction` y `Fight.getCollector/getPrism/
getFighterByPerso/getFighterByID` pasan a tipo nulable (la firma JVM no cambia). En los
llamadores de `getGroupe` se usan llamadas seguras con el mismo resultado; en el resto se
pone `!!` donde el Java desreferenciaba igual (misma NPE). El presupuesto de `!!` del game
sube de 12.843 a 12.990 con esa justificación en `config/unsafe-calls.budget`; S03 los quita.
`.sellitem` sin grupo responde "Comando desactivado" donde el Java lanzaba NPE.

Pendiente para S03, por decisión: 147 llamadas a `uncheckedCast` (62 en `World.kt`, lecturas
de plantillas; 19 en `GameMap.kt`; los cinco getters de `Player` con cientos de llamadores,
`getAccount`, `getFight`, `getCurMap`, `getGameClient`, `getExchangeAction`; `GameClient.getPlayer/getAccount`;
`Fight.getMap/getMapOld/getInit0/getInit1/getOrderPlaying`, siempre asignados en combate).
Revisadas todas las que pasan `uncheckedCast(null)` como argumento: las demás van a parámetros nulables.

## Revisado sin cambios

- 18 casts `as Int`/`as Double`: el Java hace el mismo unboxing (`(Integer)`, `(int)`, `(Double)`).
- 0 `return` pelados en lambdas de colección (detector probado con casos sintéticos).
- `equals`: solo `GladiaFightRules.Link` lo redefine, en los dos lados; el resto compara identidad
  igual que el `==` del Java.
- 17 comparaciones de cadenas con `==` en el Java (identidad): las de cadena vacía y `loi == "exo"`
  comparan literales internados; `GameClient.java:4715` compara un precio que ya se filtró con
  `price <= 0`. Mismo resultado práctico.

## Comandos y resultado

```
python3 tools/audit/literal-diff.py --report sprints/reports/s02-literales.md   # pendientes=0
python3 tools/audit/traps.py --report sprints/reports/s02-trampas.md           # pendientes=0
./gradlew build detekt          # BUILD SUCCESSFUL
tools/unsafe-calls-ratchet.sh   # game 12990 (12990), login 162 (162)
```

Con las imágenes reconstruidas:

```
tools/smoke/run_all_demonis.sh   # pass=19 skip=1 fail=0
cd ../client && npx pnpm@10.14.0 exec vitest run --project e2e \
  tools/bot/e2e/sprint03-login.e2e.ts tools/bot/e2e/sprint04-enter.e2e.ts
                                 # 6 de 9: sprint03 4 de 4; sprint04 "wrong password ends
                                 # closed with AlEf" y "second login ... gets AlEd" pasan
```

Los tres de `sprint04` que fallan (`dctest1 enters the world`, `two accounts enter`,
`resetCharacter`) se quedan en fase `entering` tras recibir `GDM` y `GA0`: es la ráfaga `GD`+`GI`
del cliente, fuera de alcance según la spec. En S00 pasaban 3 de 9. Los logs de game y login no
registran ninguna excepción durante las pruebas.

## Dudas abiertas

- Las caídas de `switch` se reproducen tal cual porque el Java es la referencia, aunque dos son
  claramente fallos de upstream (`tpCim` área 26, efecto 265). Si se quieren corregir, es una
  decisión de juego aparte.
- El delta 1.8.60 a 1.8.102 sigue sin portar (sprint de sincronización pendiente).
