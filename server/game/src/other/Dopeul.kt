package other

import client.Player
import common.SocketManager
import database.Database
import game.action.ExchangeAction
import game.world.World
import game.world.World.Couple
import kernel.Constant
import `object`.GameObject
import java.util.ArrayList
import java.util.HashMap
import client.learnSpell
import client.addObjet
import client.hasItemTemplate
import client.removeByTemplateID

object Dopeul {

    private val donjons = HashMap<Int, Couple<Int, Int>>()

    /** Native objects store a bare timestamp; accept the historical envelope too.
     * Invalid/missing dates fail closed without resetting rights or inventory.
     * Upstream 1.8.102 (Dopeul.java:22-39). */
    @JvmStatic
    fun isCertificateCooldownActive(certificate: GameObject?, now: Long): Boolean {
        if (certificate == null) return true
        var date = certificate.getTxtStat()[Constant.STATS_DATE] ?: return true
        date = date.trim()
        val timestamp = when {
            date.matches(Regex("[0-9]{1,19}")) -> date
            date.matches(Regex("(?:325)?#0#0#[0-9]{1,19}")) -> date.substring(date.lastIndexOf('#') + 1)
            else -> return true
        }
        return try {
            val previous = timestamp.toLong()
            previous <= 0 || previous >= now - 86400000L
        } catch (invalid: NumberFormatException) {
            true
        }
    }

    @JvmStatic
    fun getDonjons(): MutableMap<Int, Couple<Int, Int>> {
        return donjons
    }

