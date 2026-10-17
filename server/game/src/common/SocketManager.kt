/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: SocketManager.java
Descripción: Envía los paquetes red Game y sincroniza los indicadores de grupos que contienen un archimonstruo.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Demonis 1.43.7
*/
package common
import area.map.GameCase
import feature.archimonster.ArchimonsterMarkerManager
import area.map.GameMap
import area.map.entity.InteractiveObject
import area.map.entity.MountPark
import area.map.entity.Trunk
import client.Player
import client.other.Party
import entity.Collector
import entity.Prism
import entity.monster.Monster.MobGroup
import entity.mount.Mount
import entity.npc.Npc
import feature.bot.WorldBotManager
import fight.Fight
import fight.Fighter
import fight.spells.EffectConstant
import fight.spells.LaunchedSpell
import game.GameClient
import game.GameServer
import game.world.World
import guild.Guild
import guild.GuildMember
import hdv.Hdv
import hdv.HdvEntry
import job.JobStat
import kernel.Config
import kernel.Constant
import `object`.GameObject
import `object`.ObjectSet
import `object`.ObjectTemplate
import quest.Quest
import java.util.ArrayList
import java.util.Collection
import java.util.List
import java.util.Map.Entry
import org.slf4j.LoggerFactory
import client.parseBankPacket
import client.parseStoreItemsList
import client.parseToMerchant
import client.parsePrismesList
import client.parseZaapList
import client.parseSpellList
import client.stringListeSorts
import client.SetsPacket
import client.getEquippedObjects
import client.getMaxPod
import client.getNumbEquipedItemOfPanoplie
import client.getObjetByPos
import client.getPodUsed
import client.getPosItem
import client.parseItemEquippedToASK
import client.parseItemToASK
import client.getTotalStats
import client.getQuestGmPacket
import client.getWrPacket
import client.parseALK
import client.parseToGM
import client.parseToPM
import client.stringStats
import client.stringStats2
import client.get_wife_friendlist
import fight.getGTL
import fight.parseFightInfos

private val log = LoggerFactory.getLogger("common.SocketManager")

