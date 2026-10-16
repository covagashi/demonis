package area.map.entity

import area.map.GameCase
import area.map.GameMap
import area.map.labyrinth.Minotoror
import client.Player
import common.SocketManager
import entity.monster.Monster
import fight.spells.EffectConstant
import game.scheduler.Updatable
import game.world.World
import job.JobConstant
import kernel.Constant
import `object`.GameObject
import other.Dopeul
import quest.Quest

import java.util.ArrayList
import org.slf4j.LoggerFactory
import client.teleport
import client.warpToSavePos
import client.getItemTemplate
import client.hasItemTemplate
import client.removeByTemplateID
import client.setAlive
import client.addStaticEmote
import client.getQuestPersoByQuest

private val log = LoggerFactory.getLogger("area.map.entity.InteractiveObject")

class InteractiveObject(val id: Int, val map: GameMap, val cell: GameCase) {

    var state: Int = JobConstant.IOBJECT_STATE_FULL
    var isInteractive = true
    var isWalkable: Boolean = false
    var lastTime: Long = 0
    var template: InteractiveObjectTemplate? = World.world.getIOTemplate(this.id)

    init {
        this.isWalkable = this.template != null && this.template!!.isWalkable && this.state == JobConstant.IOBJECT_STATE_FULL
    }

    fun getUseDuration(): Int {
        var duration = 1500
        if (this.template != null)
            duration = this.template!!.duration
        return duration
    }

    fun getUnknowValue(): Int {
        var unk = 4
        if (this.template != null)
            unk = this.template!!.unk
        return unk
    }

    private fun enable() {
        this.state = JobConstant.IOBJECT_STATE_FULLING
        this.isInteractive = true
        SocketManager.GAME_SEND_GDF_PACKET_TO_MAP(this.map, this.cell)
        this.state = JobConstant.IOBJECT_STATE_FULL
    }

    fun disable() {
        this.lastTime = System.currentTimeMillis()
        val array = InteractiveObject.updatable.get() as ArrayList<InteractiveObject>
        array.add(this)
    }

    fun desactive() {
        this.lastTime = System.currentTimeMillis()
        val array = InteractiveObject.updatable.get() as ArrayList<InteractiveObject>
        array.add(this)
    }

    class InteractiveObjectTemplate(val id: Int, val respawnTime: Int, val duration: Int, val unk: Int, val isWalkable: Boolean)

