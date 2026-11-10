package entity

import area.map.GameMap
import client.Player
import common.PathFinding
import common.SocketManager
import database.Database
import fight.spells.EffectConstant
import game.world.World
import guild.Guild
import `object`.GameObject

import java.util.HashMap
import org.slf4j.LoggerFactory
import client.isInPrison
import client.addObjet
import client.getSimilarItem

private val log = LoggerFactory.getLogger("entity.Collector")

class Collector(val id: Int, var map: Short, var cell: Int, private val orientation: Byte,
                var guildId: Int, var N1: Short, var N2: Short, var poseur: Player?, date: Long,
                items: String, var kamas: Long, var xp: Long) {

    @get:JvmName("get_inFightID")
    @set:JvmName("set_inFightID")
    var inFightId: Int = -1
    var inFight: Byte = 0
    @get:JvmName("getExchange")
    @set:JvmName("setExchange")
    var inExchange: Boolean = false
    var date: Long = date
    //Los logs
    private val logObjectsMap = HashMap<Long, GameObject>()
    @get:JvmName("getOjects")
    val objects = HashMap<Long, GameObject>()
    //La defensa
    @get:JvmName("getDefenseFight")
    val defenserId = HashMap<Int, Player>()
    //Pelea
    @set:JvmName("setisDead")
    var isDead = false

    init {
        for (item in items.javaSplit("|")) {
            if (item == "")
                continue
            val infos = item.javaSplit(":")
            val itemId = java.lang.Long.parseLong(infos[0])
            val obj = World.world.getGameObject(itemId) ?: continue
            this.objects[obj.guid] = obj
        }
    }

    fun getFullName(): String {
        return Integer.toString(this.N1.toInt(), 36) + "," + Integer.toString(this.N2.toInt(), 36)
    }

    fun moveOnMap() {
        if (this.inFight > 0) return

        val map = World.world.getMap(this.map)
        val cell = map!!.getRandomNearFreeCellId(this.cell)
        val path: String?

        try {
            path = PathFinding.getShortestStringPathBetween(map, this.cell, cell, 0)
        } catch (e: Exception) {
            log.error("Error en moveOnMap", e)
            return
        }

        if (path != null) {
            this.cell = cell
            for (player in map.players) {
                SocketManager.GAME_SEND_GA_PACKET(player.gameClient, "0", "1", this.id.toString() + "", path)
            }
        }
    }

    fun reloadTimer() {
        if (World.world.getGuild(guildId) == null)
            return
        val guild = World.world.getGuild(guildId)
        val time = guild.delayCollectors[this.map]
        if (time != null)
            return
        guild.delayCollectors[this.map] = this.date
    }

    fun addLogObjects(id: Long, obj: GameObject) {
        this.logObjectsMap[id] = obj
    }

    fun getLogObjects(): String {
        if (this.logObjectsMap.isEmpty())
            return ""
        val str = StringBuilder()

        for (obj in this.logObjectsMap.values)
            str.append(";").append(obj.template.id).append(",").append(obj.quantity)

        return str.toString()
    }

    fun haveObjects(id: Long): Boolean {
        return this.objects[id] != null
    }

    fun getPodsTotal(): Int {
        var pod = 0
        for (`object` in this.objects.values)
            pod += `object`.template.pod * `object`.quantity
        return pod
    }

    fun getMaxPod(): Int {
        return World.world.getGuild(this.guildId).getStats(EffectConstant.STATS_ADD_PODS)
    }

    fun addObjet(newObj: GameObject): Boolean {
        for (entry in this.objects.entries) {
            val obj = entry.value
            if (World.world.conditionManager.stackIfSimilar2(obj, newObj, true)) {
                obj.quantity = obj.quantity + newObj.quantity//Se añade QUA objeto a la cantidad de el objeto existant
                return false
            }
        }
        this.objects[newObj.guid] = newObj
        return true
    }

    fun removeObjet(id: Long) {
        this.objects.remove(id)
    }

    fun delCollector(id: Int) {
        for (obj in this.objects.values)
            World.world.removeGameObject(obj.guid)
        World.world.collectors.remove(id)
    }

    fun getItemCollectorList(): String {
        val items = StringBuilder()
        if (!this.objects.isEmpty())
            for (obj in this.objects.values)
                items.append("O").append(obj.parseItem()).append(";")
        if (this.kamas != 0L)
            items.append("G").append(this.kamas)
        return items.toString()
    }

    fun parseItemCollector(): String {
        var items = ""
        for (obj in this.objects.values)
            items += obj.guid.toString() + "|"
        return items
    }

    fun removeFromCollector(P: Player, id: Long, qua: Int) {
        if (qua <= 0)
            return
        val CollectorObj = World.world.getGameObject(id)
        var PersoObj = P.getSimilarItem(CollectorObj!!)
        val newQua = CollectorObj.quantity - qua
        if (PersoObj == null)//Si el jugador no tenía ningún objeto similar
        {
            //Se no queda nada
            if (newQua <= 0) {
                //Se quita el objeto
                removeObjet(id)
                //Se añade al jugador
                P.addObjet(CollectorObj)
                //Se envían los paquetes
                val str = "O-$id"
                SocketManager.GAME_SEND_EsK_PACKET(P, str)
            } else
            //S'il reste des this.objects
            {
                //Se crea una copy de el objeto
                PersoObj = GameObject.getCloneObjet(CollectorObj, qua)
                //Se el añade al mundo
                World.world.addGameObject(PersoObj, true)
                //Se quita X objeto
                CollectorObj.quantity = newQua
                //Se añade al jugador
                P.addObjet(PersoObj)

                //Se envían los paquetes
                val str = ("O+" + CollectorObj.guid + "|"
                        + CollectorObj.quantity + "|"
                        + CollectorObj.template.id + "|"
                        + CollectorObj.parseStatsString())
                SocketManager.GAME_SEND_EsK_PACKET(P, str)
            }
        } else {
            //Se no queda nada
            if (newQua <= 0) {
                //Se quita el objeto
                this.removeObjet(id)
                World.world.removeGameObject(CollectorObj.guid)
                //Se Modifica la cantidad de el objeto de la mochila del jugador
                PersoObj.quantity = (PersoObj.quantity
                        + CollectorObj.quantity)

                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, PersoObj)
                val str = "O-$id"
                SocketManager.GAME_SEND_EsK_PACKET(P, str)
            } else
            //S'il reste des this.objects
            {
                //Se quita X objeto
                CollectorObj.quantity = newQua
                //On ajoute X this.objects
                PersoObj.quantity = PersoObj.quantity + qua

                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(P, PersoObj)
                val str = ("O+" + CollectorObj.guid + "|"
                        + CollectorObj.quantity + "|"
                        + CollectorObj.template.id + "|"
                        + CollectorObj.parseStatsString())
                SocketManager.GAME_SEND_EsK_PACKET(P, str)
            }
        }
        SocketManager.GAME_SEND_Ow_PACKET(P)
        Database.getStatics().playerData.update(P)
    }

    @Synchronized
    fun addDefenseFight(player: Player): Boolean {
        if (!(player.fight == null && !player.isAway() && !player.isInPrison() && player.exchangeAction == null))
            return false

        for (p in this.defenserId.values) {
            if (player.account != null && p != null && p.account != null) {
                if (player.account!!.currentIp.compareTo(p.account!!.currentIp) == 0) {
                    SocketManager.GAME_SEND_MESSAGE(player, "Imposible unirse a este combate, ¡ya estás en el combate con la misma IP!")
                    return false
                }
            }
        }

        if (this.defenserId.size >= World.world.getMap(map)!!.maxTeam) {
            return false
        } else {
            this.defenserId[player.id] = player
            return true
        }
    }

    @Synchronized
    fun delDefenseFight(P: Player): Boolean {
        if (this.defenserId.containsKey(P.id)) {
            this.defenserId.remove(P.id)
            return true
        }
        return false
    }

    fun clearDefenseFight() {
        this.defenserId.clear()
    }

    fun getDrops(): Collection<GameObject> {
        return this.objects.values
    }

    fun xpString(str: String): String {
        var max = World.world.getGuild(guildId).lvl + 1
        if (max > World.world.getExpLevelSize())
            max = World.world.getExpLevelSize()
        return World.world.getExpLevel(World.world.getGuild(guildId).lvl)!!.perso.toString() + str +
                this.xp + str + World.world.getExpLevel(max)!!.perso
    }

    companion object {
        @JvmStatic
        fun parseGM(map: GameMap): String {
            val sock = StringBuilder()
            sock.append("GM|")
            var isFirst = true
            for (Collector in World.world.collectors.entries) {
                val c = Collector.value ?: continue
                if (c.inFight > 0)
                    continue//Se muestra no el Recaudador si él es en combate
                if (c.map == map.id) {
                    val G = World.world.getGuild(c.guildId)
                    if (G == null) {
                        c.reloadTimer()
                        Database.getDynamics().collectorData.delete(c.id)
                        World.world.collectors.remove(c.id)
                        continue
                    }
                    if (!isFirst)
                        sock.append("|")
                    sock.append("+")
                    sock.append(c.cell).append(";")
                    sock.append(c.orientation.toInt()).append(";")
                    sock.append("0").append(";")
                    sock.append(c.id).append(";")
                    sock.append(Integer.toString(c.N1.toInt(), 36)).append(",").append(Integer.toString(c.N2.toInt(), 36)).append(";")
                    sock.append("-6").append(";")
                    sock.append("6000^100;")
                    sock.append(G.lvl).append(";")
                    sock.append(G.name).append(";").append(G.emblem)
                    isFirst = false
                }
            }
            return sock.toString()
        }

        @JvmStatic
        fun parseToGuild(GuildID: Int): String {
            /*
             * TEST : gITM+-10000;14,26,poney,0,tagada,55,6400000000000;5q6;1;
             * 1000000000000;2400000000000;7
             */

            val guild = World.world.getGuild(GuildID) ?: return "+0;0;0"

            val currentCollectors = countCollectorGuild(GuildID)
            val maximumCollectors = guild.nbCollectors
            val hireCost = 1000 + (10 * guild.lvl)
            val packet = StringBuilder("+")
                    .append(currentCollectors).append(";")
                    .append(maximumCollectors).append(";")
                    .append(hireCost)
            var isFirst = true
            for (Collector in World.world.collectors.entries) {
                if (Collector.value.guildId == GuildID) {
                    val map = World.world.getMap(Collector.value.map)
                    packet.append("|")

                    val perco = Collector.value
                    val inFight = Collector.value.inFight.toInt()
                    var name = ""
                    if (Collector.value.poseur != null) {
                        name = Collector.value.poseur!!.name!!
                    }

                    packet.append(perco.id) // id
                    packet.append(";")
                    packet.append(Integer.toString(perco.N1.toInt(), 36)) // nameId1
                    packet.append(",")
                    packet.append(Integer.toString(perco.N2.toInt(), 36)) // nameId2

                    packet.append(",")
                    packet.append(name) // callerName
                    packet.append(",")
                    packet.append(java.lang.Long.toString(perco.date)) // startDate
                    packet.append(",")
                    packet.append("") // lastHName
                    packet.append(",")
                    packet.append("-1") // lastHD
                    packet.append(",")
                    packet.append(java.lang.Long.toString(perco.date
                            + World.world.getGuild(GuildID).lvl * 600000L)) // nextHD
                    packet.append(";")

                    packet.append(Integer.toString(map!!.id.toInt(), 36))
                    packet.append(",")
                    packet.append(map.x)
                    packet.append(",")
                    packet.append(map.y)
                    packet.append(";")

                    packet.append(inFight)
                    packet.append(";")

                    if (inFight == 1) {
                        if (map.getFight(Collector.value.inFightId) == null) {
                            packet.append("45000")//TimerActuel
                            packet.append(";")
                        } else {
                            val fight = map.getFight(Collector.value.inFightId)
                            var start = System.currentTimeMillis() - fight.getLaunchTime()
                            if (start > 45000) start = 45000
                            packet.append(45000L - start)//TimerActuel si combate
                            packet.append(";")
                        }

                        packet.append("45000")//TimerInit
                        packet.append(";")

                        var numcase = (World.world.getMap(Collector.value.map)!!.maxTeam - 1)
                        if (numcase > 7)
                            numcase = 7
                        packet.append(numcase)//Número de posición máximo : en función de el mapa menos aquella del Recaudador
                        packet.append(";")
                    } else {
                        packet.append("0;")
                        packet.append("45000;")
                        packet.append("7;")
                    }
                    isFirst = false
                }
            }
            return packet.toString()
        }

        @JvmStatic
        fun getCollectorByGuildId(id: Int): Int {
            for (Collector in World.world.collectors.entries)
                if (Collector.value.map.toInt() == id)
                    return Collector.value.guildId
            return 0
        }

        @JvmStatic
        fun getCollectorByMapId(id: Short): Collector? {
            for (Collector in World.world.collectors.entries)
                if (Collector.value.map == id)
                    return World.world.collectors[Collector.value.id]
            return null
        }

        @JvmStatic
        fun countCollectorGuild(GuildID: Int): Int {
            var i = 0
            for (Collector in World.world.collectors.entries)
                if (Collector.value.guildId == GuildID)
                    i++
            return i
        }

        @JvmStatic
        fun parseAttaque(perso: Player, guildID: Int) {
            parseAttaque(perso, guildID, null)
        }

        /** [current]: el combate que aún no está en la lista del mapa (se avisa desde su constructor). */
        @JvmStatic
        fun parseAttaque(perso: Player, guildID: Int, current: fight.Fight?) {
            for (Collector in World.world.collectors.entries)
                if (Collector.value.inFight > 0 && Collector.value.guildId == guildID)
                    SocketManager.GAME_SEND_gITp_PACKET(perso, parseAttaqueToGuild(Collector.value.id, Collector.value.map, Collector.value.inFightId, current))
        }

        @JvmStatic
        fun parseDefense(perso: Player, guildID: Int) {
            for (Collector in World.world.collectors.entries)
                if (Collector.value.inFight > 0 && Collector.value.guildId == guildID)
                    SocketManager.GAME_SEND_gITP_PACKET(perso, parseDefenseToGuild(Collector.value))
        }

        @JvmStatic
        fun parseAttaqueToGuild(id: Int, map: Short, fightId: Int): String {
            return parseAttaqueToGuild(id, map, fightId, null)
        }

        @JvmStatic
        fun parseAttaqueToGuild(id: Int, map: Short, fightId: Int, current: fight.Fight?): String {
            val str = StringBuilder()
            str.append("+").append(id)
            val gameMap = World.world.getMap(map)

            if (gameMap != null) {
                val fights = gameMap.fights.filter { fight -> fight.getId() == fightId }.toMutableList()
                if (fights.isEmpty() && current != null && current.getCollector()?.id == id)
                    fights.add(current)
                fights.forEach { fight ->
                    fight.getFighters(1).stream().filter { f -> f.player != null }.forEach { f ->
                        str.append("|")
                        str.append(Integer.toString(f.player!!.id, 36)).append(";")
                        str.append(f.player!!.name).append(";")
                        str.append(f.player!!.level).append(";")
                        str.append("0;")
                    }
                }
            }
            return str.toString()
        }

        @JvmStatic
        fun parseDefenseToGuild(collector: Collector): String {
            val str = StringBuilder()
            str.append("+").append(collector.id)

            for (player in collector.defenserId.values) {
                if (player == null)
                    continue
                str.append("|")
                str.append(Integer.toString(player.id, 36)).append(";")
                str.append(player.name).append(";")
                str.append(player.gfxId).append(";")
                str.append(player.level).append(";")
                str.append(Integer.toString(player.color1, 36)).append(";")
                str.append(Integer.toString(player.color2, 36)).append(";")
                str.append(Integer.toString(player.color3, 36)).append(";")
            }
            return str.toString()
        }

        @JvmStatic
        fun removeCollector(guildID: Int) {
            val iterator = World.world.collectors.entries.iterator()

            while (iterator.hasNext()) {
                val entry = iterator.next()
                val collector = entry.value

                if (collector.guildId == guildID) {
                    // Se elimina el entrada vía el iterator
                    iterator.remove()

                    // Eliminación visuelle
                    for (p in World.world.getMap(collector.map)!!.players) {
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(p.getCurMap(), collector.id.toLong())
                    }

                    // Se para el temporizador, luego se elimina en base
                    collector.reloadTimer()
                    Database.getDynamics().collectorData.delete(entry.key)
                }
            }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