class SocketManager {
    companion object {

    /**
     * Les identifiants sont issus exactement de states_fr_1147.swf. Envoyer un
     * GA 950 con un otro identificador produce literalmente « undefined » en
     * el diario de combate del cliente Retro.
     */
    @JvmStatic
    fun isRetroClientStateId(stateId: Int): Boolean {
        if (stateId < 0 || stateId > 104) return false
        when (stateId) {
            20, 21, 22, 23, 24, 25, 45, 59, 62, 94, 98, 99, 100 ->
                return false
            else ->
                return true
        }
    }

    @JvmStatic
    private fun isUnsupportedStatePacket(actionId: Int, data: String): Boolean {
        if (actionId != 950 || data == null) return false
        val first = data.indexOf(',')
        val second = if (first < 0) -1 else data.indexOf(',', first + 1)
        if (first < 0 || second < 0) return true
        try {
            val stateId = Integer.parseInt(data.substring(first + 1, second))
            return !isRetroClientStateId(stateId)
                    && !feature.modernclass.combat.ModernStateProtocol.isClientExtensionState(stateId)
        } catch (ignored: NumberFormatException) {
            return true
        }
    }

    @JvmStatic
    fun send(player: Player?, packet: String) {
        if (player != null && player.getAccount() != null)
            SocketManager.send(player.getGameClient(), packet)
    }

    @JvmStatic
    fun send(playerName: String, packet: String) {
        val player = World.world.getPlayerByName(playerName)
        if (player != null && player.getAccount() != null)
            SocketManager.send(player.getGameClient(), packet)
    }

    /*@JvmStatic
    fun send(client: GameClient?, packet: String) {
        if (client != null && client.getSession() != null && client.getSession().isActive()) {
            client.send(packet)
        }
    }*/

    @JvmStatic
    fun send(client: GameClient?, packet: String) {
        if (client != null && client.getSession() != null && !client.getSession().isClosing() && client.getSession().isConnected())
            client.send(packet)
    }

    @JvmStatic
    fun GAME_SEND_UPDATE_ITEM(P: Player, obj: GameObject) {
        val packet = "OC|" + obj.parseItem()
        send(P, packet)
    }

    @JvmStatic
    fun MULTI_SEND_Af_PACKET(out: GameClient, position: Int, totalAbo: Int, totalNonAbo: Int, button: Int) {
        send(out, "Af" + position + "|" + totalAbo + "|" + totalNonAbo + "|" + button + "|" + Config.INSTANCE.SERVER_ID)
    }

    @JvmStatic
    fun GAME_SEND_ATTRIBUTE_FAILED(out: GameClient) {
        val packet = "ATE"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_OCK_ACTUALISED_OBJECT(out: GameClient, obj: GameObject, statsMimo: String) {
        val packet = "OCK" + obj.stringObjectMimibiote() + "," + statsMimo + ";"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_OCK_ACTUALISED_OBJECT(player: Player, obj: GameObject, statsMimo: String) {
        val packet = "OCK" + obj.stringObjectMimibiote() + "," + statsMimo + ";"
        send(player, packet)
    }
    @JvmStatic
    fun GAME_SEND_OCK_ACTUALISED_OBJECT(player: Player, obj: GameObject?) {
        if (obj == null)
            return
        val packet = "OCK" + obj.stringObjetoConGuino()
        send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_AV0(out: GameClient) {
        val packet = "AV0"
        send(out, packet)
    }

    //TODO: Abono Osef en Privado, pero se puede poner el VIP TIME a la posición
    @JvmStatic
    fun GAME_SEND_PERSO_LIST(out: GameClient, persos: java.util.Map<Int, Player>, subscriber: Long) {
        val packet = StringBuilder()
        packet.append("ALK")
        if (Config.INSTANCE.subscription)
            packet.append(subscriber)
        else
            packet.append("86400000")
        packet.append("|").append(persos.size())
        for (entry in persos.entrySet())
            packet.append(entry.value.parseALK())
        send(out, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_NAME_ALREADY_EXIST(out: GameClient) {
        val packet = "AAEa"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_CREATE_PERSO_FULL(out: GameClient) {
        val packet = "AAEf"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_CREATE_OK(out: GameClient) {
        val packet = "AAK"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_DELETE_PERSO_FAILED(out: GameClient) {
        val packet = "ADE"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_CREATE_FAILED(out: GameClient) {
        val packet = "AAEF"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_PERSO_SELECTION_FAILED(out: GameClient) {
        val packet = "ASE"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_STATS_PACKET(perso: Player) {
        //String packet = perso.getAsPacket()
        val packet = perso.stringStats()
        SocketManager.GAME_SEND_Ow_PACKET(perso)
        send(perso, packet)
        feature.prestige.PrestigeRuntime.send(perso, false)
    }

    @JvmStatic
    fun GAME_SEND_SETS_PACKET(perso: Player) {
        for (set in World.world.getSetsByPlayer(perso.getId())) {
            if(set.nb>=0&&set.nb<10)send(perso,"xC"+set.nb+"|"+set.icon+"|"+set.name)
        }
        //String packet = perso.getAsPacket()
        val packet = perso.SetsPacket()
        if(packet!!.contains("|")) {
            send(perso, packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_STATS_PACKET_TO_LEADER(perso: Player, leader: Player) {
        //String packet = perso.getAsPacket()
        val packet = perso.stringStats()
        SocketManager.GAME_SEND_Ow_PACKET(leader)
        send(leader, packet)
    }

    @JvmStatic
    fun GAME_SEND_EHP_PRICE_HDV_OBJ(perso: Player, templateID: Int, price: Long) {
        val packet = "EHP" + templateID + "|" + price
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_Rx_PACKET(out: Player) {
        val packet = "Rx" + out.getMountXpGive()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_Rn_PACKET(out: Player, name: String) {
        val packet = "Rn" + name
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(perso: Player, item: GameObject) {
        send(perso, "OCO" + item.parseItem())
    }

    @JvmStatic
    // SocketManager.java: los avisos "ReEr" y "Re-" se mandan con montura null. Con el
    // parámetro no nulo Kotlin lanzaba NPE al entrar y el paquete nunca salía.
    fun GAME_SEND_Re_PACKET(out: Player, sign: String, DD: Mount?) {
        var packet = "Re" + sign
        if (sign.equals("+"))
            packet += (DD ?: throw NullPointerException("Re+ sin montura")).parse()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ASK(out: GameClient, perso: Player) {
        try {
            val packet = StringBuilder()
            var color1 = perso.getColor1()
            var color2 = perso.getColor2()
            var color3 = perso.getColor3()
            if (perso.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null) {
                if (perso.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                    color1 = 16342021
                    color2 = 16342021
                    color3 = 16342021
                }
            }
            packet.append("ASK|").append(perso.getId()).append("|").append(perso.getName()).append("|")
            packet.append(perso.getLevel()).append("|").append(if (perso.getMorphMode()) -1 else perso.getClasse()).append("|").append(perso.getSexe())
            packet.append("|").append(perso.getGfxId()).append("|").append(if (color1 == -1) "-1" else Integer.toHexString(color1))
            packet.append("|").append(if (color2 == -1) "-1" else Integer.toHexString(color2)).append("|")
            packet.append(if (color3 == -1) "-1" else Integer.toHexString(color3)).append("|")
            packet.append(perso.parseItemToASK())
            send(out, packet.toString())
        } catch (e: Exception) {
            log.error("Error en GAME_SEND_ASK", e)
            log.info("Error occured : " + e.message)
        }
    }

    @JvmStatic
    fun GAME_SEND_ALIGNEMENT(out: GameClient, alliID: Int) {
        val packet = "ZS" + alliID
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ADD_CANAL(out: GameClient, chans: String) {
        val packet = "cC+" + chans
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ZONE_ALLIGN_STATUT(out: GameClient) {
        val packet = "al|" + World.world.getSousZoneStateString()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_RESTRICTIONS(out: GameClient) {
        val packet = "AR6bk"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_Ow_PACKET(perso: Player) {
        val packet = "Ow" + perso.getPodUsed() + "|" + perso.getMaxPod()
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_OT_PACKET(out: GameClient, id: Int) {
        var packet = "OT"
        if (id > 0)
            packet += id
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_SEE_FRIEND_CONNEXION(out: GameClient, see: Boolean) {
        val packet = "FO" + (if (see) "+" else "-")
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GAME_CREATE(out: GameClient, _name: String) {
        val packet = "GCK|1|" + _name
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MAPDATA(out: GameClient, id: Int, date: String, key: String) {
        val packet = "GDM|" + id + "|" + date + "|" + key
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MAPDATA_COMPLETE(player: Player) {
        val map = player.getCurMap()
       // System.out.println(map.key.length())
       // if(map.key.length() <= 1) {
            val packet = StringBuilder()
            packet.append("GDM").append('|').append(map.getId()).append('|').append(map.getDate()).append('|').append('|')
                    .append(map.getW()).append('|').append(map.getH()).append('|').append(map.getBackgroundID()).append('|')
                    .append(map.getMusicID()).append('|').append(map.getAmbianceID()).append('|').append(map.getOutDoor()).append('|')
                    .append(map.getCapabilities()).append('|').append(map.getMapData()).append('|').append('1')
            send(player, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_GDK_PACKET(out: GameClient) {
        val packet = "GDK"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MAP_MOBS_GMS_PACKETS(out: GameClient, Map: GameMap) {
        val packet = Map.getMobGroupGMsPackets()
        if (!packet.equals(""))
            send(out, packet)
        send(out, ArchimonsterMarkerManager.buildPacket(Map))
    }

    @JvmStatic
    fun GAME_SEND_MAP_OBJECTS_GDS_PACKETS(out: GameClient, Map: GameMap) {
        val packet = Map.getObjectsGDsPackets()
        if (packet.equals(""))
            return
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MAP_NPCS_GMS_PACKETS(out: GameClient, Map: GameMap) {
        val packet = Map.getNpcsGMsPackets(out.getPlayer())
        if (packet.equals("") && packet.length < 4)
            return
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MAP_PERCO_GMS_PACKETS(out: GameClient, Map: GameMap) {
        val packet = Collector.parseGM(Map)
        if (packet.length < 5)
            return
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ERASE_ON_MAP_TO_MAP(map: GameMap?, guid: Long) {
        if (map == null)
            return
        val packet = "GM|-" + guid
        for (z in map.getPlayers()) {
            if (z == null || z.getGameClient() == null)
                continue
            send(z.getGameClient(), packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_ON_FIGHTER_KICK(f: Fight, guid: Int, team: Int) {
        val packet = "GM|-" + guid
        for (F in f.getFighters(team)) {
            if (F.getPlayer() == null
                    || F.getPlayer()!!.getGameClient() == null
                    || F.getPlayer()!!.getId() == guid)
                continue
            send(F.getPlayer()!!.getGameClient(), packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_ALTER_FIGHTER_MOUNT(fight: Fight, fighter: Fighter, guid: Int, team: Int, otherteam: Int) {
        val packet = StringBuilder()
        packet.append("GM|-").append(guid).append((0x00).toChar()).append(fighter.getGmPacket('+', true))
        for (F in fight.getFighters(team)) {
            if (F.getPlayer() == null
                    || F.getPlayer()!!.getGameClient() == null
                    || !F.getPlayer()!!.isOnline())
                continue
            send(F.getPlayer()!!.getGameClient(), packet.toString())
        }
        if (otherteam > -1) {
            for (F in fight.getFighters(otherteam)) {
                if (F.getPlayer() == null
                        || F.getPlayer()!!.getGameClient() == null
                        || !F.getPlayer()!!.isOnline())
                    continue
                send(F.getPlayer()!!.getGameClient(), packet.toString())
            }
        }
    }

    @JvmStatic
    fun GAME_SEND_ADD_PLAYER_TO_MAP(map: GameMap, perso: Player) {
        val packet = "GM|+" + perso.parseToGM()
        for (z in map.getPlayers()) {

            if(z==null){
              continue
            }

            if (perso.get_size() > 0)
                send(z, packet)
            else if (z.getGroupe() != null)
                send(z, packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_DUEL_Y_AWAY(out: GameClient, guid: Int) {
        val packet = "GA;903;" + guid + ";o"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_DUEL_E_AWAY(out: GameClient, guid: Int) {
        val packet = "GA;903;" + guid + ";z"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MAP_NEW_DUEL_TO_MAP(map: GameMap, guid: Int, guid2: Int) {
        val packet = "GA;900;" + guid + ";" + guid2
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_CANCEL_DUEL_TO_MAP(map: GameMap, guid: Int, guid2: Int) {
        val packet = "GA;902;" + guid + ";" + guid2
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_MAP_START_DUEL_TO_MAP(map: GameMap, guid: Int, guid2: Int) {
        val packet = "GA;901;" + guid + ";" + guid2
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_MAP_FIGHT_COUNT(out: GameClient, map: GameMap) {
        val packet = "fC" + map.getNbrFight()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(fight: Fight, teams: Int, state: Int, cancelBtn: Int, duel: Int, spec: Int, time: Int, type: Int) {
        val packet = StringBuilder()
        packet.append("GJK").append(state).append("|").append(cancelBtn).append("|").append(duel).append("|").append(spec).append("|").append(time).append("|").append(type)
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            send(f.getPlayer(), packet.toString())
        }

    }

    @JvmStatic
    fun GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(fight: Fight, teams: Int, places: String, team: Int) {
        val packet = "GP" + places + "|" + team
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(map: GameMap) {
        val packet = "fC" + map.getNbrFight()
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(map: GameMap, arg1: Int, guid1: Int, guid2: Int, cell1: Int, str1: String, cell2: Int, str2: String) {
        val packet = StringBuilder()
        packet.append("Gc+").append(guid1).append(";").append(arg1).append("|").append(guid1).append(";").append(cell1).append(";").append(str1).append("|").append(guid2).append(";").append(cell2).append(";").append(str2)
        for (z in map.getPlayers())
            if (z.getFight() == null && z.getCurMap() == map) send(z, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_GAME_ADDFLAG_PACKET_TO_PLAYER(p: Player, map: GameMap, arg1: Int, guid1: Int, guid2: Int, cell1: Int, str1: String, cell2: Int, str2: String) {
        if (p.getFight() == null && p.getCurMap() == map) send(p, "Gc+" + guid1 + ";" + arg1 + "|" + guid1 + ";" + cell1 + ";" + str1 + "|" + guid2 + ";" + cell2 + ";" + str2)
    }

    @JvmStatic
    fun GAME_SEND_GAME_REMFLAG_PACKET_TO_MAP(map: GameMap, guid: Int) {
        val packet = "Gc-" + guid
        for (z in map.getPlayers())
            if (z.getFight() == null && z.getCurMap() == map) send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(map: GameMap, teamID: Int, perso: Fighter) {
        val packet = StringBuilder()
        packet.append("Gt").append(teamID).append("|+").append(perso.getId()).append(";").append(perso.getPacketsName()).append(";").append(perso.getLvl())
        for (z in map.getPlayers()) {
            send(z, packet.toString())
        }

    }

    @JvmStatic
    fun GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(p: Player, map: GameMap, teamID: Int, perso: Fighter) {
        send(p, "Gt" + teamID + "|+" + perso.getId() + ";" + perso.getPacketsName() + ";" + perso.getLvl())
    }

    @JvmStatic
    fun GAME_SEND_REMOVE_IN_TEAM_PACKET_TO_MAP(map: GameMap, teamID: Int, perso: Fighter) {
        val packet = StringBuilder()
        packet.append("Gt").append(teamID).append("|-").append(perso.getId()).append(";").append(perso.getPacketsName()).append(";").append(perso.getLvl())
        for (z in map.getPlayers())
            send(z, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_MAP_MOBS_GMS_PACKETS_TO_MAP(map: GameMap) {
        val packet = map.getMobGroupGMsPackets()
        val archPacket = ArchimonsterMarkerManager.buildPacket(map)
        for (z in map.getPlayers()) {
            if (!packet.equals("")) send(z, packet)
            send(z, archPacket)
        }

    }

    @JvmStatic
    fun GAME_SEND_MAP_MOBS_GMS_PACKETS_TO_MAP(map: GameMap, perso: Player) {
        val packet = map.getMobGroupGMsPackets()
        if (!packet.equals("")) send(perso, packet)
        send(perso, ArchimonsterMarkerManager.buildPacket(map))
    }

    @JvmStatic
    fun GAME_SEND_MAP_MOBS_GM_PACKET(map: GameMap, current_Mobs: MobGroup) {
        val packet = "GM|" + current_Mobs.parseGM()
        val archPacket = ArchimonsterMarkerManager.buildPacket(map)
        for (z in map.getPlayers()) {
            send(z, packet)
            send(z, archPacket)
        }

    }

    @JvmStatic
    fun GAME_SEND_MAP_GMS_PACKETS(map: GameMap, _perso: Player) {
        val packet = if (_perso.getFight() != null)
            map.getFightersGMsPackets(_perso.getFight())
        else
            map.getGMsPackets()
        send(_perso, packet)
        WorldBotManager.INSTANCE.sendBots(_perso, map)
    }

    @JvmStatic
    fun GAME_SEND_ON_EQUIP_ITEM(map: GameMap, _perso: Player) {
        val packet = _perso.parseToOa()
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_ON_EQUIP_ITEM_FIGHT(_perso: Player, f: Fighter, F: Fight) {
        val packet = _perso.parseToOa()
        for (z in F.getFighters(f.getTeam2())) {
            if (z.getPlayer() == null)
                continue
            send(z.getPlayer(), packet)
        }
        for (z in F.getFighters(f.getOtherTeam())) {
            if (z.getPlayer() == null)
                continue
            send(z.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_FIGHT_CHANGE_PLACE_PACKET_TO_FIGHT(fight: Fight, teams: Int, map: GameMap, guid: Int, cell: Int) {
        val packet = "GIC|" + guid + ";" + cell + ";1"
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_Ew_PACKET(perso: Player, pods: Int, podsMax: Int) { //Pods de la pavo
        val packet = "Ew" + pods + ";" + podsMax + ""
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_EL_MOUNT_PACKET(out: Player, drago: Mount) { // Inventario pavo : Lista de objetos
        val packet = "EL" + drago.parseToMountObjects()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GM_MOUNT_TO_MAP(map: GameMap, dd: Mount) {
        val packet = dd.parseToGM()
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_GDO_OBJECT_TO_MAP(out: GameClient, map: GameMap) {// Actualisation de una celda
        val packet = map.getObjects()
        if (packet.equals(""))
            return
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GM_MOUNT(out: GameClient, map: GameMap, ok: Boolean) {
        val packet = map.getGMOfMount(ok)
        if (packet === "")
            return
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_Ef_MOUNT_TO_ETABLE(perso: Player, c: Char, s: String) {
        val packet = "Ef" + c + s
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_GA_ACTION_TO_MAP(mapa: GameMap, idUnique: String, idAction: Int, s1: String, s2: String) {
        var packet = "GA" + idUnique + ";" + idAction + ";" + s1
        if (!s2.equals(""))
            packet += ";" + s2
        for (z in mapa.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun SEND_GDO_PUT_OBJECT_MOUNT(map: GameMap, str: String) {
        val packet = "GDO+" + str
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun SEND_GDE_FRAME_OBJECT_EXTERNAL(map: GameMap, str: String) {
        val packet = "GDE|" + str
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun SEND_GDE_FRAME_OBJECT_EXTERNAL(perso: Player, str: String) {
        val packet = "GDE|" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(map: GameMap, s: Char, option: Char, guid: Int) {
        val packet = "Go" + s + option + guid
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(fight: Fight, teams: Int, guid: Int, b: Boolean) {
        val packet = "GR" + (if (b) "1" else "0") + guid
        var fightState = -1
        try{
            fightState = fight.getState()
        }
        catch (e: Exception){
            return
        }
        if (fightState != 2)
            return
        for (f in fight.getFighters(teams)) {
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            if (f.hasLeft())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GJK_PACKET(out: Player, state: Int, cancelBtn: Int, duel: Int, spec: Int, time: Int, unknown: Int) {

        send(out, "GJK" + state + "|" + cancelBtn + "|" + duel + "|" + spec + "|" + time + "|" + unknown)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_PLACES_PACKET(out: GameClient, places: String, team: Int) {
        val packet = "GP" + places + "|" + team
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_Im_PACKET_TO_ALL(str: String) {
        val packet = "Im" + str
        for (perso in World.world.getOnlinePlayers())
            send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_Im_PACKET(out: Player, str: String) {
        val packet = "Im" + str
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_Im_PACKET_TO_MAP(map: GameMap, id: String) {
        val packet = "Im" + id
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_eUK_PACKET_TO_MAP(map: GameMap, guid: Long, emote: Int) {
        val packet = "eUK" + guid + "|" + emote
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_Im_PACKET_TO_FIGHT(fight: Fight, teams: Int, id: String) {
        val packet = "Im" + id
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_MESSAGE(out: Player, mess: String, color: String) {
        val packet = "cs<font color='#" + color + "'>" + mess + "</font>"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MESSAGE(out: Player, mess: String) {
        val packet = "cs<font color='#" + Config.INSTANCE.colorMessage + "'>" + mess + "</font>"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MESSAGE_TO_MAP(map: GameMap, mess: String, color: String) {
        val packet = "cs<font color='#" + color + "'>" + mess + "</font>"
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_GA903_ERROR_PACKET(out: GameClient, c: Char, guid: Int) {
        val packet = "GA;903;" + guid + ";" + c
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GIC_PACKETS_TO_FIGHT(fight: Fight, teams: Int) {
        val packet = StringBuilder()
        packet.append("GIC|")
        for (p in fight.getFighters(3)) {
            if (p.getCell() == null)
                continue
            packet.append(p.getId()).append(";").append(p.getCell()!!.getId()).append(";1|")
        }
        for (perso in fight.getFighters(teams)) {
            if (perso.hasLeft())
                continue
            if (perso.getPlayer() == null
                    || !perso.getPlayer()!!.isOnline())
                continue
            send(perso.getPlayer(), packet.toString())
        }

    }

    @JvmStatic
    fun GAME_SEND_GIC_PACKET_TO_FIGHT(fight: Fight, teams: Int, f: Fighter) {
        val packet = StringBuilder()
        packet.append("GIC|").append(f.getId()).append(";").append(f.getCell()!!.getId()).append(";1|")
        for (perso in fight.getFighters(teams)) {
            if (perso.hasLeft())
                continue
            if (perso.getPlayer() == null
                    || !perso.getPlayer()!!.isOnline())
                continue
            send(perso.getPlayer(), packet.toString())
        }

    }

    @JvmStatic
    fun GAME_SEND_GIC_PACKETS(fight: Fight, out: Player) {
        val packet = StringBuilder()
        packet.append("GIC|")
        for (p in fight.getFighters(3)) {
            if (p.getCell() == null)
                continue
            packet.append(p.getId()).append(";").append(p.getCell()!!.getId()).append(";1|")
        }
        send(out, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_GS_PACKET_TO_FIGHT(fight: Fight, teams: Int) {
        val packet = "GS"
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            f.initBuffStats()
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GS_PACKET(out: Player) {
        val packet = "GS"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GTL_PACKET_TO_FIGHT(fight: Fight, teams: Int) {
        for (f in fight.getFighters(teams)) {
            if(f == null)
                continue
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), fight.getGTL())
        }
    }

    @JvmStatic
    fun GAME_SEND_GTL_PACKET(out: Player, fight: Fight) {
        val packet = fight.getGTL()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GTM_PACKET_TO_FIGHT(fight: Fight, teams: Int) {
        val packet = StringBuilder()
        packet.append("GTM")
        for (f in fight.getFighters(3)) {
            packet.append("|").append(f.getId()).append(";")
            if (f.isDead()) {
                packet.append("1")
                continue
            }
            packet.append("0;").append(f.getPdv()).append(";").append(f.getPa()).append(";").append(f.getPm()).append(";")
            packet.append(if (f.isHide()) "-1" else f.getCell()!!.getId()).append(";");//No se envía la celda de un invisible :p
            packet.append(";");//??
            packet.append(f.getPdvMax())
        }
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet.toString())
        }

    }

    @JvmStatic
    fun GAME_SEND_GTM_PACKET(out: Player, fight: Fight) {
        val packet = StringBuilder()
        packet.append("GTM")
        for (f in fight.getFighters(3)) {
            packet.append("|").append(f.getId()).append(";")
            if (f.isDead()) {
                packet.append("1")
                continue
            } else
                packet.append("0;").append(f.getPdv()).append(";").append(f.getPa()).append(";").append(f.getPm()).append(";")
            packet.append(if (f.isHide()) "-1" else f.getCell()!!.getId()).append(";");//No se envía la celda de un invisible :p
            packet.append(";");//??
            packet.append(f.getPdvMax())
        }
        send(out, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_GAMETURNSTART_PACKET_TO_FIGHT(fight: Fight, teams: Int, guid: Int, time: Int, turntotal: Int) {
        val packet = "GTS" + guid + "|" + time + "|" + turntotal
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GAMETURNSTART_PACKET(P: Player, guid: Int, time: Int) {
        val packet = "GTS" + guid + "|" + time
        send(P, packet)
    }

    @JvmStatic
    fun GAME_SEND_GV_PACKET(P: Player) {
        val packet = "GV"
        send(P, packet)
    }

    @JvmStatic
    fun GAME_SEND_PONG(out: GameClient) {
        val packet = "pong"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_QPONG(out: GameClient) {
        val packet = "qpong"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GAS_PACKET_TO_FIGHT(fight: Fight, teams: Int, guid: Int) {
        val packet = "GAS" + guid
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GA_PACKET_TO_FIGHT(fight: Fight, teams: Int, actionID: Int, s1: String, s2: String) {
        if (isUnsupportedStatePacket(actionID, s2)) return
        var packet = "GA;" + actionID + ";" + s1
        if (!s2.equals(""))
            packet += ";" + s2
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }
    }


    @JvmStatic
    fun GAME_SEND_GA_PACKET_TO_FIGHT(fight: Fight, teams: Int, actionID: Int, s1: String, s2: String, effect: Int) {
        if (isUnsupportedStatePacket(actionID, s2)) return
        var packet = "GA;" + actionID + ";" + s1
        if (!s2.equals(""))
            packet += ";" + s2
        if( effect != 0 && ( actionID == 100 || actionID == 108) ) {
            packet += ","+effect
        }

        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_GA_PACKET(fight: Fight, perso: Player, actionID: Int, s1: String, s2: String) {
        if (isUnsupportedStatePacket(actionID, s2)) return
        var packet = "GA;" + actionID + ";" + s1
        if (!s2.equals(""))
            packet += ";" + s2
        send(perso, packet)
    }

    @JvmStatic
    fun SEND_SB_SPELL_BOOST(perso: Player, modif: String) {
        val packet = "SB" + modif
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_GA_PACKET(out: GameClient?, actionID: String, s0: String, s1: String, s2: String) {
        if ("950".equals(s0) && isUnsupportedStatePacket(950, s2)) return
        var packet = "GA" + actionID + ";" + s0
        if (!s1.equals(""))
            packet += ";" + s1
        if (!s2.equals(""))
            packet += ";" + s2
        if(out ==null)
            return

        if( out.getPlayer() != null) {
            if (out.getPlayer().getSlaveLeader() != null && s0 === "0") {
                send(out.getPlayer().getSlaveLeader()!!.getGameClient(), packet)
            }

            send(out, packet)
        }
        else{
            out.kick()
        }
    }

    @JvmStatic
    fun GAME_SEND_GA_PACKET_TO_FIGHT(fight: Fight, teams: Int, gameActionID: Int, s1: String, s2: String, s3: String) {
        val packet = "GA" + gameActionID + ";" + s1 + ";" + s2 + ";" + s3
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GAMEACTION_TO_FIGHT(fight: Fight, teams: Int, packet: String) {
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GAF_PACKET_TO_FIGHT(fight: Fight, teams: Int, i1: Int, guid: Int) {
        val packet = "GAF" + i1 + "|" + guid
        for (f in fight.getFighters(teams)) {
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }
    }
    @JvmStatic
    fun ENVIAR_NJ_STATS_DEFECTO_MOB(perso: Player, str: String) {
        val packet = "ÑJ" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_BN(out: Player) {
        val packet = "BN"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_BN(out: GameClient) {
        val packet = "BN"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GAMETURNSTOP_PACKET_TO_FIGHT(fight: Fight, teams: Int, guid: Int) {
        val packet = "GTF" + guid
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GTR_PACKET_TO_FIGHT(fight: Fight, teams: Int, guid: Int) {
        val packet = "GTR" + guid
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_EMOTICONE_TO_MAP(map: GameMap, guid: Int, id: Int) {
        val packet = "cS" + guid + "|" + id
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_SPELL_UPGRADE_FAILED(_out: GameClient) {
        val packet = "SUE"
        send(_out, packet)
    }

    @JvmStatic
    fun GAME_SEND_SPELL_UPGRADE_SUCCED(_out: GameClient, spellID: Int, level: Int) {
        val packet = "SUK" + spellID + "~" + level
        send(_out, packet)
    }

    @JvmStatic
    fun GAME_SEND_SPELL_LIST(perso: Player) {
        val packet = perso.parseSpellList()
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_PLAYER_DIE_TO_FIGHT(fight: Fight, teams: Int, guid: Int) {
        val packet = "GA;103;" + guid + ";" + guid
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft() || f.getPlayer() == null)
                continue
            if (f.getPlayer()!!.isOnline())
                send(f.getPlayer(), packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_GIE_TO_FIGHT(fight: Fight, teams: Int, mType: Int, cible: Int, value: Int, mParam2: String, mParam3: String, mParam4: String, turn: Int, spellID: Int) {
        val packet = StringBuilder()
        packet.append("GIE").append(mType).append(";").append(cible).append(";").append(value).append(";").append(mParam2).append(";").append(mParam3).append(";").append(mParam4).append(";").append(turn).append(";").append(spellID)
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft() || f.getPlayer() == null)
                continue
            if (f.getPlayer()!!.isOnline())
                send(f.getPlayer(), packet.toString())
        }

    }


    @JvmStatic
    fun GAME_SEND_FIGHT_GIE_TO_FIGHT(fight: Fight, teams: Int, mType: Int, cible: Int, minvalue: String, maxvalue: String, turn: Int, spellID: Int, casterId: Int) {
        val packet = StringBuilder()
        packet.append("GIE").append(mType).append(";").append(cible).append(";").append(minvalue).append(";").append(maxvalue).append(";").append(";").append(";").append(turn).append(";").append(spellID).append(";").append(casterId)
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft() || f.getPlayer() == null)
                continue
            if (f.getPlayer()!!.isOnline())
                send(f.getPlayer(), packet.toString())
        }

    }


    @JvmStatic
    fun GAME_SEND_FIGHT_GIE_TO_FIGHT(fight: Fight, teams: Int, mType: Int, cible: Int, value: String, mParam2: String, mParam3: String, mParam4: String, turn: Int, spellID: Int, casterID: Int) {
        val packet = StringBuilder()
        packet.append("GIE").append(mType).append(";").append(cible).append(";").append(value).append(";").append(mParam2).append(";").append(mParam3).append(";").append(mParam4).append(";").append(turn).append(";").append(spellID).append(";").append(casterID.toString())
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft() || f.getPlayer() == null)
                continue
            if (f.getPlayer()!!.isOnline())
                send(f.getPlayer(), packet.toString())
        }

    }



    @JvmStatic
    fun GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(fight: Fight, teams: Int, map: GameMap) {
        val packet = map.getFightersGMsPackets(fight)
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_MAP_FIGHT_GMS_PACKETS(fight: Fight, map: GameMap, _perso: Player) {
        val packet = map.getFightersGMsPackets(fight)
        send(_perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_PLAYER_JOIN(fight: Fight, teams: Int, _fighter: Fighter) {
        val packet = _fighter.getGmPacket('+', true)
        for (f in fight.getFighters(teams)) {
            if (f != _fighter) {
                if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                    continue
                if (f.getPlayer() != null
                        && f.getPlayer()!!.getGameClient() != null) {
                    send(f.getPlayer(), packet)
                }
            }
        }

    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET(perso: Player, suffix: String, guid: Int, name: String, msg: String) {
        val packet = "cMK" + suffix + "|" + guid + "|" + name + "|" + msg
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_LIST_PACKET(out: GameClient, map: GameMap) {
        val packet = StringBuilder()
        packet.append("fL")
        for (entry in map.getFights()) {
            if (packet.length > 2)
                packet.append("|")
            packet.append(entry.parseFightInfos())
        }
        send(out, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET_TO_MAP(map: GameMap, suffix: String, guid: Int, name: String, msg: String) {
        val packet = "cMK" + suffix + "|" + guid + "|" + name + "|" + msg
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET_TO_GUILD(g: Guild, suffix: String, guid: Int, name: String, msg: String) {
        val packet = "cMK" + suffix + "|" + guid + "|" + name + "|" + msg
        for (perso in g.getPlayers()) {
            if (perso == null || !perso.isOnline())
                continue
            send(perso, packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET_TO_ALL(perso: Player, suffix: String, guid: Int, name: String, msg: String) {
        val packet = "cMK" + suffix + "|" + guid + "|" + name + "|" + msg
        if (perso.getLevel() < 6) {
            SocketManager.GAME_SEND_MESSAGE(perso, "Este canal solo es accesible a partir del nivel <b>6</b>.")
            GAME_SEND_BN(perso)
            return
        }
        for (perso1 in World.world.getOnlinePlayers())
            send(perso1, packet)
    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET_TO_ALIGN(suffix: String, guid: Int, name: String, msg: String, _perso: Player) {
        val packet = "cMK" + suffix + "|" + guid + "|" + name + "|" + msg
        for (perso in World.world.getOnlinePlayers()) {
            if (perso.get_align() == _perso.get_align()) {
                send(perso, packet)
            }
        }
    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET_TO_ADMIN(suffix: String, guid: Int, name: String, msg: String) {
        val packet = "cMK" + suffix + "|" + guid + "|" + name + "|" + msg
        for (perso in World.world.getOnlinePlayers())
            if (perso.isOnline())
                if (perso.getAccount() != null)
                    if (perso.getGroupe() != null)
                        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET_TO_FIGHT(fight: Fight, teams: Int, suffix: String, guid: Int, name: String, msg: String) {
        val packet = "cMK" + suffix + "|" + guid + "|" + name + "|" + msg
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GDZ_PACKET_TO_FIGHT(fight: Fight, teams: Int, suffix: String, cell: Int, size: Int, unk: Int) {
        val packet = "GDZ" + suffix + cell + ";" + size + ";" + unk
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(fight: Fight, teams: Int, suffix: String) {
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), suffix)
        }

    }

    @JvmStatic
    fun GAME_SEND_GDC_PACKET_TO_FIGHT_DONE(fight: Fight, teams: Int, packet: String) {
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }


    @JvmStatic
    fun GAME_SEND_GDC_PACKET_TO_FIGHT(fight: Fight, teams: Int, cell: Int) {
        val packet = "GDC" + cell
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_GA2_PACKET(out: GameClient, guid: Int) {
        val packet = "GA;2;" + guid + ";"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_CHAT_ERROR_PACKET(out: GameClient, name: String) {
        val packet = "cMEf" + name
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_eD_PACKET_TO_MAP(map: GameMap, guid: Long, dir: Int) {
        val packet = "eD" + guid + "|" + dir
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_ECK_PACKET(out: Player, type: Int, str: String) {
        var packet = "ECK" + type
        if (!str.equals(""))
            packet += "|" + str
        send(out, packet)
    }


    @JvmStatic
    fun GAME_SEND_ECK_PACKET(out: GameClient, type: Int, str: String) {
        var packet = "ECK" + type
        if (!str.equals(""))
            packet += "|" + str
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ITEM_VENDOR_LIST_PACKET(out: GameClient, npc: Npc) {
        val packet = "EL" + npc.template.getItemVendorList()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ITEM_LIST_PACKET_PERCEPTEUR(out: GameClient, perco: Collector) {
        val packet = "EL" + perco.getItemCollectorList()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ITEM_LIST_PACKET_SELLER(p: Player, out: Player) {
        val packet = "EL" + p.parseStoreItemsList()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EV_PACKET(out: GameClient) {
        val packet = "EV"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_DCK_PACKET(out: GameClient, id: Int) {
        val packet = "DCK" + id
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_QUESTION_PACKET(out: GameClient, str: String) {
        out.trackDialogQuestion(str)
        val packet = "DQ" + str
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_END_DIALOG_PACKET(out: GameClient) {
        out.clearDialogQuestion()
        val packet = "DV"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_BUY_ERROR_PACKET(out: GameClient) {
        val packet = "EBE"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_SELL_ERROR_PACKET(out: GameClient) {
        val packet = "ESE"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_BUY_OK_PACKET(out: GameClient) {
        val packet = "EBK"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_OBJECT_QUANTITY_PACKET(out: Player, obj: GameObject) {

        val packet = "OQ" + obj.getGuid() + "|" + obj.getQuantity()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_OAKO_PACKET(out: Player, obj: GameObject) {
        val packet = "OAKO" + obj.parseItem()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ESK_PACKEt(out: Player) {
        val packet = "ESK"
        send(out, packet)
    }

    // Paquete Gladiatrool offi
    @JvmStatic
    fun GAME_SEND_wr(player: Player, palier: Int) {
        val packet = player.getWrPacket(palier)
        send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_REMOVE_ITEM_PACKET(out: Player, guid: Long) {
        val packet = "OR" + guid
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_DELETE_OBJECT_FAILED_PACKET(out: GameClient) {
        val packet = "OdE"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_OBJET_MOVE_PACKET(out: Player, obj: GameObject) {
        var packet = "OM" + obj.getGuid() + "|"
        if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
            packet += obj.getPosition()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_DELETE_STATS_ITEM_FM(perso: Player, id: Long) {
        val packet = "OR" + id
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_EMOTICONE_TO_FIGHT(fight: Fight, teams: Int, guid: Int, id: Int) {
        val packet = "cS" + guid + "|" + id
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_OAEL_PACKET(out: GameClient) {
        val packet = "OAEL"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_NEW_LVL_PACKET(out: GameClient, lvl: Int) {
        val packet = "AN" + lvl
        send(out, packet)
    }
    @JvmStatic
    fun ENVIAR_Ak_KAMAS_PDV_EXP_PJ(perso: Player) {
        val packet = perso.stringStats2()
        send(perso, packet)
        ENVIAR_Ab_CIRCULO_XP_BANNER(perso)
        //("STATS KAMAS PDV EXP PJ: PERSONAJE", paquete)
    }
    @JvmStatic
    private fun ENVIAR_Ab_CIRCULO_XP_BANNER(perso: Player) {
        send(perso, "Ab")
    }
    @JvmStatic
    fun GAME_SEND_MESSAGE_TO_ALL(msg: String, color: String) {
        val packet = "cs<font color='#" + color + "'>" + msg + "</font>"
        for (P in World.world.getOnlinePlayers())
            send(P, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_REQUEST_OK(out: GameClient, guid: Int, guidT: Int, msgID: Int) {
        val packet = "ERK" + guid + "|" + guidT + "|" + msgID
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_REQUEST_ERROR(out: GameClient, c: Char) {
        val packet = "ERE" + c
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_CONFIRM_OK(out: GameClient, type: Int) {
        val packet = "ECK" + type
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_MOVE_OK(out: Player, type: Char, signe: String, s1: String) {
        var packet = "EMK" + type + signe
        if (!s1.equals(""))

            packet += s1
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_MOVE_OK_FM(out: Player, type: Char, signe: String, s1: String) {
        var packet = "EmK" + type + signe
        if (!s1.equals(""))
            packet += s1
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_OTHER_MOVE_OK(out: GameClient, type: Char, signe: String, s1: String) {
        var packet = "EmK" + type + signe
        if (!s1.equals(""))
            packet += s1
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_OTHER_MOVE_OK_FM(out: GameClient, type: Char, signe: String, s1: String) {
        var packet = "EMK" + type + signe
        if (!s1.equals(""))
            packet += s1
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_OK(out: GameClient, ok: Boolean, guid: Int) {
        val packet = "EK" + (if (ok) "1" else "0") + guid
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_OK(out: GameClient, ok: Boolean) {
        val str = "EK" + (if (ok) "1" else "0")
        send(out, str)
    }

    @JvmStatic
    fun GAME_SEND_EXCHANGE_VALID(out: GameClient, c: Char) {
        val packet = "EV" + c
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GROUP_INVITATION_ERROR(out: GameClient, s: String) {
        val packet = "PIE" + s
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GROUP_INVITATION(out: GameClient, n1: String, n2: String) {
        val packet = "PIK" + n1 + "|" + n2
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_GROUP_CREATE(out: GameClient, g: Party) {
        val packet = "PCK" + g.getChief().getName()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_PL_PACKET(out: GameClient, g: Party) {
        val packet = "PL" + g.getChief().getId()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_PR_PACKET(out: Player) {
        val packet = "PR"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_PV_PACKET(out: GameClient, s: String) {
        val packet = "PV" + s
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ALL_PM_ADD_PACKET(out: GameClient, g: Party) {
        val packet = StringBuilder()
        packet.append("PM+")
        var first = true
        for (p in g.getPlayers()) {
            if (!first)
                packet.append("|")
            packet.append(p.parseToPM())
            first = false
        }
        send(out, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_PM_ADD_PACKET_TO_GROUP(g: Party, p: Player) {
        val packet = "PM+" + p.parseToPM()
        for (P in g.getPlayers())
            send(P, packet)
    }

    @JvmStatic
    fun GAME_SEND_PM_MOD_PACKET_TO_GROUP(g: Party, p: Player) {
        val packet = "PM~" + p.parseToPM()
        for (P in g.getPlayers())
            send(P, packet)
    }

    @JvmStatic
    fun GAME_SEND_PM_DEL_PACKET_TO_GROUP(party: Party, guid: Int) {
        val packet = "PM-" + guid
        for (P in party.getPlayers())
            send(P, packet)
    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET_TO_GROUP(g: Party, s: String, guid: Int, name: String, msg: String) {
        val packet = "cMK" + s + "|" + guid + "|" + name + "|" + msg + "|"
        for (P in g.getPlayers())
            send(P, packet)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_DETAILS(out: GameClient, fight: Fight?) {
        if (fight == null)
            return
        val packet = StringBuilder()
        packet.append("fD").append(fight.getId()).append("|")
        fight.getFighters(1).stream().filter { f -> !f.isInvocation() }.forEach { f -> packet.append(f.getPacketsName()).append("~").append(f.getLvl()).append(";") }
        packet.append("|")
        fight.getFighters(2).stream().filter { f -> !f.isInvocation() }.forEach { f -> packet.append(f.getPacketsName()).append("~").append(f.getLvl()).append(";") }
        send(out, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_IQ_PACKET(perso: Player, guid: Int, qua: Int) {
        val packet = "IQ" + guid + "|" + qua
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_JN_PACKET(perso: Player, jobID: Int, lvl: Int) {
        val packet = "JN" + jobID + "|" + lvl
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_GDF_PACKET_TO_MAP(map: GameMap, cell: GameCase) {
        val cellID = cell.getId()
        val `object` = cell.getObject()
        val packet = "GDF|" + cellID + ";" + `object`!!.state.toString() + ";" + (if (`object`.isInteractive) "1" else "0")
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_GDF_PACKET_TO_MAP(perso: Player, str: String) {
        val packet = "GDF|" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_GDF_PACKET_TO_FIGHT(player: Player, collection: MutableList<GameCase>) {
        var packet = "GDF|"
        for (cell in collection) {
            if (cell.getObject() == null)
                continue
            if (cell.getObject()!!.template == null)
                continue
            when (cell.getObject()!!.template!!.id) {
                7515, 7511, 7517, 7512, 7513, 7516, 7550, 7518, 7534, 7535, 7533, 7551, 7500, 7536, 7501, 7502, 7503, 7542, 7541, 7504, 7553, 7505, 7506, 7507, 7557, 7554, 7508, 7509, 7552 ->
                    packet += cell.getId().toString() + ";1;0|"
            }
        }
        send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_GA_PACKET_TO_MAP(map: GameMap, gameActionID: String, actionID: Int, s1: String, s2: String) {
        var packet = "GA" + gameActionID + ";" + actionID + ";" + s1
        if (!s2.equals(""))
            packet += ";" + s2
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_EL_BANK_PACKET(perso: Player) {
        val packet = "EL" + perso.parseBankPacket()
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_EL_TRUNK_PACKET(perso: Player, t: Trunk) {
        val packet = "EL" + t.parseToTrunkPacket()
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_JX_PACKET(perso: Player, SMs: ArrayList<JobStat>) {
        val packet = StringBuilder()
        packet.append("JX")
        for (sm in SMs)
            packet.append("|").append(sm.template.id).append(";").append(sm.get_lvl()).append(";").append(sm.getXpString(";")).append(";")
        send(perso, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_JO_PACKET(perso: Player, JobStats: ArrayList<JobStat>) {
        for (SM in JobStats) {
            val packet = "JO" + perso.getJobClientIndex(SM) + "|" + SM.getOptBinValue() + "|" + SM.slotsPublic
            send(perso, packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_JO_PACKET(perso: Player, SM: JobStat) {
        val packet = "JO" + perso.getJobClientIndex(SM) + "|" + SM.getOptBinValue() + "|" + SM.slotsPublic
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_JS_PACKET(perso: Player, SMs: ArrayList<JobStat>) {
        var packet = "JS"
        for (sm in SMs) {
            packet += sm.parseJS()
        }
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_EsK_PACKET(perso: Player, str: String) {
        val packet = "EsK" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FIGHT_SHOW_CASE(PWs: ArrayList<GameClient>, guid: Int, cellID: Int) {
        val packet = "Gf" + guid + "|" + cellID
        for (PW in PWs) {
            send(PW, packet)
        }

    }

    @JvmStatic
    fun ENVIAR_Gf_MOSTRAR_CELDA_EN_PELEA(pelea: Fight, equipos: Int, id: Int, celdaID: Int) {
        val packet = "Gf"+id + "|" + celdaID
        for (fighter in pelea.getFighters(equipos)) {
            if (fighter.hasLeft() || fighter.isMultiman()) {
                continue
            }
            send(fighter.getPlayer(), packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_Ea_PACKET(perso: Player, str: String) {
        val packet = "Ea" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_EA_PACKET(perso: Player, str: String) {
        val packet = "EA" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_Ec_PACKET(perso: Player, str: String) {
        val packet = "Ec" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_Em_PACKET(perso: Player, str: String) {
        val packet = "Em" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_IO_PACKET_TO_MAP(map: GameMap, guid: Int, str: String) {
        val packet = "IO" + guid + "|" + str
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_FRIENDLIST_PACKET(perso: Player) {
        val packet = "FL" + perso.getAccount().parseFriendList()
        send(perso, packet)
        if (perso.getWife() != 0) {
            val packet2 = "FS" + perso.get_wife_friendlist()
            send(perso, packet2)
        }
    }

    @JvmStatic
    fun GAME_SEND_FRIEND_ONLINE(friend: Player, perso: Player) {
        val packet = "Im0143;" + friend.getAccount().pseudo + " (<b><a href='asfunction:onHref,ShowPlayerPopupMenu," + friend.getName() + "'>" + friend.getName() + "</a></b>)"
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FA_PACKET(perso: Player, str: String) {
        val packet = "FA" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FD_PACKET(perso: Player, str: String) {
        val packet = "FD" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_Rp_PACKET(perso: Player, MP: MountPark?) {
        if (MP == null || MP.map == null)
            return

        val packet = StringBuilder("Rp")
                .append(MP.map.id).append("|")
                .append(MP.owner).append(";")
                .append(MP.price).append(";")
                .append(MP.size).append(";")
                .append(MP.maxObject).append(";")
        val guild = MP.guild
        if (guild != null)
            packet.append(guild.name).append(";").append(guild.emblem)
        else
            packet.append(";")
        // Una única instancia de cercado existe por mapa en Demonis 1.43.7.
        packet.append(";0")
        send(perso, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_OS_PACKET(perso: Player, pano: Int) {
        if (`object`.ClassSetBonus.isClassSet(pano)) {
            // Refresca every affected native set after either un equip or un unequip.
            // The authoritative stats above are applied once, never once per class.
            val pieces = `object`.ClassSetBonus.pieces(perso)
            val items = pieces.stream().map { i -> i.getTemplate().getId().toString() }
                    .collect(java.util.stream.Collectors.joining(";"))
            val bonus = `object`.ClassSetBonus.stats(pieces).parseToItemSetStats()
            for (id in 81..92) {
                val setId = id
                val worn = pieces.stream().anyMatch { i -> i.getTemplate().getPanoId() == setId }
                send(perso, if (worn) "OS+" + id + "|" + items + "|" + bonus else "OS-" + id)
            }
            return
        }
        val packet = StringBuilder()
        packet.append("OS")
        var numofprimal = 0
        val num = perso.getNumbEquipedItemOfPanoplie(pano)
        if (num <= 0)
            packet.append("-").append(pano)
        else {
            packet.append("+").append(pano).append("|")
            val IS = World.world.getItemSet(pano)
            if (IS != null) {
                val items = StringBuilder()
                //Para cada objeto de la pano
                for (OT in IS.getItemTemplates()) {
                    //Si el jugador el a equipado
                    if (perso.hasEquiped(OT.getId())) {
                        //Se el añade al paquete
                        if (items.length > 0)
                            items.append(";")
                        items.append(OT.getId())
                        if(perso.getPosItem(OT.getId()) != -1){
                            val test = perso.getObjetByPos(perso.getPosItem(OT.getId()))
                            if(test != null) {
                                if (test.getRarity() == 5) {
                                    numofprimal++
                                }
                            }
                        }
                    }
                }
                if(pano == 166){
                    packet.append(items).append("|")
                    if(numofprimal >= 3){
                        packet.append("80#1#0#0#0d0+1,")
                        if(numofprimal >= 6){
                            packet.append("6f#1#0#0#0d0+1,")
                        }
                    }
                    packet.append(IS.getBonusStatByItemNumb(num).parseToItemSetStats())
                }
                else {
                    packet.append(items).append("|").append(IS.getBonusStatByItemNumb(num).parseToItemSetStats())
                }
            }
        }
        send(perso, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_MOUNT_DESCRIPTION_PACKET(perso: Player, DD: Mount) {
        val packet = "Rd" + DD.parse()
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_Rr_PACKET(perso: Player, str: String) {
        val packet = "Rr" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_ALTER_GM_PACKET(map: GameMap, perso: Player) {
        val packet = "GM|~" + perso.parseToGM()
        for (z in map.getPlayers()) {
            if (perso.get_size() > 0)
                send(z, packet)
            else if (z.getGroupe() != null)
                send(z, packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_Ee_PACKET(perso: Player, c: Char, s: String) {
        val packet = "Ee" + c + s
        send(perso, packet)
    }
    @JvmStatic
    fun GAME_SEND_Ee_PACKET_WAIT(perso: Player, c: Char, s: String) {
        val packet = "Ee" + c + s
        send(perso, packet)
    }
    @JvmStatic
    fun GAME_SEND_cC_PACKET(perso: Player, c: Char, s: String) {
        val packet = "cC" + c + s
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_ADD_NPC_TO_MAP(map: GameMap, npc: Npc) {
        for (z in map.getPlayers()) {
            send(z, "GM|" + npc.parse(false, z))
        }
    }

    @JvmStatic
    fun GAME_SEND_ADD_NPC(player: Player, npc: Npc) {
        send(player, "GM|" + npc.parse(false, player))
    }

    @JvmStatic
    fun GAME_SEND_ADD_PERCO_TO_MAP(map: GameMap) {
        val packet = "GM|" + Collector.parseGM(map)
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_GDO_PACKET_TO_MAP(map: GameMap, c: Char, cell: Int, itm: Int, i: Int) {
        val packet = "GDO" + c + cell + ";" + itm + ";" + i
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_GDO_PACKET(p: Player, c: Char, cell: Int, itm: Int, i: Int) {
        val packet = "GDO" + c + cell + ";" + itm + ";" + i
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_ZC_PACKET(p: Player, a: Int) {
        val packet = "ZC" + a
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_GIP_PACKET(p: Player, a: Int) {
        val packet = "GIP" + a
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_gn_PACKET(p: Player) {
        val packet = "gn"
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_gC_PACKET(p: Player, s: String) {
        val packet = "gC" + s
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_gV_PACKET(p: Player) {
        val packet = "gV"
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_gIM_PACKET(p: Player, g: Guild, c: Char) {
        var packet = "gIM" + c
        when (c) {
            '+' ->
                packet += g.parseMembersToGM()
        }
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_gIB_PACKET(p: Player, infos: String) {
        val packet = "gIB" + infos
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_gIH_PACKET(p: Player, infos: String) {
        val packet = "gIH" + infos
        send(p, packet)
    }

    @JvmStatic
    fun ENVIAR_GM_BORRAR_GM_A_MAPA(gm: GameMap, id: Int) {
        val packet = "GM|-" + id
        for (pj in gm.getPlayers()) {
            send(pj, packet)
        }
    }

    @JvmStatic
    fun GAME_SEND_gS_PACKET(p: Player, gm: GuildMember) {
        send(p, "gS" + gm.guild.name + "|" + gm.guild.emblem.replace(',', '|') + "|" + gm.parseRights())
    }

    @JvmStatic
    fun GAME_SEND_gJ_PACKET(p: Player, str: String) {
        val packet = "gJ" + str
        send(p, packet)
    }

    @JvmStatic
    fun ENVIAR_M145_MENSAJE_PANEL_INFORMACION(perso: Player, str: String) {
        val packet = "M145|" + str.replace("\\n", "\n").replace("\\t", "\t").replace("\\r", "\r")
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_gK_PACKET(p: Player, str: String) {
        val packet = "gK" + str
        send(p, packet)
    }

    @JvmStatic
    fun GAME_SEND_gIG_PACKET(p: Player, g: Guild) {
        val xpMin = World.world.getExpLevel(g.lvl)!!.guilde
        var xpMax: Long = 0
        if (World.world.getExpLevel(g.lvl + 1) == null) {
            xpMax = -1
        } else {
            xpMax = World.world.getExpLevel(g.lvl + 1)!!.guilde.toLong()
        }
        send(p, "gIG" + (if (g.haveTenMembers()) 1 else 0) + "|" + g.lvl + "|" + xpMin + "|" + g.xp + "|" + xpMax + "|" + g.getNoteDate() + "|" + g.getNoteAuthor() + "|" + g.getNote())
    }

    @JvmStatic
    fun GAME_SEND_gII_PACKET(p: Player?, g: Guild?) {
        if (p == null || g == null)
            return
        send(p, "gII" + g.getAnnounceDate() + "|" + g.getAnnounceAuthor() + "|" + g.getAnnounce())
    }
    @JvmStatic
    fun REALM_SEND_MESSAGE(out: GameClient, args: String) {
        val packet = "M" + args
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_WC_PACKET(perso: Player) {
        val packet = "WC" + perso.parseZaapList()
        send(perso.getGameClient(), packet)
    }

    @JvmStatic
    fun GAME_SEND_WV_PACKET(out: Player) {
        val packet = "WV"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ZAAPI_PACKET(perso: Player, list: String) {
        val packet = "Wc" + perso.getCurMap().getId() + "|" + list
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_CLOSE_ZAAPI_PACKET(out: Player) {
        val packet = "Wv"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_WUE_PACKET(out: Player) {
        val packet = "WUE"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EMOTE_LIST(perso: Player, s: String) {
        send(perso, "eL" + s)
    }

    @JvmStatic
    fun GAME_SEND_NO_EMOTE(out: Player) {
        val packet = "eUE"
        send(out, packet)
    }

    @JvmStatic
    fun REALM_SEND_TOO_MANY_PLAYER_ERROR(out: GameClient) {
        val packet = "AlEw"
        send(out, packet)
    }


    @JvmStatic
    fun GAME_SEND_ADD_ENEMY(out: Player, pr: Player) {

        val packet = "iAK" + pr.getAccount().name + ";2;" + pr.getName() + ";36;10;0;100.FL."
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_iAEA_PACKET(out: Player) {

        val packet = "iAEA."
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_ENEMY_LIST(perso: Player) {

        val packet = "iL" + perso.getAccount().parseEnemyList()
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_iD_COMMANDE(perso: Player, str: String) {
        val packet = "iD" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_BWK(perso: Player, str: String) {
        val packet = "BWK" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_KODE(perso: Player, str: String) {
        val packet = "K" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_hOUSE(perso: Player, str: String) {
        val packet = "h" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FORGETSPELL_INTERFACE(sign: Char, perso: Player) {
        val packet = "SF" + sign
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_R_PACKET(perso: Player, str: String) {
        val packet = "R" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_gIF_PACKET(perso: Player, str: String) {
        val packet = "gIF" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_gITM_PACKET(perso: Player, str: String) {
        val packet = "gITM" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_gITp_PACKET(perso: Player, str: String) {
        val packet = "gITp" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_gITP_PACKET(perso: Player, str: String) {
        val packet = "gITP" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_IH_PACKET(perso: Player, str: String) {
        val packet = "IH" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FLAG_PACKET(perso: Player, cible: Player) {
        val packet = "IC" + cible.getCurMap().getX() + "|" + cible.getCurMap().getY()
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_FLAG_PACKET(perso: Player, CurMap: GameMap) {
        val packet = "IC" + CurMap.getX() + "|" + CurMap.getY()
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_DELETE_FLAG_PACKET(perso: Player) {
        val packet = "IC|"
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_gT_PACKET(perso: Player, str: String) {
        val packet = "gT" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_GUILDHOUSE_PACKET(perso: Player) {
        val packet = "gUT"
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_GUILDENCLO_PACKET(perso: Player) {
        val packet = "gUF"
        send(perso, packet)
    }

    /**
     * HDV *
     */
    @JvmStatic
    fun GAME_SEND_EHm_PACKET(out: Player, sign: String, str: String) {
        val packet = "EHm" + sign + str
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EHM_PACKET(out: Player, sign: String, str: String) {
        val packet = "EHM" + sign + str
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EHP_PACKET(out: Player, templateID: Int) {

        val packet = "EHP" + templateID + "|" + World.world.getObjTemplate(templateID)!!.getAvgPrice()
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EHl(out: Player, seller: Hdv?, templateID: Int) {
        if(seller == null) return
        val packet = "EHl" + seller.parseToEHl(templateID)
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EHL_PACKET(out: Player, categ: Int, templates: String) {
        var packet ="EHL" + categ + "|"
        if(!templates.isEmpty())
        {
            packet += templates
        }
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_EHL_PACKET(out: Player, items: String) {
        val packet = "EHL" + items
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_HDVITEM_SELLING(perso: Player, hdvObj: Hdv) {
        var packet = "EL"
        val entries = perso.getAccount().getHdvEntries(hdvObj.hdvId)
        //HdvEntry[] entries = perso.getAccount().getHdvEntries(Math.abs(((Integer) perso.getExchangeAction().value))); //Récupére un tableau de tout les items que le personnage é en vente dans l'HDV oé il est
        var isFirst = true
        for (curEntry in entries) {
            if (curEntry == null)
                break
            if (curEntry.buy)
                continue
            if (!isFirst)
                packet += "|"
            packet += curEntry.parseToEL()
            isFirst = false
        }
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_WEDDING(c: GameMap, action: Int, homme: Int, femme: Int, parlant: Int) {
        val packet = "GA;" + action + ";" + homme + ";" + homme + "," + femme + "," + parlant
        val Homme = World.world.getPlayer(homme)
        send(Homme, packet)
    }

    @JvmStatic
    fun GAME_SEND_PF(perso: Player, str: String) {
        val packet = "PF" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_MERCHANT_LIST(P: Player, mapID: Short) {
        val packet = StringBuilder()
        packet.append("GM|")
        if (World.world.getSeller(P.getCurMap().getId()) == null)
            return
        for (pID in World.world.getSeller(P.getCurMap().getId())!!) {
            if(World.world.getPlayer(pID) != null) {
                if (!World.world.getPlayer(pID)!!.isOnline()
                        && World.world.getPlayer(pID)!!.isShowSeller()) {
                    packet.append("~").append(World.world.getPlayer(pID)!!.parseToMerchant()).append("|")
                }
            }
        }
        if (packet.length < 5)
            return
        send(P, packet.toString())
    }

    @JvmStatic
    fun GAME_SEND_PACKET_TO_FIGHT(fight: Fight, i: Int, packet: String) {
        for (f in fight.getFighters(i)) {
            if (f.hasLeft())
                continue
            if (f.getPlayer() == null || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(fight: Fight, teams: Int, state: Int, cancelBtn: Int, duel: Int, spec: Int, time: Long, type: Int) {
        val packet = StringBuilder()
        packet.append("GJK").append(state).append("|")
        packet.append(cancelBtn).append("|").append(duel).append("|")
        packet.append(spec).append("|").append(time).append("|").append(type)
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft())
                continue
            send(f.getPlayer(), packet.toString())
        }

    }

    @JvmStatic
    fun GAME_SEND_GJK_PACKET(out: Player, state: Int, cancelBtn: Int, duel: Int, spec: Int, time: Long, unknown: Int) {
        send(out, "GJK" + state + "|" + cancelBtn + "|" + duel + "|" + spec + "|" + time + "|" + unknown)
    }

    @JvmStatic
    fun GAME_SEND_cMK_PACKET_INCARNAM_CHAT(perso: Player, suffix: String, guid: Int, name: String, msg: String) {
        val packet = "cMK" + suffix + "|" + guid + "|" + name + "|" + msg
        if (perso.getLevel() > 15 && perso.getGroupe() == null) {
            GAME_SEND_BN(perso)
            return
        }
        for (player in World.world.getOnlinePlayers())
            if (player.getCurMap() != null && player.getCurMap().getSubArea() != null && player.getCurMap().getSubArea()!!.area != null && player.getCurMap().getSubArea()!!.area!!.id == 45)
                send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_Ag_PACKET(out: GameClient, idObjet: Int, codObjet: String) {
        val packet = "Ag1|" + idObjet + "|Cadeau Dofus| ¡Aquí tienes un bonito regalo! " + "¡Un joven aventuriero como tú sabrá sacarle el mejor partido! " + "¡Buena continuación con esto! |DOFUS|" + codObjet
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_MESSAGE_CONSOLE(player: Player, message: String?) {
        // Format 1.43.7 : BAT{type}|{reportFlag}|{commandName}|{message}
        var message = message
        if (message == null) message = ""
        val packet = "BAT2|0||" + message.replace("\r", "").replace("\n", "")
        send(player, packet)
    }

    @JvmStatic
    fun SEND_Ej_LIVRE(pj: Player, str: String) {
        val packet = "Ej" + str
        send(pj, packet)
    }

    @JvmStatic
    fun SEND_EW_METIER_PUBLIC(pj: Player, str: String) {
        val packet = "EW" + str
        send(pj, packet)
    }

    @JvmStatic
    fun SEND_EJ_LIVRE(pj: Player, str: String) {
        val packet = "EJ" + str
        send(pj, packet)
    }

    @JvmStatic
    fun SEND_GDF_PERSO(perso: Player, celda: Int, frame: Int, esInteractivo: Int) {
        val packet = "GDF|" + celda + ";" + frame + ";" + esInteractivo
        send(perso, packet)
    }

    @JvmStatic
    fun SEND_EMK_MOVE_ITEM(out: GameClient, tipoOG: Char, signo: String, s1: String) {
        var packet = "EMK" + tipoOG + signo
        if (!s1.equals(""))
            packet += s1
        send(out, packet)
    }

    @JvmStatic
    fun SEND_OR_DELETE_ITEM(out: GameClient, id: Long) {
        val packet = "OR" + id
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_CHALLENGE_FIGHT(fight: Fight, team: Int, str: String) {
        val packet = StringBuilder()
        packet.append("Gd").append(str)
        for (fighter in fight.getFighters(team)) {
            if (fighter.hasLeft())
                continue
            if (fighter.getPlayer() == null
                    || !fighter.getPlayer()!!.isOnline())
                continue
            send(fighter.getPlayer(), packet.toString())
        }

    }

    @JvmStatic
    fun GAME_SEND_CHALLENGE_PERSO(p: Player, str: String) {
        send(p, "Gd" + str)
    }

    @JvmStatic
    fun GAME_SEND_Im_PACKET_TO_CHALLENGE(fight: Fight, challenge: Int, str: String) {
        val packet = StringBuilder()
        packet.append("Im").append(str)
        for (fighter in fight.getFighters(challenge)) {
            if (fighter.hasLeft())
                continue
            if (fighter.getPlayer() == null
                    || !fighter.getPlayer()!!.isOnline())
                continue
            send(fighter.getPlayer(), packet.toString())
        }

    }

    @JvmStatic
    fun GAME_SEND_Im_PACKET_TO_CHALLENGE_PERSO(player: Player, str: String) {

        send(player, "Im" + str)
    }




    @JvmStatic
    fun GAME_SEND_MESSAGE_SERVER(out: Player, args: String) {
        val packet = "M1" + args
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_WELCOME(perso: Player) {
        send(perso, "TB")
    }

    @JvmStatic
    fun GAME_SEND_Eq_PACKET(Personnage: Player, Prix: Long) {
        send(Personnage, "Eq1|1|" + Prix)
    }

    @JvmStatic
    fun GAME_SEND_INFO_HIGHLIGHT_PACKET(perso: Player, args: String) {
        val packet = "IH" + args
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_GA_CLEAR_PACKET_TO_FIGHT(fight: Fight, teams: Int) {
        val packet = "GA;0"
        for (f in fight.getFighters(teams)) {
            if (f.hasLeft() || f.getPlayer() == null
                    || !f.getPlayer()!!.isOnline())
                continue
            send(f.getPlayer(), packet)
        }

    }

    @JvmStatic
    fun SEND_MESSAGE_DECO(P: Player, MSG_ID: Int, args: String) {
        val packet = "M0" + MSG_ID + "|" + args
        send(P, packet)
    }

    @JvmStatic
    fun SEND_MESSAGE_DECO_ALL(MSG_ID: Int, args: String) {
        val packet = "M0" + MSG_ID + "|" + args
        for (perso in World.world.getOnlinePlayers())
            send(perso, packet)
    }

    @JvmStatic
    fun SEND_gA_PERCEPTEUR(perso: Player, str: String) {
        val packet = "gA" + str
        send(perso, packet)
    }

    @JvmStatic
    fun SEND_Im1223_ALL(str: String) {
        val packet = "Im1223;" + str
        for (perso in World.world.getOnlinePlayers())
            send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_PERCO_INFOS_PACKET(perso: Player, perco: Collector, car: String) {
        send(perso, "gA" + car + perco.getFullName() + "|" + "-1" + "|" + World.world.getMap(perco.map)!!.x + "|" + World.world.getMap(perco.map)!!.y)
    }

    @JvmStatic
    fun SEND_Wp_MENU_Prisme(perso: Player) {
        val packet = "Wp" + perso.parsePrismesList()
        send(perso.getGameClient(), packet)
    }

    @JvmStatic
    fun SEND_Ww_CLOSE_Prisme(out: Player) {
        val packet = "Ww"
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(p: Player?, str: String) {
        val packet = "am" + str
        //Evita los putins de flood en console.
        if (p == null || p.getAccount() == null)
            return
        send(p, packet)
    }

    @JvmStatic
    fun SEND_CB_BONUS_CONQUETE(pj: Player, str: String) {
        val packet = "CB" + str
        send(pj, packet)
    }

    @JvmStatic
    fun SEND_Cb_BALANCE_CONQUETE(pj: Player, str: String) {
        val packet = "Cb" + str
        send(pj, packet)
    }

    @JvmStatic
    fun SEND_GM_PRISME_TO_MAP(out: GameClient, Map: GameMap) {// envia informacion de todos mercantes en 1 Mapa
        val packet = Map.getPrismeGMPacket()
        if (packet === "" || packet.isEmpty())
            return
        send(out, packet)
    }

    @JvmStatic
    fun GAME_SEND_PRISME_TO_MAP(Map: GameMap, Prisme: Prism) {
        val packet = Prisme.getGMPrisme()
        for (z in Map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun SEND_CP_INFO_DEFENSEURS_PRISME(perso: Player, str: String) {
        val packet = "CP" + str
        send(perso, packet)
    }

    @JvmStatic
    fun SEND_Cp_INFO_ATTAQUANT_PRISME(perso: Player, str: String) {
        val packet = "Cp" + str
        send(perso, packet)
    }

    @JvmStatic
    fun SEND_CIV_CLOSE_INFO_CONQUETE(pj: Player) {
        val packet = "CIV"
        send(pj, packet)
    }

    @JvmStatic
    fun SEND_CW_INFO_WORLD_CONQUETE(pj: Player, str: String) {
        val packet = "CW" + str
        send(pj, packet)
    }

    @JvmStatic
    fun SEND_CIJ_INFO_JOIN_PRISME(pj: Player, str: String) {
        val packet = "CIJ" + str
        send(pj, packet)
    }

    @JvmStatic
    fun GAME_SEND_aM_ALIGN_PACKET_TO_AREA(perso: Player, str: String) {
        val packet = "aM" + str
        send(perso, packet)
    }

    @JvmStatic
    fun SEND_GA_ACTION_TO_Map(Map: GameMap, gameActionID: String, actionID: Int, s1: String, s2: String) {
        var packet = "GA" + gameActionID + ";" + actionID + ";" + s1
        if (!s2.equals(""))
            packet += ";" + s2
        for (z in Map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun SEND_CS_SURVIVRE_MESSAGE_PRISME(perso: Player, str: String) {
        val packet = "CS" + str
        send(perso, packet)
    }

    @JvmStatic
    fun SEND_CD_MORT_MESSAGE_PRISME(perso: Player, str: String) {
        val packet = "CD" + str
        send(perso, packet)
    }

    @JvmStatic
    fun SEND_CA_ATTAQUE_MESSAGE_PRISME(perso: Player, str: String) {
        val packet = "CA" + str
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_ACTION_TO_DOOR(map: GameMap, args: Int, open: Boolean) {
        var packet = ""
        if (open)
            packet = "GDF|" + args + ";2"
        else
            packet = "GDF|" + args + ";4"
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_ACTION_TO_DOOR(p: Player, args: Int, open: Boolean) {
        var packet = ""
        if (open)
            packet = "GDF|" + args + ";2"
        else if (!open)
            packet = "GDF|" + args + ";4"
        send(p, packet)
    }

    @JvmStatic
    fun GAME_UPDATE_CELL(map: GameMap, args: String) {
        val packet = "GDC" + args
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_UPDATE_CELL(p: Player, args: String) {
        send(p, "GDC" + args)
    }

    @JvmStatic
    fun GAME_SEND_ACTION_TO_DOOR_FAST(perso: Player, args: Int, open: Boolean) {
        var packet = ""
        if (open)
            packet = "GDF|" + args + ";3"
        else if (!open)
            packet = "GDF|" + args + ";1"
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_UPDATE_CELL_FAST(perso: Player, args: String) {
        val packet = "GDC" + args
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_ACTION_TO_DOOR_PEUR(map: GameMap, open: Boolean) {
        var packet = ""
        if (open)
            packet = "GDF|294;2|309;2|324;2|339;2|323;2|338;2|353;2|337;2|352;2|367;2|336;2|351;2|366;2|381;2|365;2|380;2|395;2|379;2|394;2|409;2"
        else if (!open)
            packet = "GDF|294;4;0|336;4;0|309;4;0|324;4;0|339;4;0|323;4;0|338;4;0|353;4;0|337;4;0|352;4;0|367;4;0|351;4;0|366;4;0|381;4;0|365;4;0|380;4;0|395;4;0|379;4;0|394;4;0|409;4;0"
        for (z in map.getPlayers())
            send(z, packet)
    }

    @JvmStatic
    fun GAME_SEND_ACTION_TO_DOOR_FAST_PEUR(perso: Player, open: Boolean) {
        var packet = ""
        if (open)
            packet = "GDF|294;3|309;3|324;3|339;3|323;3|338;3|353;3|337;3|352;3|367;3|336;3|351;3|366;3|381;3|365;3|380;3|395;3|379;3|394;3|409;3"
        else if (!open) {
            packet = "GDF|294;1;0|336;1;0|309;1;0|324;1;0|339;1;0|323;1;0|338;1;0|353;1;0|337;1;0|352;1;0|367;1;0|351;1;0|366;1;0|381;1;0|365;1;0|380;1;0|395;1;0|379;1;0|394;1;0|409;1;0"
        }
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_ALE_PACKET(out: GameClient, caract: String) {
        val packet = (StringBuilder("AlE")).append(caract).toString()
        send(out, packet)
    }

    @JvmStatic
    fun QuestList(out: GameClient, perso: Player) {
        /*
		 * Explication packet : QL + QuestID ; Finish ? 1 : 0 
		 */
        val packet = "QL" + perso.getQuestGmPacket()
        send(out, packet)
    }

    @JvmStatic
    fun QuestGep(out: GameClient, quest: Quest, perso: Player) {
		/*
		 * Explicación paquete : aQuestId | aObjectifCurrent |
		 * aEtapeId,aFinish;aEtapeId,aFinish... | aPreviousObjectif |
		 * aNextObjectif | aDialogId | aDialogParams
		 */
        // String packet = "QS"+"3|6|289,0;421,0|";//TODO suite ...
        val packet = "QS" + quest.getGmQuestDataPacket(perso)
        //String paquete = "QS181|343|745,0|342|344|3646|"
        send(out, packet)
    }

    @JvmStatic
    fun sendPacketToMap(map: GameMap, packet: String) {
        for (perso in map.getPlayers())
            send(perso, packet)
    }

    @JvmStatic
    fun sendPacketToMapGM(map: GameMap, npc: Npc) {
        for (perso in map.getPlayers())
            send(perso, "GM|" + npc.parse(true, perso))
    }

    @JvmStatic
    fun GAME_SEND_BN_OUT(player: Player, s: String) {
        val packet = "BN" + s
        send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_AC_CHANGE_CLASSE(player: Player, Classe: Int) {
        val packet = "AC" + Classe
        send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_SL_LISTE_SORTS(player: Player) {
        val packet = "SL" + player.stringListeSorts()
        send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_SL_LISTE_SORTS_TO_LEADER(player: Player, leader: Player) {
        val packet = "SL" + player.stringListeSorts()
        send(leader, packet)
    }

    @JvmStatic
    fun ENVIAR_AI_CAMBIAR_ID(perso: Player, id: Int) {
        val packet = "AI"+ id
        send(perso, packet)
    }

    @JvmStatic
    fun GAME_SEND_GM_REFRESH_PL_TO_MAP(curMap: GameMap, player: Player) {
        val packet = "GM|~" + player.parseToGM()
        for (p in curMap.getPlayers()) {
            if (p.getFight() == null) {
                send(p, packet)
            }
        }
    }

    @JvmStatic
    fun GAME_SEND_GM_REFRESH_FIGHTER_IN_FIGHT(fight: Fight, luchador: Fighter) {
        val packet = "GM|~" + luchador.getPlayer()!!.parseToGM()
        for (luchadore in fight.getTeam(3).values) {
            send(luchadore.getPlayer(), packet)
        }
    }

    @JvmStatic
    fun ENVIAR_GM_LUCHADORES_A_PERSO2(map: GameMap?, fighter: Fighter) {
        if(map == null) {
            return
        }
        val packet = map.getFighterGMPacket(fighter)
        if (packet.isEmpty()) {
            return
        }

        send(fighter.getPlayer(), packet)
    }

    @JvmStatic
    fun GAME_SEND_bV_CLOSE_PANEL(player: Player) {
        val packet = "bV"
        send(player, packet)
    }

    @JvmStatic
    fun ENVIAR_AAE_ERROR_CREAR_PJ(player: Player, letra: String) {
        val packet = "AAE"+ letra
        send(player, packet)
    }

    @JvmStatic
    fun ENVIAR_bn_CAMBIAR_NOMBRE_CONFIRMADO(player: Player, nombre: String) {
        val packet = "bn"+nombre
        send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_EHl(player: Player, str: String) {
        val packet = "EHl" + str
        send(player, packet)
    }

    @JvmStatic
    fun GAME_SEND_SL_LISTE_FROM_INVO(invoc: Fighter, leader: Player) {
        val packet = "SL" + invoc.getPlayer()!!.stringListeSorts()
        send(leader, packet)
        var p = StringBuilder()
        if (invoc.launchedSpell != null) {
            if (invoc.launchedSpell.size.toLong() > 0) {
                for (launchedSpell in invoc.launchedSpell) {
                    if (launchedSpell.cooldown > 0) {
                        p.append("SLA").append(invoc.id).append(",").append(launchedSpell.spellId).append(",").append(invoc.cell!!.id).append(",").append(launchedSpell.cooldown)
                        send(leader, p.toString())
                        p = StringBuilder()
                    }
                }
            }
        }
    }

    @JvmStatic
    fun GAME_SEND_SL_LISTE(leader: Fighter) {
        val packet = "SL" + leader.player!!.stringListeSorts()
        send(leader.player, packet)
        var p = StringBuilder()
        if (leader.launchedSpell != null) {
            if (leader.launchedSpell.size.toLong() > 0) {
                for (launchedSpell in leader.launchedSpell) {
                    if (launchedSpell.cooldown > 0) {
                        p.append("SLA").append(leader.id).append(",").append(launchedSpell.spellId).append(",").append(leader.cell!!.id).append(",").append(launchedSpell.cooldown)
                        send(leader.player, p.toString())
                        p = StringBuilder()
                    }
                }
            }
        }
    }

    @JvmStatic
    fun GAME_SEND_Aa_TURN_LIDER(leader: Player, player: Player) {
        val packet = "Aa" + player.getId()
        send(leader, packet)
    }

    @JvmStatic
    fun ENVIAR_AB_PERSONAJE_A_LIDER(player: Player, leader: Player) {
        var packet = "AB" + player.getId() + "|" + player.getName() + "|" + player.getLevel() + "|" + player.getClasse() + "|" + player.getSexe() + "|" + player.getGfxId() + "|"
        if (player.getColor1() == -1) {
            packet += "-1|"
        }
        else {
            packet += Integer.toHexString(player.getColor1()) + "|"
        }
        if (player.getColor2() == -1) {
            packet += "-1|"
        }
        else {
            packet += Integer.toHexString(player.getColor2()) + "|"
        }
        if (player.getColor3() == -1) {
            packet += "-1|"
        }
        else {
            packet += Integer.toHexString(player.getColor3()) + "|"
        }
        packet += player.parseItemToASK()
        send(leader, packet)
    }

    @JvmStatic
    fun SEND_AB_LEADER_OPTI(player: Player, leader: Player) {
        var packet = "AB" + player.getId() + "|" + player.getName() + "|" + player.getLevel() + "|" + player.getClasse() + "|" + player.getSexe() + "|" + player.getGfxId() + "|"
        if (player.getColor1() == -1) {
            packet += "-1|"
        }
        else {
            packet += Integer.toHexString(player.getColor1()) + "|"
        }
        if (player.getColor2() == -1) {
            packet += "-1|"
        }
        else {
            packet += Integer.toHexString(player.getColor2()) + "|"
        }
        if (player.getColor3() == -1) {
            packet += "-1|"
        }
        else {
            packet += Integer.toHexString(player.getColor3()) + "|"
        }
        packet += player.parseItemEquippedToASK()
        send(leader, packet)
    }

    @JvmStatic
    fun GAME_SEND_ITEM_CLASSE_ON_LEADER(player: Player, leader: Player) {
        val equipedObject = player.getEquippedObjects()
        for (item in equipedObject)
        {
            val panoId = item.getTemplate().getPanoId()
            val template = item.getTemplate()
            val position = item.getPosition()
            if( ((panoId >= 81 && panoId <= 92 && position != Constant.ITEM_POS_NO_EQUIPED) && !Constant.isInGladiatorDonjon(player.getCurMap().getId().toInt())) || Constant.isToniquePos(position)) {
                val stats = template.getStrTemplate().javaSplit(",")
                for (stat in stats) {

                    val split = stat.javaSplit("#")
                    var effect = 0
                    try {
                        effect = Integer.parseInt(split[0], 16)
                    }
                    catch (e: Exception)
                    {
                        //e.printStackTrace()
                        continue
                    }
                    if(EffectConstant.IS_SPELL_BOOST_EFFECT(effect)) {
                        val spell = Integer.parseInt(split[1], 16)
                        var value = Integer.parseInt(split[3], 16)
                        if (effect == 289 || effect == 282 || effect == 288)
                            value = 1
                        SEND_SB_SPELL_BOOST(leader, effect.toString() + ";" + spell + ";" + value)
                    }

                }
            }
        }
    }

    @JvmStatic
    fun GAME_SEND_XC_PACKET(current: Fighter, master: Player) {
        val nbInvoc = current.nbrInvoc
        val nbInvocMax = current.getPlayer()!!.getTotalStats().getEffect(EffectConstant.STATS_CREATURE)
        var packet = "XC" + nbInvoc + "," + nbInvocMax + "|"
        var listAllie = current.getFight()!!.getFighters(current.getTeam2())
        for (entry in current.getFight()!!.getTeam(current.getTeam2()).entries) {
            val invoc = entry.value
            if((invoc.isMob() || invoc.isControllable()) &&  invoc.getInvocator() == current)
            {
                packet += invoc.id.toString() + ";"
            }
        }
        send(master, packet)
    }

    @JvmStatic
    fun GAME_SEND_SERVER_HOUR(out: GameClient) {
        val packet = GameServer.getServerTime()
        send(out, packet)
    }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