    @JvmStatic
    fun getReward(player: Player, type: Int) {
        val curMap = player.curMap
        val idMap = World.world.getTempleByClasse(player.classe)
        var doplons: ArrayList<Int>?
        when (type) {
            1 -> {//Hechizo spcial
                if (!player.hasItemTemplate(getDoplonByClasse(player.classe), 1)) { // Si no se ha el doplon de clase
                    SocketManager.GAME_SEND_Im_PACKET(player, "14")
                    return
                } else if (curMap!!.id.toInt() != idMap) // Si se no es en el templo de nuestro clase
                {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡No estás en tu templo de clase!")
                    return
                } else if (player.hasSpell(Constant.getSpecialSpellByClasse(player.classe))) // Si se a dj el hechizo
                {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡Ya has aprendido el hechizo!")
                    return
                }

                player.learnSpell(Constant.getSpecialSpellByClasse(player.classe), 1, true, true, true)
                removeObject(player, getDoplonByClasse(player.classe), 1)
            }
            2 -> {//Trousseau de cls
                if (player.hasItemTemplate(10207, 1)) {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡Ya tienes un Llavero!")
                    return
                }
                val doplon = hasOneDoplon(player)
                if (doplon == -1) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14")
                    return
                }
                val obj = World.world.getObjTemplate(10207)!!.createNewItem(1, true, 0)!!
                if (player.addObjet(obj, false))
                    World.world.addGameObject(obj, true)
                removeObject(player, doplon, 1)
            }
            3 -> {//Resetea hechizo
                doplons = hasQuaDoplon(player, 7)

                if (doplons.contains(Dopeul.getDoplonByClasse(player.classe))) {
                    removeObject(player, Dopeul.getDoplonByClasse(player.classe), 7)
                } else {
                    doplons = Dopeul.hasQuaDoplon(player, 1)
                    if (doplons.size == 12) {
                        for (id in doplons) removeObject(player, id, 1)
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14")
                        return
                    }
                }

                player.exchangeAction = ExchangeAction(ExchangeAction.FORGETTING_SPELL, 0)
                SocketManager.GAME_SEND_FORGETSPELL_INTERFACE('+', player)
            }
            4 -> {//Resetea caractristiques
                if (!player.hasItemTemplate(getDoplonByClasse(player.classe), 1)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14")
                    return
                } else if (curMap!!.id.toInt() != idMap) // Si se no es en el templo de nuestro clase
                {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡No estás en tu templo de clase!")
                    return
                } else if (player.hasItemTemplate(10601, 1)) {
                    SocketManager.GAME_SEND_MESSAGE(player, "¡No puedes reconstituirte varias veces!")
                    return
                }
                player.stats!!.addOneStat(125, -player.stats!!.getEffect(125))
                player.stats!!.addOneStat(124, -player.stats!!.getEffect(124))
                player.stats!!.addOneStat(118, -player.stats!!.getEffect(118))
                player.stats!!.addOneStat(123, -player.stats!!.getEffect(123))
                player.stats!!.addOneStat(119, -player.stats!!.getEffect(119))
                player.stats!!.addOneStat(126, -player.stats!!.getEffect(126))
                player.addCapital((player.level - 1) * 5 - player.get_capital())

                val OT = World.world.getObjTemplate(10601) // Se lui da un certificado de restat
                val obj2 = OT!!.createNewItem(1, false, 0)!!
                if (player.addObjet(obj2, true)) //Si el jugador no tenía de objeto similar
                    World.world.addGameObject(obj2, true)
                obj2.refreshStatsObjet("325" + System.currentTimeMillis())
                SocketManager.GAME_SEND_STATS_PACKET(player)
                removeObject(player, getDoplonByClasse(player.classe), 1)
            }
            5 -> {//Guildalogemme
                doplons = hasQuaDoplon(player, 1)
                if (doplons == null) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14")
                    return
                }
                val obj = World.world.getObjTemplate(1575)!!.createNewItem(1, true, 0)!!
                if (player.addObjet(obj, false))
                    World.world.addGameObject(obj, true)
                for (id in doplons)
                    removeObject(player, id, 1)
            }
            6 -> //Pergamino de caractristique
                SocketManager.GAME_SEND_MESSAGE(player, "Prochainement..")
        }
        SocketManager.GAME_SEND_Ow_PACKET(player)
        Database.getStatics().playerData.update(player)
    }

    @JvmStatic
    fun getDoplonByClasse(classe: Int): Int {
        when (classe) {
            Constant.CLASS_FECA -> return 10306
            Constant.CLASS_OSAMODAS -> return 10308
            Constant.CLASS_ENUTROF -> return 10305
            Constant.CLASS_SRAM -> return 10312
            Constant.CLASS_XELOR -> return 10313
            Constant.CLASS_ECAFLIP -> return 10303
            Constant.CLASS_ENIRIPSA -> return 10304
            Constant.CLASS_IOP -> return 10307
            Constant.CLASS_CRA -> return 10302
            Constant.CLASS_SADIDA -> return 10311
            Constant.CLASS_SACRIEUR -> return 10310
            Constant.CLASS_PANDAWA -> return 10309
        }
        return -1
    }

    @JvmStatic
    fun hasOneDoplon(perso: Player): Int {
        if (perso.hasItemTemplate(10306, 1))
            return 10306
        else if (perso.hasItemTemplate(10308, 1))
            return 10308
        else if (perso.hasItemTemplate(10305, 1))
            return 10305
        else if (perso.hasItemTemplate(10312, 1))
            return 10312
        else if (perso.hasItemTemplate(10313, 1))
            return 10313
        else if (perso.hasItemTemplate(10303, 1))
            return 10303
        else if (perso.hasItemTemplate(10304, 1))
            return 10304
        else if (perso.hasItemTemplate(10307, 1))
            return 10307
        else if (perso.hasItemTemplate(10302, 1))
            return 10302
        else if (perso.hasItemTemplate(10311, 1))
            return 10311
        else if (perso.hasItemTemplate(10310, 1))
            return 10310
        else if (perso.hasItemTemplate(10309, 1))
            return 10309
        else
            return -1
    }

    private fun hasQuaDoplon(perso: Player, qua: Int): ArrayList<Int> {
        val doplons = ArrayList<Int>()

        if (perso.hasItemTemplate(10306, qua))
            doplons.add(10306)
        if (perso.hasItemTemplate(10308, qua))
            doplons.add(10308)
        if (perso.hasItemTemplate(10305, qua))
            doplons.add(10305)
        if (perso.hasItemTemplate(10312, qua))
            doplons.add(10312)
        if (perso.hasItemTemplate(10313, qua))
            doplons.add(10313)
        if (perso.hasItemTemplate(10303, qua))
            doplons.add(10303)
        if (perso.hasItemTemplate(10304, qua))
            doplons.add(10304)
        if (perso.hasItemTemplate(10307, qua))
            doplons.add(10307)
        if (perso.hasItemTemplate(10302, qua))
            doplons.add(10302)
        if (perso.hasItemTemplate(10311, qua))
            doplons.add(10311)
        if (perso.hasItemTemplate(10310, qua))
            doplons.add(10310)
        if (perso.hasItemTemplate(10309, qua))
            doplons.add(10309)
        return doplons
    }

    private fun removeObject(perso: Player, id: Int, qua: Int) {
        perso.removeByTemplateID(id, qua)
        SocketManager.GAME_SEND_Ow_PACKET(perso)
        SocketManager.GAME_SEND_Im_PACKET(perso, "022;" + qua + "~" + id)
    }

    /**
     * Trousseau de llave *
     */
    @JvmStatic
    fun parseConditionTrousseau(stats: String, npc: Int, map: Int): Boolean {
        val couple = donjons[map]

        if (couple != null)
            if (couple.first == npc && Integer.toHexString(couple.second).startsWith(stats))
                return true
        return false
    }

    @JvmStatic
    fun generateStats(): String {
        val stats = StringBuilder()

        for (couple in donjons.values) {
            if (stats.toString().isNotEmpty())
                stats.append(",")
            stats.append(Integer.toHexString(couple.second))
        }
        return stats.toString()
    }

    @JvmStatic
    fun generateStatsTrousseau(): MutableMap<Int, String> {
        val txtStat = HashMap<Int, String>()
        txtStat[Constant.STATS_NAME_DJ] = generateStats()
        txtStat[Constant.STATS_DATE] = System.currentTimeMillis().toString()
        return txtStat
    }
}
