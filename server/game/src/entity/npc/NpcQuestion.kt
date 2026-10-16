package entity.npc

import client.Player
import common.ConditionParser
import game.world.World
import job.JobStat
import kernel.Constant
import `object`.GameObject
import other.Action
import other.Dopeul
import quest.Quest
import org.slf4j.LoggerFactory
import client.getMetierByID
import client.getCAC
import client.getItemTemplate
import client.getObjetByPos
import client.hasItemTemplate
import client.getStringVar
import client.getQuestPersoByQuest

private val log = LoggerFactory.getLogger("entity.npc.NpcQuestion")

class NpcQuestion(val id: Int, val anwsers: String, var args: String,
                  private val condition: String, private val falseQuestion: String) {

    fun conditionsReponse(player: Player): String {
        var str = ""
        try {
            val split = this.anwsers.javaSplit(";")
            var first = true
            if (split.isNotEmpty()) {
                for (loc1 in split) {
                    if (loc1.equals("", ignoreCase = true))
                        continue

                    val answer = World.world.answers[Integer.parseInt(loc1)] ?: continue

                    var ok = true

                    for (action in answer.actions) {
                        when (action.id) {
                            15 -> {// Si se da una llave
                                val args = action.args
                                val clef = Integer.parseInt(args!!.javaSplit(",")[2])
                                if (!player.hasItemTemplate(clef, 1))
                                    ok = false
                            }
                            16 -> {// Si se muestra una llave
                                val args = action.args
                                val clef = Integer.parseInt(args!!.javaSplit(",")[2])
                                if (!player.hasItemTemplate(clef, 1))
                                    ok = false
                            }
                            6 -> {// Si se aprende un oficio
                                val mId = Integer.parseInt(action.args!!.javaSplit(",")[0])
                                val cId = Integer.parseInt(action.args!!.javaSplit(",")[1])
                                if (player.curMap!!.id != cId.toShort())
                                    ok = false
                                else if (player.getMetierByID(mId) != null)
                                    ok = false // Si a déjé el oficio, entonces se dégage
                            }

                            40 -> {// Si se aprende una quéte
                                if (!player.questPerso.isEmpty()) {
                                    for (QP in player.questPerso.values) {
                                        if (QP.quest!!.id == Integer.parseInt(action.args!!))
                                            ok = false // Si a la quéte se dégage
                                    }
                                }
                            }

                            997 -> {
                                val mId2 = Integer.parseInt(action.args!!.javaSplit(",")[0])
                                val cId2 = Integer.parseInt(action.args!!.javaSplit(",")[1])
                                if (player.curMap!!.id != cId2.toShort())
                                    ok = false
                                else if (player.getMetierByID(mId2) != null)
                                    ok = false // Si a déjé el oficio, entonces se dégage
                            }
                        }
                    }

                    if (!player.questPerso.isEmpty() && ok) // por quéte
                    {
                        for (QP in player.questPerso.values) {
                            if (QP.isFinish || QP.quest == null)
                                continue
                            for (q in QP.quest.questSteps) {
                                if (q == null)
                                    continue
                                if (QP.isQuestStepIsValidate(q))
                                    continue
                                if (q.validationType == answer.id) {
                                    when (q.type.toInt()) {
                                        3 -> {// Si se debe dar de objetos
                                            for (_entry in q.getItemNecessaryList().entries) {
                                                if (!player.hasItemTemplate(_entry.key, _entry.value)) {
                                                    ok = false
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    if (ok) {
                        val s = Constant.HUNTING_QUESTS
                        for (v in s.indices) {
                            if (Integer.parseInt(s[v][6]) == answer.id) // Si la respuesta es una traque de monstruos
                            {
                                for (QP in player.questPerso.values) {
                                    var k = true
                                    if (QP.quest!!.id == Integer.parseInt(s[v][5])) // Si a la quéte
                                    {
                                        k = false
                                        val suiveur = player.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)
                                        if (suiveur != null) // Si a un pnj suiveur
                                        {
                                            ok = suiveur.template.id == Integer.parseInt(s[v][4])
                                            break
                                        } else
                                            ok = false
                                    }
                                    if (k)
                                        ok = false
                                }
                            }
                        }
                    }

                    if (ok) // En función de respuestas
                    {
                        val map = player.curMap
                        var mobId: Int
                        var certificat: Int

                        val dopeuls = Action.getDopeul()
                        when (answer.id) {
                            4643 -> if (player.getALvl() > 10)
                                ok = false
                            4644 -> if (player.getALvl() <= 10 || player.getALvl() > 20)
                                ok = false
                            4645 -> if (player.getALvl() <= 20 || player.getALvl() > 30)
                                ok = false
                            4646 -> if (player.getALvl() <= 30 || player.getALvl() > 40)
                                ok = false
                            4647 -> if (player.getALvl() <= 40 || player.getALvl() > 50)
                                ok = false
                            4648 -> if (player.getALvl() <= 50 || player.getALvl() > 60)
                                ok = false
                            4649 -> if (player.getALvl() <= 60 || player.getALvl() > 70)
                                ok = false
                            4650 -> if (player.getALvl() <= 70 || player.getALvl() > 80)
                                ok = false
                            4651 -> if (player.getALvl() <= 80 || player.getALvl() > 90)
                                ok = false
                            4652 -> if (player.getALvl() <= 90)
                                ok = false
                            4639 -> if (player.get_align() != 2.toByte())
                                ok = false
                            4637 -> if (player.get_align() != 2.toByte())
                                ok = false
                            4641 -> if (player.get_align() != 1.toByte())
                                ok = false
                            4638 -> if (player.get_align() != 1.toByte())
                                ok = false
                            4653 -> if (!player.hasItemTemplate(9811, 1))
                                ok = false
                            4654 -> if (!player.hasItemTemplate(9812, 1))
                                ok = false
                            4655 -> if (!player.hasItemTemplate(9811, 1))
                                ok = false
                            4656 -> if (!player.hasItemTemplate(9812, 1) || player.get_align() != 2.toByte())
                                ok = false
                            4657 -> if (!player.hasItemTemplate(9812, 1) || player.get_align() != 1.toByte())
                                ok = false
                            7453 -> if (!player.hasItemTemplate(10563, 1))
                                ok = false
                            2769 -> if (!player.hasItemTemplate(8077, 10)
                                    || !player.hasItemTemplate(8076, 10)
                                    || !player.hasItemTemplate(8075, 10)
                                    || !player.hasItemTemplate(8064, 10))
                                ok = false
                            2754 -> {
                                if (player.curMap!!.id != 9717.toShort())
                                    ok = false
                                else if (player.hasSpell(414))
                                    ok = false
                                else if (!player.hasItemTemplate(7904, 50)
                                        || !player.hasItemTemplate(7903, 50))
                                    ok = false
                            }
                            2962 -> if (player.curMap!!.id != 10199.toShort())
                                ok = false
                            2963 -> if (player.curMap!!.id != 10213.toShort())
                                ok = false
                            3355 -> {
                                val q = Quest.getQuestById(198)
                                if (q != null)
                                    if (player.getQuestPersoByQuest(q) != null)
                                        ok = false
                            }
                            528 -> {
                                if (player.hasItemTemplate(1469, 1))
                                    ok = false
                                else if (player.getMetierByID(26) != null)
                                    ok = false
                            }
                            530 -> if (!player.hasItemTemplate(1469, 1))
                                ok = false
                            531 -> if (!player.hasItemTemplate(1470, 1))
                                ok = false
                            532 -> if (!player.hasItemTemplate(1471, 1))
                                ok = false
                            534 -> if (!player.hasItemTemplate(1472, 1))
                                ok = false
                            2047 -> {
                                if (player.hasItemTemplate(2107, 1))
                                    ok = false
                                else if (!player.hasItemTemplate(2106, 1))
                                    ok = false
                                else if (player.getMetierByID(36) != null)
                                    ok = false
                            }
                            2037 -> {
                                if (player.hasItemTemplate(2106, 1))
                                    ok = false
                                else if (!player.hasItemTemplate(2107, 1))
                                    ok = false
                            }
                            2013 -> {
                                if (player.hasItemTemplate(2106, 1))
                                    ok = false
                                else if (player.hasItemTemplate(2107, 1))
                                    ok = false
                            }
                            1968 -> {
                                if (!player.hasItemTemplate(2039, 1))
                                    ok = false
                                else if (!player.hasItemTemplate(2041, 1))
                                    ok = false
                            }
                            1962 -> if (player.hasItemTemplate(2039, 1))
                                ok = false
                            1967 -> if ((!player.hasItemTemplate(2039, 1))
                                    || (player.hasItemTemplate(2041, 1)))
                                ok = false
                            1509 -> {// Entrainerse con un dopeul
                                if (dopeuls.containsKey(map!!.id.toInt())) {
                                    mobId = dopeuls[map.id.toInt()]!!.first
                                    certificat = Constant.getCertificatByDopeuls(mobId)
                                    if (certificat != -1) {
                                        if (player.hasItemTemplate(certificat, 1)) {
                                            val date = player.getItemTemplate(certificat, 1)!!.txtStat[Constant.STATS_DATE]
                                            val timeStamp = java.lang.Long.parseLong(date!!.javaSplit("#")[3])
                                            if (System.currentTimeMillis() - timeStamp <= 86400000) {
                                                ok = false
                                            }
                                        }
                                    }
                                }
                            }

                            1419 -> {// renseignerse con un dopeul
                                if (dopeuls.containsKey(map!!.id.toInt())) {
                                    mobId = dopeuls[map.id.toInt()]!!.first
                                    certificat = Constant.getCertificatByDopeuls(mobId)
                                    if (certificat != -1) {
                                        if (player.hasItemTemplate(certificat, 1)) {
                                            val date = player.getItemTemplate(certificat, 1)!!.txtStat[Constant.STATS_DATE]
                                            try {
                                                val timeStamp = java.lang.Long.parseLong(date!!.javaSplit("#")[3])
                                                if (System.currentTimeMillis() - timeStamp <= 86400000) {
                                                    ok = false
                                                }
                                            } catch (ignored: Exception) {
                                            }
                                        }
                                    }
                                }
                            }

                            6772 -> {// Combatir cada dopeul
                                if (!player.questPerso.isEmpty()) {
                                    for (QP in player.questPerso.values) {
                                        if (QP.quest!!.id == 470) {
                                            ok = false
                                        }
                                    }
                                }
                            }

                            3627 -> {// Dar los objetos, mapid 10437
                                if (!player.questPerso.isEmpty()) {
                                    for (QP in player.questPerso.values) {
                                        if (QP.quest!!.id == 232) {
                                            ok = false
                                        }
                                    }
                                    ok = !ok
                                } else {
                                    ok = false
                                }
                            }

                            6701 -> {// Si se a déjé el trousseau de llave
                                if (player.hasItemTemplate(10207, 1))
                                    ok = false
                                else if (Dopeul.hasOneDoplon(player) == -1)
                                    ok = false
                            }

                            6699 -> {// Aprender el hechizo de su clase
                                val curMap = player.curMap
                                val idMap = World.world.getTempleByClasse(player.classe)
                                if (curMap!!.id == idMap.toShort()) // Si se es en el templo de nuestro clase
                                {
                                    // si se a el doplon de clase
                                    ok = player.hasItemTemplate(Dopeul.getDoplonByClasse(player.classe), 1) && !player.hasSpell(Constant.getSpecialSpellByClasse(player.classe))
                                } else
                                    ok = false
                            }// Hacer sobria la acción id
                            6599 -> {//Olvidar un hechizo
                            }
                            7326 -> {// Resetea característico
                                val curMap2 = player.curMap
                                val idMap2 = World.world.getTempleByClasse(player.classe)
                                if (curMap2!!.id == idMap2.toShort()) // Si se es en el templo de nuestro clase
                                {
                                    if (!player.hasItemTemplate(Dopeul.getDoplonByClasse(player.classe), 1))
                                        ok = false // si se a el doplon de clase
                                    if (player.hasItemTemplate(10601, 1))
                                        ok = false // Si se a el certificado de restat
                                } else
                                    ok = false
                            }// Hacer sobria la acción id
                        }
                    }

                    // TODO : Faudrait todo retomar con una gestión en la BDD pero yo he la flemme
                    if (ok) // en función del cac para el gladiatroll
                    {
                        if (answer.id == 7769) {
                            if (feature.gladiatrool.GladiaRuntime.enabled()) {
                                // La losa registra el incarnation sin equipar el arma histórico.
                                ok = feature.gladiatrool.GladiaRuntime.hasEntryIncarnation(player)
                            } else {
                                val CAC = player.getCAC()
                                if (CAC == null || !(Constant.isGladiatroolWeapon(CAC.template.id)))
                                    ok = false
                            }
                        }
                    }

                    if (ok) {
                        if (!first)
                            str += ";"
                        str += answer.id
                        first = false
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error en conditionsReponse", e)
        }
        return str
    }

    fun parse(player: Player): String {
        val frigost = feature.frigost.quests.FrigostQuestRuntime.dialog(player, this.id)
        if (frigost != null) return frigost

        if (this.condition != "") {
            if (!ConditionParser.validConditions(player, this.condition)) {
                if (this.falseQuestion.contains("|")) {
                    return World.world.getNPCQuestion(NpcDialogueProtocol.getFallbackQuestionId(this.falseQuestion))!!.parse(player)
                } else {
                    return World.world.getNPCQuestion(Integer.parseInt(this.falseQuestion))!!.parse(player)
                }
            }
        }

        var str = this.id.toString()

        if (this.args != "") str += ";" + parseArgs(this.args, player)
        if (this.anwsers != "") {
            val arg = this.conditionsReponse(player)
            if (!arg.isEmpty()) str += "|$arg"
        }

        if (player.getItemTemplate(10207) != null) {
            for (i in player.getItemTemplate(10207)!!.txtStat.values.toString().javaSplit(",")) {
                val map = player.curMap ?: continue

                val npc = map.getNpc((player.exchangeAction!!.value as Int)) ?: continue

                val template = npc.template ?: continue

                if (Dopeul.parseConditionTrousseau(i.replace(" ", ""), template.id, map.id.toInt())) {
                    for (rep in this.anwsers.javaSplit(";")) {
                        if (rep.isEmpty()) continue
                        val answer = World.world.getNpcAnswer(Integer.parseInt(rep)) ?: continue

                        for (action in answer.actions) {
                            if (action.id == 15) {
                                str += (if (str.contains("|")) ";6605" else "|6605")
                                break
                            }
                            if (action.id == 16) {
                                str += (if (str.contains("|")) ";6604" else "|6604")
                                break
                            }
                        }

                        if (str.contains("6604") || str.contains("6605")) break
                    }
                }
            }
        }

        return feature.gladiatrool.GladiaRuntime.dialog(player, this.id, str)!!
    }

    private fun parseArgs(args: String, player: Player): String {
        var arg = args
        arg = arg.replace("[name]", player.getStringVar("name"))
        arg = arg.replace("[bankCost]", player.getStringVar("bankCost"))
        arg = arg.replace("[points]", player.getStringVar("points"))
        arg = arg.replace("[pointsVote]", player.getStringVar("pointsVote"))
        arg = arg.replace("[nbrOnline]", player.getStringVar("nbrOnline"))
        arg = arg.replace("[align]", player.getStringVar("align"))
        return arg
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