    companion object {

        @JvmField
        val updatable: Updatable = object : Updatable(0) {
            private val queue = ArrayList<InteractiveObject>()

            override fun update() {
                if (this.queue.isEmpty()) return
                val time = System.currentTimeMillis()
                ArrayList(this.queue).filter { interactiveObject -> interactiveObject.template != null && time - interactiveObject.lastTime >
                        interactiveObject.template!!.respawnTime }.forEach { interactiveObject ->
                    interactiveObject.enable()
                    this.queue.remove(interactiveObject)
                }
            }

            override fun get(): ArrayList<InteractiveObject> {
                return queue
            }
        }

        @JvmStatic
        fun getActionIO(player: Player, cell: GameCase, id: Int) {
            when (id) {
                7041, 7042, 7043, 7044, 7045, 1748 -> {
                    if (InteractiveDoor.tryActivate(player, cell))
                        return
                }
            }
            when (id) {
                1524, 542 -> {//Estatua Phoenix.
                    if (player.isGhost) {
                        player.setAlive()
                        val q = Quest.getQuestById(190)
                        if (q != null) {
                            val qp = player.getQuestPersoByQuest(q)
                            if (qp != null) {
                                val qe = q.getCurrentQuestStep(qp)
                                if (qe != null)
                                    if (qe.id == 783)
                                        q.updateQuestData(player, true, qe.validationType)
                            }
                        }
                    }
                }

                684 -> {//Portillon mazmorra esqueleto.
                    if (player.hasItemTemplate(10207, 1)) {
                        var stats: String?
                        var statsReplace = ""
                        val `object` = player.getItemTemplate(10207)
                        stats = `object`!!.txtStat[Constant.STATS_NAME_DJ]
                        try {
                            for (i in stats!!.javaSplit(",")) {
                                if (Dopeul.parseConditionTrousseau(i.replace(" ", ""), -1, player.curMap!!.id.toInt())) {
                                    player.teleport(2110.toShort(), 118)
                                    statsReplace = i
                                }
                            }
                        } catch (e: Exception) {
                            log.error("Error en getActionIO", e)
                        }
                        if (!statsReplace.isEmpty()) {
                            var newStats = ""
                            for (i in stats!!.javaSplit(","))
                                if (i != statsReplace)
                                    newStats += (if (newStats.isEmpty()) i else ",$i")
                            `object`.txtStat.remove(Constant.STATS_NAME_DJ)
                            `object`.txtStat[Constant.STATS_NAME_DJ] = newStats
                            SocketManager.GAME_SEND_UPDATE_ITEM(player, player.getItemTemplate(10207)!!)
                            return
                        }
                    }

                    if (!player.hasItemTemplate(1570, 1)) {
                        SocketManager.GAME_SEND_MESSAGE(player, "No tienes la llave necesaria.", "009900")
                    } else {
                        player.removeByTemplateID(1570, 1)
                        SocketManager.GAME_SEND_Im_PACKET(player, ("022;" + 1 + "~"
                                + 1570))
                        player.teleport(2110.toShort(), 118)
                    }
                }

                1330 -> {//Piedra de kwak
                    player.getCurMap().startFightVersusProtectors(player, Monster.MobGroup(player.getCurMap().nextObjectId, cell.id, getKwakere(player.getCurMap().id.toInt()).toString()
                            + "," + 40 + "," + 40))
                }

                1679 -> player.warpToSavePos()

                3000 -> {//Epée Crocoburio
                    if (player.hasEquiped(1718)
                            && player.hasEquiped(1719)
                            && player.hasEquiped(1720)
                            && player.stats!!.getEffect(EffectConstant.STATS_ADD_VITA) == 120
                            && player.stats!!.getEffect(EffectConstant.STATS_ADD_SAGE) == 0
                            && player.stats!!.getEffect(EffectConstant.STATS_ADD_FORC) == 60
                            && player.stats!!.getEffect(EffectConstant.STATS_ADD_INTE) == 50
                            && player.stats!!.getEffect(EffectConstant.STATS_ADD_AGIL) == 0
                            && player.stats!!.getEffect(EffectConstant.STATS_ADD_CHAN) == 0) {
                        SocketManager.GAME_SEND_ACTION_TO_DOOR(player.getCurMap(), 237, true)
                        SocketManager.GAME_SEND_MESSAGE(player, "El crocoburio ha sido desactivado.")
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "119")
                    }
                }

                7546, 7547 -> {//Foire al trol
                    SocketManager.send(player, "GDF|" + cell.id + ";3")
                }

                1324 -> {// Plot Rojo de émotes
                    when (player.curMap!!.id.toInt()) {
                        2196 -> {
                            if (player.isAway())
                                return
                            if (player.getGuild() != null
                                    || (player.guildMember != null
                                    && player.hasItemTemplate(1575, 1))) {
                                player.removeByTemplateID(1575, 1)
                                SocketManager.GAME_SEND_gC_PACKET(player, "Ea")
                                SocketManager.GAME_SEND_Im_PACKET(player, "14")
                                return
                            }
                            SocketManager.GAME_SEND_gn_PACKET(player)
                        }
                        2037 ->//Emote Hacer signo
                            player.addStaticEmote(2)
                        2025 ->//Emote Applaudir
                            player.addStaticEmote(3)
                        2039 ->//Emote Se poner en Colére
                            player.addStaticEmote(4)
                        2047 ->//Emote Miedo
                            player.addStaticEmote(5)
                        8254 ->//Emote Mostrar su Arma
                            player.addStaticEmote(6)
                        2099 ->//Emote Saluer
                            player.addStaticEmote(9)
                        8539 ->//Emote Cruzar los brazo
                            player.addStaticEmote(14)
                    }
                }
                1694 -> {//Pueblo brigandin tira éolienne
                    SocketManager.GAME_SEND_GA_PACKET(player.gameClient, "", "2", player.id.toString() + "", "4")
                    player.teleport(6848.toShort(), 390)
                }
                1695 -> {//Pueblo brigandin tira éolienne
                    SocketManager.GAME_SEND_GA_PACKET(player.gameClient, "", "2", player.id.toString() + "", "3")
                    player.teleport(6844.toShort(), 268)
                }
                7041 -> {// Bajo
                    SocketManager.GAME_SEND_ACTION_TO_DOOR(player.getCurMap(), cell.id, true)
                    Minotoror.ouvrirBas(player.getCurMap())
                }
                7042 -> {// Alto
                    SocketManager.GAME_SEND_ACTION_TO_DOOR(player.getCurMap(), cell.id, true)
                    Minotoror.ouvrirHaut(player.getCurMap())
                }
                7043 -> {// Izquierda
                    SocketManager.GAME_SEND_ACTION_TO_DOOR(player.getCurMap(), cell.id, true)
                    Minotoror.ouvrirGauche(player.getCurMap())
                }
                7044 -> {// Derecha
                    SocketManager.GAME_SEND_ACTION_TO_DOOR(player.getCurMap(), cell.id, true)
                    Minotoror.ouvrirDroite(player.getCurMap())
                }
                else -> {
                }
            }
        }

