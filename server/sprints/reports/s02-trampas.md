# S02 T2: trampas del playbook

Generado por `tools/audit/traps.py`; veredictos en `tools/audit/traps-verdicts.tsv`. Java de referencia: 1.8.60 (commit `39c3fe6`).

| Comprobación | Hallazgos | Sin veredicto | Bloquea |
| --- | --- | --- | --- |
| split-regex | 0 | 0 | sí |
| caida | 6 | 0 | sí |
| return-lambda | 0 | 0 | sí |
| cast | 18 | 0 | sí |
| cierre | 0 | 0 | sí |
| split-vacios | 7 | - | no (informativa) |
| equals | 1 | - | no (informativa) |

Veredictos que ya no casan con nada: 0.

## split-regex

Sin hallazgos.

## caida

| Fichero:línea | Código | Detalle | Veredicto | Nota |
| --- | --- | --- | --- | --- |
| `build/java-ref-1.8.60/Demonis/02-game/src/game/GameClient.java:1766` | `case 'E':` | Kotlin: game/src/game/GameClient.kt | corregido | El Kotlin no caía en 'f'; ahora AE también responde Af como el Java (GameClient.kt, parseAccountPacket). |
| `build/java-ref-1.8.60/Demonis/02-game/src/game/GameClient.java:6468` | `case 34://Get quest on sign.` | Kotlin: game/src/game/GameClient.kt | equivalente | La caída llega a gameTryCastSpell, que sale sin efecto: GA034<id> no lleva ";" (GameClient.java:6813). |
| `build/java-ref-1.8.60/Demonis/02-game/src/fight/ia/util/Function.java:4903` | `case 265:` | Kotlin: game/src/fight/ia/util/Function.kt | corregido | El -250 * jet del Java se pisaba con -1000 al caer en 765; el Kotlin da ya -1000. |
| `build/java-ref-1.8.60/Demonis/02-game/src/job/JobAction.java:1908` | `case "over" : {` | Kotlin: game/src/job/JobAction.kt | equivalente | setNewPuit no tiene llamadores ni en Java ni en Kotlin ("FONCTION PAS UTILISE"). |
| `build/java-ref-1.8.60/Demonis/02-game/src/job/JobAction.java:1922` | `case "exo" : {` | Kotlin: game/src/job/JobAction.kt | equivalente | Ídem: setNewPuit es código muerto. |
| `build/java-ref-1.8.60/Demonis/02-game/src/kernel/Constant.java:3385` | `case 26:` | Kotlin: game/src/kernel/Constant.kt | corregido | tpCim: el Java teletransporta a 9398 y luego al default 8534; el Kotlin hace ahora los dos. |

## return-lambda

Sin hallazgos.

## cast

| Fichero:línea | Código | Detalle | Veredicto | Nota |
| --- | --- | --- | --- | --- |
| `game/src/client/Player.kt:6833` | `if ((this.getExchangeAction()!!.value as Int) != 0) {` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/client/Player.kt:6834` | `var collector = World.world.getCollector((this.getExchangeAction()!!.value as Int))` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/common/ConditionParser.kt:121` | `val result = jep.evaluate(node) as Double` | as Double | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/game/GameClient.kt:139` | `var target = World.world.getPlayer((exchangeAction!!.value as Int))` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/game/GameClient.kt:162` | `var target = World.world.getPlayer((exchangeAction!!.value as Int))` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/game/GameClient.kt:204` | `var collector = World.world.getCollector((exchangeAction!!.value as Int))` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/game/GameClient.kt:4609` | `var currentHdv = (World.world.getHdv(java.lang.Math.abs((this.player!!.getExchangeAction()!!.value as Int))))` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/game/GameClient.kt:4646` | `var curHdv = World.world.getHdv(java.lang.Math.abs((this.player!!.getExchangeAction()!!.value as Int))) ?: return` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/client/Account.kt:463` | `if ((this.currentPlayer!!.getExchangeAction().value as Int) >= 0)` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/database/statics/data/MountData.kt:17` | `getData("SELECT * from 'world.entity.mounts' WHERE 'id' = " + (obj as Int) + ";").use { result ->` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/entity/npc/NpcQuestion.kt:387` | `val npc = map.getNpc((player.exchangeAction!!.value as Int)) ?: continue` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/feature/heroes/HeroQuestSync.kt:46` | `try { npc = if (packet.startsWith("DC")) Integer.parseInt(packet.substring(2).trim()) else p.getExchangeAction()!!.value as Int }` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/feature/heroes/HeroTeamJournal.kt:42` | `fresh.quests.sortWith(Comparator.comparingInt { q -> q["id"] as Int }); CACHE.put(p, fresh)` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/other/Action.kt:289` | `var banker = player.getCurMap().getNpc(dialogue.value as Int)` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/quest/Quest.kt:235` | `.exchangeAction!!.value) as Int).template.id == questStep.npc!!.id) {` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/quest/Quest.kt:248` | `if (player.exchangeAction != null && player.exchangeAction!!.type == ExchangeAction.TALKING_WITH && player.curMap!!.getNpc((player.exchangeA` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/quest/Quest.kt:254` | `if (player.exchangeAction != null && player.exchangeAction!!.type == ExchangeAction.TALKING_WITH && player.curMap!!.getNpc((player.exchangeA` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |
| `game/src/quest/Quest.kt:262` | `10 -> if (player.exchangeAction != null && player.exchangeAction!!.type == ExchangeAction.TALKING_WITH && player.curMap!!.getNpc((player.exc` | as Int | equivalente | El Java hace el mismo cast de unboxing sobre Object ((Integer)/(int)/(Double)); falla en los mismos casos. |

## cierre

Sin hallazgos.

## equals

| Fichero:línea | Código | Detalle | Veredicto | Nota |
| --- | --- | --- | --- | --- |
| `game/src/feature/gladiatrool/GladiaFightRules.kt:39` | `override fun equals(v: Any?): Boolean {` | clase Link | equivalente | El Java GladiaFightRules.Link también redefine equals: el == del Kotlin compara igual. |

## split-vacios (informativa)

`split` de Kotlin que conserva vacíos finales. Solo cambia el resultado si la entrada acaba en separador y el código mira el tamaño o el último elemento. Revisados con veredicto los de los ficheros prioritarios.

| Fichero | Hallazgos | Con veredicto |
| --- | --- | --- |
| `game/src/feature/hdv/AutoHdvRules.kt` | 2 | 2 |
| `login/src/org/starloco/locos/exchange/packet/PacketHandler.kt` | 2 | 2 |
| `game/src/common/Formulas.kt` | 1 | 1 |
| `game/src/entity/monster/Monster.kt` | 1 | 1 |
| `login/src/org/starloco/locos/login/packet/PacketHandler.kt` | 1 | 1 |
