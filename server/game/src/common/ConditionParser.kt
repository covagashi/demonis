/*
Versión: 1.0.67
Author: Demonis contributor
Script/File: ConditionParser.java
Descripción: Evalúa las condiciones de gameplay, cuya variable de puntos tienda compatible con las cuentas locaux.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package common;

import area.map.GameMap;
import client.Player;
import fight.spells.EffectConstant;
import game.world.World.Couple;
import job.JobStat;
import kernel.Constant;
import `object`.GameObject;
import org.apache.commons.lang3.ArrayUtils;
import org.nfunk.jep.JEP;
import org.nfunk.jep.Node;
import org.nfunk.jep.ParseException;
import other.Action;
import quest.Quest;
import quest.QuestPlayer;
import quest.QuestStep;

import java.util.ArrayList;
import java.util.Locale;
import org.slf4j.LoggerFactory
import client.getMetierByID
import client.getAlignMap
import client.getGrade
import client.getItemTemplate
import client.getMaxPod
import client.getObjetByPos
import client.hasItemTemplate
import client.removeByTemplateID
import client.getTotalStats
import client.getQuestPersoByQuest
import client.getQuestPersoByQuestId

private val log = LoggerFactory.getLogger("common.ConditionParser")

class ConditionParser {

    companion object {

        @JvmStatic
        fun validConditions(perso: Player?, req: String?): Boolean {
            var req = req
            if (req == null || req == "")
                return true
            if (req.contains("BI"))
                return false
            if (perso == null)
                return false
            val jep = JEP()
            req = req.replace("&", "&&").replace("=", "==").replace("|", "||").replace("!", "!=").replace("~", "==")
            if (req.contains("Sc"))
                return true
            if (req.contains("Pg")) // Sabido los dons que el se gana cuando de quétes de alineación, connaissance de pociones etc ... aún no está codificado !
                return false
            if (req.contains("RA"))
                return haveRA(req, perso)
            if (req.contains("RO"))
                return haveRO(req, perso)
            if (req.contains("Mph"))
                return haveMorph(req, perso)
            if (req.contains("PO"))
                req = havePO(req, perso)
            if (req.contains("PN"))
                req = canPN(req, perso)
            if (req.contains("PJ"))
                req = canPJ(req, perso)
            if (req.contains("JOB"))
                req = haveJOB(req, perso)
            if (req.contains("NPC"))
                return haveNPC(req, perso)
            if (req.contains("QEt"))
                return haveQEt(req, perso)
            if (req.contains("QE"))
                return haveQE(req, perso)
            if (req.contains("QT"))
                return haveQT(req, perso)
            if (req.contains("Ce"))
                return haveCe(req, perso)
            if (req.contains("TiT"))
                return haveTiT(req, perso)
            if (req.contains("Ti"))
                return haveTi(req, perso)
            if (req.contains("Qa"))
                return haveQa(req, perso)
            if (req.contains("Pj"))
                return havePj(req, perso)
            if (req.contains("AM"))
                return haveMetier(req, perso)

            try {
                //Stats stuff entendido
                jep.addVariable("CI", perso.getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE).toDouble())
                jep.addVariable("CV", perso.getTotalStats().getEffect(EffectConstant.STATS_ADD_VITA).toDouble())
                jep.addVariable("CA", perso.getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL).toDouble())
                jep.addVariable("CW", perso.getTotalStats().getEffect(EffectConstant.STATS_ADD_SAGE).toDouble())
                jep.addVariable("CC", perso.getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN).toDouble())
                jep.addVariable("CS", perso.getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC).toDouble())
                jep.addVariable("CM", perso.getTotalStats().getEffect(EffectConstant.STATS_ADD_PM).toDouble())
                //Stats de bases
                jep.addVariable("Ci", perso.getStats().getEffect(EffectConstant.STATS_ADD_INTE).toDouble())
                jep.addVariable("Cs", perso.getStats().getEffect(EffectConstant.STATS_ADD_FORC).toDouble())
                jep.addVariable("Cv", perso.getStats().getEffect(EffectConstant.STATS_ADD_VITA).toDouble())
                jep.addVariable("Ca", perso.getStats().getEffect(EffectConstant.STATS_ADD_AGIL).toDouble())
                jep.addVariable("Cw", perso.getStats().getEffect(EffectConstant.STATS_ADD_SAGE).toDouble())
                jep.addVariable("Cc", perso.getStats().getEffect(EffectConstant.STATS_ADD_CHAN).toDouble())
                //Otro
                jep.addVariable("Ps", perso.get_align().toDouble())//Alineación
                jep.addVariable("Pa", perso.getALvl().toDouble())
                jep.addVariable("PP", perso.getGrade().toDouble())//Grado
                jep.addVariable("PL", perso.getLevel().toDouble())//Nivel
                jep.addVariable("PK", perso.getKamas().toDouble())//Kamas
                jep.addVariable("PG", perso.getClasse().toDouble())//Clase
                jep.addVariable("PS", perso.getSexe().toDouble())//Sexo
                jep.addVariable("PZ", 1.0)//Abono
                jep.addVariable("PX", (perso.getGroupe() != null))//Nivel GM
                jep.addVariable("PW", perso.getMaxPod().toDouble())//MaxPod
                if (perso.getCurMap().getSubArea() != null)
                    jep.addVariable("PB", perso.getCurMap().getSubArea()!!.id.toDouble())//Subárea
                jep.addVariable("PR", (if (perso.getWife() > 0) 1 else 0).toDouble())//Novio o no
                jep.addVariable("SI", perso.getCurMap().getId().toDouble())//Mapid
                jep.addVariable("MiS", perso.getId().toDouble())//Las piedras de ames su lancables uniquement por el lanzador.
                jep.addVariable("MA", perso.getAlignMap().toDouble())//Pandala
                jep.addVariable("PSB", perso.getAccount().getBoutiquePoints().toDouble())//Puntos Tienda
                jep.addVariable("CF", (if (perso.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR) == null) -1 else perso.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)!!.getTemplate().getId()).toDouble())//Personaje suiveur

                val node = jep.parse(req)
                val result = jep.evaluate(node) as Double
                return result == 1.0
            } catch (e: ParseException) {
                log.error("Error en validConditions", e)
            }
            return false
        }

        private fun haveMorph(c: String, p: Player): Boolean {
            if (c.equals("", ignoreCase = true))
                return false
            var morph = -1
            try {
                morph = (if (c.contains("==")) c.javaSplit("==")[1] else c.javaSplit("!=")[1]).toInt()
            } catch (e: Exception) {
                log.error("Error en haveMorph", e)
            }
            if (p.getMorphId() == morph)
                return c.contains("==")
            else
                return !c.contains("==")
        }

        private fun haveMetier(c: String, p: Player): Boolean {
            if (p.getMetiers() == null || p.getMetiers().isEmpty())
                return false
            for (entry in p.getMetiers().entries) {
                if (entry.value != null)
                    return true
            }
            return false
        }

        private fun havePj(c: String, p: Player): Boolean {
            if (c.equals("", ignoreCase = true))
                return false
            for (s in c.javaSplit("||")) {
                val k = s.javaSplit("==")
                val id: Int
                try {
                    id = k[1].toInt()
                } catch (e: Exception) {
                    log.error("Error en havePj", e)
                    continue
                }
                if (p.getMetierByID(id) != null)
                    return true
            }
            return false
        }

        //Haber la quéte en patios
        private fun haveQa(req: String, player: Player): Boolean {
            val id = (if (req.contains("==")) req.javaSplit("==")[1] else req.javaSplit("!=")[1]).toInt()
            val q = Quest.getQuestById(id)
            if (q == null)
                return (!req.contains("=="))

            val qp = player.getQuestPersoByQuest(q)
            if (qp == null)
                return (!req.contains("=="))

            return !qp.isFinish || (!req.contains("=="))

        }

        // étre é el etapa id. Ella no debe étre validado y aquella de antes deben el étre.
        private fun haveQEt(req: String, player: Player): Boolean {
            val id = (if (req.contains("==")) req.javaSplit("==")[1] else req.javaSplit("!=")[1]).toInt()
            val qe = QuestStep.getQuestStepById(id)
            if (qe != null) {
                val q = qe.getQuestData()
                if (q != null) {
                    val qp = player.getQuestPersoByQuest(q)
                    if (qp != null) {
                        val current = q.getCurrentQuestStep(qp)
                        if (current == null)
                            return false
                        if (current.id == qe.id)
                            return (req.contains("=="))
                    }
                }
            }
            return false
        }

        private fun haveTiT(req: String, player: Player): Boolean {
            if (req.contains("==")) {
                val split = req.javaSplit("==")[1]
                if (split.contains("&&")) {
                    val item = split.javaSplit("&&")[0].toInt()
                    val time = split.javaSplit("&&")[1].toInt()
                    val item2 = split.javaSplit("&&")[2].toInt()
                    if (player.hasItemTemplate(item2, 1)
                            && player.hasItemTemplate(item, 1)) {
                        val timeStamp = player.getItemTemplate(item, 1)!!.getTxtStat().get(Constant.STATS_DATE)!!.toLong()
                        if (System.currentTimeMillis() - timeStamp <= time)
                            return true
                    }
                }
            }
            return false
        }

        private fun haveTi(req: String, player: Player): Boolean {
            if (req.contains("==")) {
                val split = req.javaSplit("==")[1]
                if (split.contains(",")) {
                    val split2 = split.javaSplit(",")
                    val item = split2[0].toInt()
                    val time = split2[1].toInt() * 60 * 1000
                    if (player.hasItemTemplate(item, 1)) {
                        val timeStamp = player.getItemTemplate(item, 1)!!.getTxtStat().get(Constant.STATS_DATE)!!.toLong()
                        if (System.currentTimeMillis() - timeStamp > time)
                            return true
                    }
                }
            }
            return false
        }

        private fun haveCe(req: String, player: Player): Boolean {
            val dopeuls = Action.getDopeul()
            val map = player.getCurMap()
            if (dopeuls.containsKey(map.getId().toInt())) {
                val couple = dopeuls[map.getId().toInt()]
                if (couple == null)
                    return false

                val IDmob: Int = couple.first
                val certificat = Constant.getCertificatByDopeuls(IDmob)

                if (certificat == -1)
                    return false

                if (player.hasItemTemplate(certificat, 1)) {
                    var txt = player.getItemTemplate(certificat, 1)!!.getTxtStat().get(Constant.STATS_DATE)!!
                    if (txt.contains("#"))
                        txt = txt.javaSplit("#")[3]
                    val timeStamp = txt.toLong()
                    return System.currentTimeMillis() - timeStamp > 86400000
                } else
                    return true
            }
            return false
        }

        // Haber la quéte en patios.
        private fun haveQE(req: String, player: Player?): Boolean {
            if (player == null)
                return false
            val id = (if (req.contains("==")) req.javaSplit("==")[1] else req.javaSplit("!=")[1]).toInt()
            val qp = player.getQuestPersoByQuestId(id)
            if (req.contains("==")) {
                return qp != null && !qp.isFinish
            } else {
                return qp == null || qp.isFinish
            }
        }

        private fun haveQT(req: String, player: Player): Boolean {
            val id = (if (req.contains("==")) req.javaSplit("==")[1] else req.javaSplit("!=")[1]).toInt()

            val quest = player.getQuestPersoByQuestId(id)
            if (req.contains("=="))
                return (quest != null && quest.isFinish)
            else
                return (quest == null || !quest.isFinish)
        }

        private fun haveNPC(req: String, perso: Player): Boolean {
            when (perso.getCurMap().getId().toInt()) {
                9052 -> {
                    if (perso.getCurCell()!!.getId() == 268
                            && perso.get_orientation() == 7)//TODO
                        return true
                    // Java fall-through to casilla 8905
                    val cell = ArrayList<Int>()
                    for (i in "168,197,212,227,242,183,213,214,229,244,245,259".javaSplit(","))
                        cell.add(i.toInt())
                    if (cell.contains(perso.getCurCell()!!.getId().toInt()))
                        return true
                }

                8905 -> {
                    val cell = ArrayList<Int>()
                    for (i in "168,197,212,227,242,183,213,214,229,244,245,259".javaSplit(","))
                        cell.add(i.toInt())
                    if (cell.contains(perso.getCurCell()!!.getId().toInt()))
                        return true
                }
            }
            return false
        }

        private fun haveRO(condition: String, player: Player): Boolean {
            try {
                for (cond in condition.javaSplit("&&")) {
                    val split = cond.javaSplit("==")[1].javaSplit(",")
                    val id = split[0].toInt()
                    val qua = split[1].toInt()

                    if (player.hasItemTemplate(id, qua)) {
                        player.removeByTemplateID(id, qua)
                        return true
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14")
                        return false
                    }
                }
            } catch (e: Exception) {
                log.error("Error en haveRO", e)
            }
            return false
        }

        private fun haveRA(condition: String, player: Player): Boolean {
            try {
                for (cond in condition.javaSplit("&&")) {
                    val split = cond.javaSplit("==")[1].javaSplit(",")
                    val id = split[0].toInt()
                    val qua = split[1].toInt()

                    if (!player.hasItemTemplate(id, qua))
                        return false
                }
            } catch (e: Exception) {
                log.error("Error en haveRA", e)
            }
            return true
        }

        private fun havePO(cond: String, perso: Player)//Se reemplaza los PO por sus valores si posesión de el objeto
                : String {

            var Jump = false
            var ContainsPO = false
            var CutFinalLenght = true
            var copyCond = ""
            var finalLength = 0

            if (cond.contains("&&")) {
                for (cur in cond.javaSplit("&&")) {
                    if (cond.contains("==")) {
                        for (cur2 in cur.javaSplit("==")) {
                            if (cur2.contains("PO")) {
                                ContainsPO = true
                                continue
                            }
                            if (Jump) {
                                copyCond += cur2
                                Jump = false
                                continue
                            }
                            if (!cur2.contains("PO") && !ContainsPO) {
                                copyCond += cur2 + "=="
                                Jump = true
                                continue
                            }
                            if (cur2.contains("!="))
                                continue
                            ContainsPO = false
                            if (perso.hasItemTemplate(cur2.toInt(), 1)) {
                                copyCond += cur2.toInt().toString() + "==" +
                                        cur2.toInt()
                            } else {
                                copyCond += cur2.toInt().toString() + "==" + 0
                            }
                        }
                    }
                    if (cond.contains("!=")) {
                        for (cur2 in cur.javaSplit("!=")) {
                            if (cur2.contains("PO")) {
                                ContainsPO = true
                                continue
                            }
                            if (Jump) {
                                copyCond += cur2
                                Jump = false
                                continue
                            }
                            if (!cur2.contains("PO") && !ContainsPO) {
                                copyCond += cur2 + "!="
                                Jump = true
                                continue
                            }
                            if (cur2.contains("=="))
                                continue
                            ContainsPO = false
                            if (perso.hasItemTemplate(cur2.toInt(), 1)) {
                                copyCond += cur2.toInt().toString() + "!=" +
                                        cur2.toInt()
                            } else {
                                copyCond += cur2.toInt().toString() + "!=" + 0
                            }
                        }
                    }
                    copyCond += "&&"
                }
            } else if (cond.contains("||")) {
                for (cur in cond.javaSplit("||")) {
                    if (cond.contains("==")) {
                        for (cur2 in cur.javaSplit("==")) {
                            if (cur2.contains("PO")) {
                                ContainsPO = true
                                continue
                            }
                            if (Jump) {
                                copyCond += cur2
                                Jump = false
                                continue
                            }
                            if (!cur2.contains("PO") && !ContainsPO) {
                                copyCond += cur2 + "=="
                                Jump = true
                                continue
                            }
                            if (cur2.contains("!="))
                                continue
                            ContainsPO = false
                            if (perso.hasItemTemplate(cur2.toInt(), 1)) {
                                copyCond += cur2.toInt().toString() + "==" +
                                        cur2.toInt()
                            } else {
                                copyCond += cur2.toInt().toString() + "==" + 0
                            }
                        }
                    }
                    if (cond.contains("!=")) {
                        for (cur2 in cur.javaSplit("!=")) {
                            if (cur2.contains("PO")) {
                                ContainsPO = true
                                continue
                            }
                            if (Jump) {
                                copyCond += cur2
                                Jump = false
                                continue
                            }
                            if (!cur2.contains("PO") && !ContainsPO) {
                                copyCond += cur2 + "!="
                                Jump = true
                                continue
                            }
                            if (cur2.contains("=="))
                                continue
                            ContainsPO = false
                            if (perso.hasItemTemplate(cur2.toInt(), 1)) {
                                copyCond += cur2.toInt().toString() + "!=" +
                                        cur2.toInt()
                            } else {
                                copyCond += cur2.toInt().toString() + "!=" + 0
                            }
                        }
                    }
                    copyCond += "||"
                }
            } else {
                CutFinalLenght = false
                if (cond.contains("==")) {
                    for (cur in cond.javaSplit("==")) {
                        if (cur.contains("PO"))
                            continue
                        if (cur.contains("!="))
                            continue
                        if (perso.hasItemTemplate(cur.toInt(), 1))
                            copyCond += cur.toInt().toString() + "==" +
                                    cur.toInt()
                        else
                            copyCond += cur.toInt().toString() + "==" + 0
                    }
                }
                if (cond.contains("!=")) {
                    for (cur in cond.javaSplit("!=")) {
                        if (cur.contains("PO"))
                            continue
                        if (cur.contains("=="))
                            continue
                        if (perso.hasItemTemplate(cur.toInt(), 1))
                            copyCond += cur.toInt().toString() + "!=" +
                                    cur.toInt()
                        else
                            copyCond += cur.toInt().toString() + "!=" + 0
                    }
                }
            }
            if (CutFinalLenght) {
                finalLength = (copyCond.length - 2)//On retire les deux derniers carractéres (|| ou &&)
                copyCond = copyCond.substring(0, finalLength)
            }
            return copyCond
        }

        @JvmStatic
        fun canPN(cond: String, perso: Player)//On remplace le PN par 1 et si le nom correspond == 1 sinon == 0
                : String {
            var copyCond = ""
            for (cur in cond.javaSplit("==")) {
                if (cur.contains("PN")) {
                    copyCond += "1=="
                    continue
                }
                if (perso.getName().lowercase(Locale.getDefault()).compareTo(cur) == 0)
                    copyCond += "1"
                else
                    copyCond += "0"
            }
            return copyCond
        }

        @JvmStatic
        fun canPJ(cond: String, perso: Player)//On remplace le PJ par 1 et si le metier correspond == 1 sinon == 0
                : String {
            var copyCond = ""
            if (cond.contains("==")) {
                val cur = cond.javaSplit("==")
                if (perso.getMetierByID(cur[1].toInt()) != null)
                    copyCond = "1==1"
                else
                    copyCond = "1==0"
            } else if (cond.contains(">")) {
                if (cond.contains("||")) {
                    for (cur in cond.javaSplit("||")) {
                        if (!cur.contains(">"))
                            continue
                        val _cur = cur.javaSplit(">")
                        if (!_cur[1].contains(","))
                            continue
                        val m = _cur[1].javaSplit(",")
                        val js = perso.getMetierByID(m[0].toInt())
                        if (!copyCond.equals("", ignoreCase = true))
                            copyCond += "||"
                        if (js != null)
                            copyCond += js.get_lvl().toString() + ">" + m[1]
                        else
                            copyCond += "1==0"
                    }
                } else {
                    val cur = cond.javaSplit(">")
                    val m = cur[1].javaSplit(",")
                    val js = perso.getMetierByID(m[0].toInt())
                    if (js != null)
                        copyCond = js.get_lvl().toString() + ">" + m[1]
                    else
                        copyCond = "1==0"
                }
            }
            return copyCond
        }

        @JvmStatic
        fun haveJOB(cond: String, perso: Player): String {
            var copyCond = ""
            if (perso.getMetierByID(cond.javaSplit("==")[1].toInt()) != null)
                copyCond = "1==1"
            else
                copyCond = "0==1"
            return copyCond
        }
    }

    fun stackIfSimilar(obj: GameObject, newObj: GameObject, stackIfSimilar: Boolean): Boolean {
        if (feature.rarity.ItemRarity.tier(obj.getRarity()) > 0 || feature.rarity.ItemRarity.tier(newObj.getRarity()) > 0) return false
        when (obj.getTemplate().getId()) {
            10275, 8378 -> {
                if (obj.getTemplate().getId() == newObj.getTemplate().getId())
                    return false
            }
        }

        if (ArrayUtils.contains(Constant.ITEM_TYPE_WITH_RARITY, newObj.getTemplate().getType())) {
            return obj.getTemplate().getId() == newObj.getTemplate().getId() && stackIfSimilar
                    && obj.getStats().isSameStats(newObj.getStats())
                    && obj.isSameStats(newObj)
                    && obj.getMimibiote() == newObj.getMimibiote()
                    && (obj.getRarity() == newObj.getRarity())
                    && !Constant.isIncarnationWeapon(newObj.getTemplate().getId())
                    && newObj.getTemplate().getType() != Constant.ITEM_TYPE_CERTIFICAT_CHANIL
                    && newObj.getTemplate().getType() != Constant.ITEM_TYPE_FAMILIER
                    && !(newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE || newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_BOSS || newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_ARCHI)
                    && newObj.getTemplate().getType() != Constant.ITEM_TYPE_OBJET_ELEVAGE
                    && newObj.getTemplate().getType() != Constant.ITEM_TYPE_CERTIF_MONTURE
                    && newObj.getTemplate().getType() != Constant.ITEM_TYPE_OBJET_VIVANT
                    && (newObj.getTemplate().getType() != Constant.ITEM_TYPE_QUETES || Constant.isFlacGelee(obj.getTemplate().getId()) || Constant.isDoplon(obj.getTemplate().getId()))
                    && obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED
        }
        return obj.getTemplate().getId() == newObj.getTemplate().getId() && stackIfSimilar
                && obj.getStats().isSameStats(newObj.getStats())
                && obj.isSameStats(newObj)
                && !Constant.isIncarnationWeapon(newObj.getTemplate().getId())
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_CERTIFICAT_CHANIL
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_FAMILIER
                && !(newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE || newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_BOSS || newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_ARCHI)
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_OBJET_ELEVAGE
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_CERTIF_MONTURE
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_OBJET_VIVANT
                && (newObj.getTemplate().getType() != Constant.ITEM_TYPE_QUETES || Constant.isFlacGelee(obj.getTemplate().getId()) || Constant.isDoplon(obj.getTemplate().getId()))
                && obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED
    }

    fun stackIfSimilar2(obj: GameObject, newObj: GameObject, stackIfSimilar: Boolean): Boolean {
        // A superior V1 equipment stays a single GUID through bank, exchange and jugador HDV.
        if (feature.rarity.ItemRarity.tier(obj.getRarity()) > 0 || feature.rarity.ItemRarity.tier(newObj.getRarity()) > 0) return false
        when (obj.getTemplate().getId()) {
            10275, 8378 -> {
                if (obj.getTemplate().getId() == newObj.getTemplate().getId())
                    return false
            }
        }
        val stats1 = obj.parseStatsString()
        val stats2 = newObj.parseStatsString()

        if (obj.getTemplate().getId() == newObj.getTemplate().getId()
                && stackIfSimilar
                && sameStackStats(obj, newObj)
                && obj.isSameStats(newObj)
                && obj.isSametxtStats(newObj)
                && obj.getRarity() == newObj.getRarity()
                && obj.getGuid() != newObj.getGuid()
                && obj.getMimibiote() == newObj.getMimibiote()
                && stats1 == stats2
                && !Constant.isIncarnationWeapon(newObj.getTemplate().getId())
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_CERTIFICAT_CHANIL
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_FAMILIER
                && !(newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE || newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_BOSS || newObj.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_ARCHI)
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_OBJET_ELEVAGE
                && !Constant.isCertificatDopeuls(newObj.getTemplate().getId())
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_CERTIF_MONTURE
                && newObj.getTemplate().getType() != Constant.ITEM_TYPE_OBJET_VIVANT
                && (newObj.getTemplate().getType() != Constant.ITEM_TYPE_QUETES || !Constant.isFlacGelee(obj.getTemplate().getId()) || !Constant.isDoplon(obj.getTemplate().getId()))
                && obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED) {
            return true
        } else {
            return false
        }
    }

    /** Empty-stone effect 705 is template capture metadata, not a rolled stat.
     * Four-column factories store 1 while reload parses the fixed chance into Stats.
     * Compare every other stat strictly; effects/text/rarity remain checked above.
     * Upstream 1.8.102 (ConditionParser.java:742-751). */
    private fun sameStackStats(a: GameObject, b: GameObject): Boolean {
        if (a.getTemplate().getType() != Constant.ITEM_TYPE_PIERRE_AME
                || b.getTemplate().getType() != Constant.ITEM_TYPE_PIERRE_AME)
            return a.getStats().isSameStats(b.getStats())
        val left = HashMap(a.getStats().getMap())
        val right = HashMap(b.getStats().getMap())
        left.remove(705)
        right.remove(705)
        return left == right
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