        @JvmStatic
        fun getSignIO(perso: Player, cell: Int, id: Int) {
            when (perso.curMap!!.id.toInt()) {
                7460 -> {
                    for (hunt in Constant.HUNTING_QUESTS) {
                        if (Integer.parseInt(hunt[1]) == cell && Integer.parseInt(hunt[0]) == id) {
                            SocketManager.send(perso, "dCK" + hunt[2])
                            break
                        }
                    }
                }

                7411 -> if (id == 1531 && cell == 230)
                    SocketManager.send(perso, "dCK139_0612131303")

                7543 -> {
                    if (id == 1528 && cell == 262)
                        SocketManager.send(perso, "dCK75_0603101710")
                    if (id == 1533 && cell == 169)
                        SocketManager.send(perso, "dCK74_0603101709")
                    if (id == 1528 && cell == 169)
                        SocketManager.send(perso, "dCK73_0706211414")
                }

                7314 -> {
                    if (id == 1531 && cell == 93)
                        SocketManager.send(perso, "dCK78_0706221019")
                    if (id == 1532 && cell == 256)
                        SocketManager.send(perso, "dCK76_0603091219")
                    if (id == 1533 && cell == 415)
                        SocketManager.send(perso, "dCK77_0603091218")
                }

                7417 -> {
                    if (id == 1532 && cell == 264)
                        SocketManager.send(perso, "dCK79_0603101711")
                    if (id == 1528 && cell == 211)
                        SocketManager.send(perso, "dCK80_0510251009")
                    if (id == 1532 && cell == 212)
                        SocketManager.send(perso, "dCK77_0603091218")
                    if (id == 1529 && cell == 212)
                        SocketManager.send(perso, "dCK81_0510251010")
                }

                2698 -> {
                    if (id == 1531 && cell == 93)
                        SocketManager.send(perso, "dCK51_0706211150")
                    if (id == 1528 && cell == 109)
                        SocketManager.send(perso, "dCK41_0706221516")
                }

                2814 -> {
                    if (id == 1533 && cell == 415)
                        SocketManager.send(perso, "dCK43_0706201719")
                    if (id == 1532 && cell == 326)
                        SocketManager.send(perso, "dCK50_0706211149")
                    if (id == 1529 && cell == 325)
                        SocketManager.send(perso, "dCK41_0706221516")
                }

                3087 -> if (id == 1529 && cell == 89)
                    SocketManager.send(perso, "dCK41_0706221516")

                3018 -> {
                    if (id == 1530 && cell == 354)
                        SocketManager.send(perso, "dCK52_0706211152")
                    if (id == 1532 && cell == 256)
                        SocketManager.send(perso, "dCK50_0706211149")
                    if (id == 1528 && cell == 255)
                        SocketManager.send(perso, "dCK41_0706221516")
                }

                3433 -> {
                    if (id == 1533 && cell == 282)
                        SocketManager.send(perso, "dCK53_0706211407")
                    if (id == 1531 && cell == 179)
                        SocketManager.send(perso, "dCK50_0706211149")
                    if (id == 1529 && cell == 178)
                        SocketManager.send(perso, "dCK41_0706221516")
                }

                4493 -> {
                    if (id == 1533 && cell == 415)
                        SocketManager.send(perso, "dCK43_0706201719")
                    if (id == 1532 && cell == 326)
                        SocketManager.send(perso, "dCK50_0706211149")
                    if (id == 1529 && cell == 325)
                        SocketManager.send(perso, "dCK41_0706221516")
                }

                4876 -> {
                    if (id == 1532 && cell == 316)
                        SocketManager.send(perso, "dCK54_0706211408")
                    if (id == 1531 && cell == 283)
                        SocketManager.send(perso, "dCK51_0706211150")
                    if (id == 1530 && cell == 282)
                        SocketManager.send(perso, "dCK52_0706211152")
                }
            }
        }

        private fun getKwakere(i: Int): Int {
            when (i) {
                2072 -> return 270
                2071 -> return 269
                2067 -> return 272
                2068 -> return 271
            }
            return 269
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

