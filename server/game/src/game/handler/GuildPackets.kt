package game.handler

import `object`.entity.SoulStone
import client.Player
import common.Formulas
import common.SocketManager
import database.Database
import entity.Collector
import game.GameClient
import game.GameServer
import game.world.World
import guild.Guild
import guild.GuildMember
import java.util.*
import kernel.Constant
import org.slf4j.LoggerFactory
import client.modifAlignement
import client.isInAreaNotSubscribe
import client.teleport
import client.boostSpell
import client.hasItemTemplate
import client.removeByTemplateID

private val log = LoggerFactory.getLogger("game.handler.GuildPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class GuildPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Game Paquete **/
    /**
     * Gremio Paquete *
     */
    fun parseGuildPacket(packet: String) {
        when (packet[1]) {
            'B' -> {
                boostCaracteristique(packet)
            }
            'b' -> {
                boostSpellGuild(packet)
            }
            'C' -> {
                createGuild(packet)
            }
            'f' -> {
                teleportToGuildFarm(packet.substring(2))
            }
            'F' -> {
                removeTaxCollector(packet.substring(2))
            }
            'E' -> {
                editGuildText(packet.substring(2))
            }
            'h' -> {
                teleportToGuildHouse(packet.substring(2))
            }
            'H' -> {
                placeTaxCollector()
            }
            'I' -> {
                getInfos(packet[2])
            }
            'J' -> {
                invitationGuild(packet.substring(2))
            }
            'K' -> {
                banToGuild(packet.substring(2))
            }
            'P' -> {
                changeMemberProfil(packet.substring(2))
            }
            'T' -> {
                joinOrLeaveTaxCollector(packet.substring(2))
            }
            'V' -> {
                leavePanelGuildCreate()
            }
        }
    }

    private fun boostCaracteristique(packet: String) {
        val player = this.player ?: return
        if (player.getGuild() == null)
            return
        val G = player.getGuild()
        if (!player.getGuildMember()!!.canDo(Constant.G_BOOST))
            return
        when (packet[2]) {
            'p' -> {
                if (G!!.capital < 1)
                    return
                if (G.getStats(176) >= 500)
                    return
                G.capital = G.capital - 1
                G.upgradeStats(176, 1)
            }
            'x' -> {
                if (G!!.capital < 1)
                    return
                if (G.getStats(124) >= 400)
                    return
                G.capital = G.capital - 1
                G.upgradeStats(124, 1)
            }
            'o' -> {
                if (G!!.capital < 1)
                    return
                if (G.getStats(158) >= 5000)
                    return
                G.capital = G.capital - 1
                G.upgradeStats(158, 20)
            }
            'k' -> {
                if (G!!.capital < 10)
                    return
                if (G.nbCollectors >= 50)
                    return
                G.capital = G.capital - 10
                G.nbCollectors = G.nbCollectors + 1
            }
        }
        Database.getStatics().guildData.update((G)!!)
        SocketManager.GAME_SEND_gIB_PACKET(player, player.getGuild()!!.parseCollectorToGuild())
    }

    private fun boostSpellGuild(packet: String) {
        val player = this.player ?: return
        if (player.getGuild() == null)
            return
        val G2 = player.getGuild()
        if (!player.getGuildMember()!!.canDo(Constant.G_BOOST))
            return
        val spellID = (packet.substring(2)).toInt()
        if (G2!!.spells.containsKey(spellID)) {
            if (G2.capital < 5)
                return
            G2.capital = G2.capital - 5
            G2.boostSpell(spellID)
            Database.getStatics().guildData.update(G2)
            SocketManager.GAME_SEND_gIB_PACKET(player, player.getGuild()!!.parseCollectorToGuild())
        } else {
            GameServer.a("El gremio no tiene el hechizo "+ spellID)
        }
    }

    private fun createGuild(packet: String) {
        val player = this.player ?: return
        if (this.player == null)
            return
        if (player.getGuild() != null || player.getGuildMember() != null) {
            SocketManager.GAME_SEND_gC_PACKET(player, "Ea")
            return
        }
        if (player.getFight() != null || player.isAway())
            return
        try {
            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            //base 10 => 36
            val bgID = java.lang.Integer.toString((infos[0]).toInt(), 36)
            val bgCol = java.lang.Integer.toString((infos[1]).toInt(), 36)
            val embID = java.lang.Integer.toString((infos[2]).toInt(), 36)
            val embCol = java.lang.Integer.toString((infos[3]).toInt(), 36)
            val name = infos[4]
            if (World.world.guildNameIsUsed(name)) {
                SocketManager.GAME_SEND_gC_PACKET(player, "Ean")
                return
            }

            //Validación del nombre de la gremio
            val tempName = name.lowercase()
            var isValid = true
            //V?rifie primero si él contiene de termes d?acaba
            if (tempName.length > 20 || tempName.contains("mj") || tempName.contains("modo") || tempName.contains("fuck") || tempName.contains("admin")) {
                isValid = false
            }
            //Si el nombre pasada el prueba, se v?rifie que los caract?re entr? su correcto.
            if (isValid) {
                var tiretCount = 0
                for (curLetter in tempName.toCharArray()) {
                    if (!((curLetter >= 'a' && curLetter <= 'z') || curLetter >= 'A' && curLetter <= 'Z' || curLetter == '-')) {
                        if(curLetter == '\'') continue
                        isValid = false
                        break
                    }
                    if (curLetter == '-') {
                        if (tiretCount >= 2) {
                            isValid = false
                            break
                        } else {
                            tiretCount++
                        }
                    }
                    if (curLetter == ' ') {
                        if (tiretCount >= 2) {
                            isValid = false
                            break
                        } else {
                            tiretCount++
                        }
                    }
                }
            }
            //Si el nombre es inválido
            if (!isValid) {
                SocketManager.GAME_SEND_gC_PACKET(player, "Ean")
                return
            }
            //FIN de la validación
            val emblem = bgID + "," + bgCol + "," + embID + "," + embCol //9,6o5nc,2c,0;
            if (World.world.guildEmblemIsUsed(emblem)) {
                SocketManager.GAME_SEND_gC_PACKET(player, "Eae")
                return
            }
            if (player.getCurMap().getId().toInt() == 2196)//Templo de cr?ation de gremio
            {
                if (!player.hasItemTemplate(1575, 1))//Guildalogemme
                {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14")
                    return
                }
                player.removeByTemplateID(1575, 1)
            }
            val G = Guild(name, emblem)
            val gm = G.addNewMember(player)
            gm.setAllRights(1, (0).toByte(), 1, player) //1 => Meneur (Todos derechos)
            player.setGuildMember(gm) //Se ajthise el meneur
            World.world.addGuild(G, true)
            Database.getDynamics().guildMemberData.update(player)
            //Paquetes
            SocketManager.GAME_SEND_gS_PACKET(player, gm)
            SocketManager.GAME_SEND_gC_PACKET(player, "K")
            SocketManager.GAME_SEND_gV_PACKET(player)
        } catch (e: Exception) {
            log.error("Error en createGuild", e)
        }
    }

    private fun teleportToGuildFarm(packet: String){
        val player = this.player ?: return
        if (player.getGuild() == null) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1135")
            return
        }
        if (player.getFight() != null || player.isAway())
            return
        val MapID = (packet).toShort()
        val MP = (World.world.getMap(MapID)!!.getMountPark())!!
        if (MP.guild!!.id != player.getGuild()!!.id) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1135")
            return
        }
        val CellID = (World.world.getEncloCellIdByMapId(MapID))
        if (player.hasItemTemplate(9035, 1)) {
            SocketManager.GAME_SEND_Im_PACKET(player, "022;1~9035")
            player.removeByTemplateID(9035, 1)
            player.teleport(MapID, CellID)
        } else {
            SocketManager.GAME_SEND_Im_PACKET(player, "1159")
        }
    }

    private fun removeTaxCollector(packet: String) {
        val player = this.player ?: return
        if (player.getGuild() == null || player.getFight() != null || player.isAway())
            return
        if (!player.getGuildMember()!!.canDo(Constant.G_POSPERCO))
            return //Se puede el quitar si se a el derecho de el colocar
        val idCollector = (packet).toInt()
        val collector = World.world.getCollector(idCollector)
        if (collector == null || collector.inFight > 0)
            return
        collector.reloadTimer()
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), (idCollector).toLong())
        Database.getDynamics().collectorData.delete(collector.id)
        collector.delCollector(collector.id)
        for (z in player.getGuild()!!.getPlayers()) {
            if (z.isOnline()) {
                SocketManager.GAME_SEND_gITM_PACKET(z, entity.Collector.parseToGuild(z.getGuild()!!.id))
                var str = ""
                str += "R" + collector.getFullName() + "|"
                str +=(collector.map).toString()+ "|"
                str +=(World.world.getMap(collector.map)!!.getX()).toString()+ "|" + World.world.getMap(collector.map)!!.getY() + "|" + player.getName()
                SocketManager.GAME_SEND_gT_PACKET(z, str)
            }
        }
    }

    private fun teleportToGuildHouse(packet: String){
        val player = this.player ?: return
        if (player.getGuild() == null) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1135")
            return
        }

        if (player.getFight() != null || player.isAway())
            return
        val HouseID = (packet).toInt()
        val h = World.world.getHouses().get(HouseID)
        if (h == null)
            return
        if (player.getGuild()!!.id != h.guildId) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1135")
            return
        }
        if (!h.canDo(Constant.H_GTELE)) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1136")
            return
        }
        if (player.hasItemTemplate(8883, 1)) {
            SocketManager.GAME_SEND_Im_PACKET(player, "022;1~8883")
            player.removeByTemplateID(8883, 1)
            player.teleport((h.houseMapId).toShort(), h.houseCellId)
        } else {
            SocketManager.GAME_SEND_Im_PACKET(player, "1137")
        }
    }

    private fun placeTaxCollector() {
        val player = this.player!!
        val guild = player.getGuild()
        val map = player.getCurMap()
        if (guild == null || player.getFight() != null || player.isAway() || !player.getGuildMember()!!.canDo(Constant.G_POSPERCO) || !guild.haveTenMembers())
            return
        if (player.isInAreaNotSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
            return
        }
        if(player.getCurMap().isArena() || player.getCurMap().mapNoCollector())
        {
            SocketManager.GAME_SEND_Im_PACKET(player, "113")
            return
        }

        val price = ((1000).toShort() + 10 * guild.lvl) //Cálculo del precio del Recaudador

        if (player.getKamas() < price) {//Kamas insuficientes
            SocketManager.GAME_SEND_Im_PACKET(player, "182")
            return
        }
        if (Collector.getCollectorByGuildId((map.getId()).toInt()) > 0) {//El mapa poss?de un Recaudador
            SocketManager.GAME_SEND_Im_PACKET(player, "1168;1")
            return
        }
        if (map.getPlaces().length < 5 || SoulStone.isInArenaMap((map.getId()).toInt()) || map.mapNoCollector()) {//El mapa  poss?de no de "posiciones"
            SocketManager.GAME_SEND_Im_PACKET(player, "113")
            return
        }

        if (Collector.countCollectorGuild(guild.id) >= guild.nbCollectors)
            return

        if (guild.delayCollectors.get(map.getId()) != null) {
            val time = guild.delayCollectors.get(map.getId())
            // TODO : Si jamais on veut repasse en valeur offi : (10 * guild.lvl) * 60) * 1000) pour le moment c'est un nombre de minute = au lvl de la guilde
            if ((System.currentTimeMillis() - (time)!!) < (((1 * guild.lvl) * 60) * 1000)) {
                player.send("Im1167;" + ((((((1 * guild.lvl) * 60) * 1000) - (System.currentTimeMillis() - (time))) / 1000) / 60))
                return
            }
            guild.delayCollectors.remove(map.getId())
        }

        if(map.getSubArea() != null) {
            val quit = byteArrayOf(0)
            World.world.getCollectors().values.stream().filter { collector -> collector != null && collector.guildId == guild.id }.forEach { collector -> 
                val curMap = World.world.getMap(collector.map)
                if (curMap!!.getSubArea() != null && curMap.getSubArea()!!.id == map.getSubArea()!!.id) {
                    this.player!!.send("Im1168;1")
                    quit[0] = 1
                }
             }
            if(quit[0].toInt() == 1) return
        }

        guild.delayCollectors.put(map.getId(), System.currentTimeMillis())
        player.setKamas(player.getKamas() - price)
        if (player.getKamas() <= 0)
            player.setKamas(0)
        val n1 = (Formulas.getRandomValue(1, 129)).toShort()
        val n2 = (Formulas.getRandomValue(1, 227)).toShort()
        val id = Database.getDynamics().collectorData.getId()
        val collector = Collector(id, map.getId(), player.getCurCell()!!.getId(), (3).toByte(), guild.id, n1, n2, this.player, System.currentTimeMillis(), "", 0, 0)
        World.world.addCollector(collector)
        SocketManager.GAME_SEND_ADD_PERCO_TO_MAP(map)
        SocketManager.GAME_SEND_STATS_PACKET(player)
        Database.getDynamics().collectorData.add(id, (map.getId()).toInt(), guild.id, player.getId(), System.currentTimeMillis(), player.getCurCell()!!.getId(), 3, n1, n2)
        for (player in guild.getPlayers()) {
            if (player != null && player.isOnline()) {
                SocketManager.GAME_SEND_gITM_PACKET(player, entity.Collector.parseToGuild(player.getGuild()!!.id))
                var str = ""
                str += "S" + collector.getFullName() + "|"
                str +=(collector.map).toString()+ "|"
                str +=(World.world.getMap(collector.map)!!.getX()).toString()+ "|" + World.world.getMap(collector.map)!!.getY() + "|" + this.player!!.getName()
                SocketManager.GAME_SEND_gT_PACKET(player, str)
            }
        }
    }

    private fun editGuildText(packet: String) {
        val player = this.player ?: return
        val guild = player.getGuild()
        val member = player.getGuildMember()
        if (guild == null || member == null || packet == null || packet.length < 1)
            return

        val type = packet[0]
        var text = if (packet.length > 1) packet.substring(1) else ""
        text = text.replace('\u0000', ' ').replace('|', ' ').trim()
        if (text.length > 2048)
            text = text.substring(0, 2048)
        val now = System.currentTimeMillis()
        if (type == 'N') {
            if (!member.canDo(Constant.G_EDIT_NOTES))
                return
            guild.setNote(text, player.getName(), now)
        } else if (type == 'I') {
            if (!member.canDo(Constant.G_EDIT_INFOS))
                return
            guild.setAnnounce(text, player.getName(), now)
        } else {
            return
        }

        Database.getStatics().guildData.update(guild)
        for (guildPlayer in guild.getPlayers()) {
            if (guildPlayer == null || !guildPlayer.isOnline())
                continue
            SocketManager.GAME_SEND_gIG_PACKET(guildPlayer, guild)
            if (type == 'I')
                SocketManager.GAME_SEND_gII_PACKET(guildPlayer, guild)
        }
    }

    private fun getInfos(c: Char) {
        try {
            when (c) {
                'B' -> {
                    val player = this.player!!
                    SocketManager.GAME_SEND_gIB_PACKET(player, player.getGuild()!!.parseCollectorToGuild())
                }
                'F' -> {
                    val player = this.player!!
                    SocketManager.GAME_SEND_gIF_PACKET(player, World.world.parseMPtoGuild(player.getGuild()!!.id))
                }
                'G' -> {
                    val player = this.player!!
                    SocketManager.GAME_SEND_gIG_PACKET(player, (player.getGuild())!!)
                }
                'H' -> {
                    val player = this.player!!
                    SocketManager.GAME_SEND_gIH_PACKET(player, World.world.getHouseManager().parseHouseToGuild(player))
                }
                'I' -> {
                    val player = this.player!!
                    SocketManager.GAME_SEND_gII_PACKET(player, (player.getGuild())!!)
                }
                'M' -> {
                    val player = this.player!!
                    SocketManager.GAME_SEND_gIM_PACKET(player, (player.getGuild())!!, '+')
                }
                'T' -> {
                    val player = this.player!!
                    SocketManager.GAME_SEND_gITM_PACKET(player, Collector.parseToGuild(player.getGuild()!!.id))
                    Collector.parseAttaque(player, player.getGuild()!!.id)
                    Collector.parseDefense(player, player.getGuild()!!.id)
                }
            }
        }
        catch (e: Exception){
            log.info("{}", e.message)
            log.error("Error en getInfos", e)
            return
        }
    }

    private fun invitationGuild(packet: String) {
        when (packet[0]) {
            'R' -> {
                val P: Player? = World.world.getPlayerByName(packet.substring(1))
                if (P == null || P.getId() == this.player!!.getId() || this.player!!.getGuild() == null) {
                    SocketManager.GAME_SEND_gJ_PACKET((this.player)!!, "Eu")
                    return
                }
                if (!P.isOnline()) {
                    SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "Eu")
                    return
                }
                if (P.isAway()) {
                    SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "Eo")
                    return
                }
                if (P.getGuild() != null) {
                    SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "Ea")
                    return
                }
                val player = this.player!!
                if (!player.getGuildMember()!!.canDo(Constant.G_INVITE)) {
                    SocketManager.GAME_SEND_gJ_PACKET(player, "Ed")
                    return
                }
                if ((player.getGuild()!!.getPlayers().size) >= (40 + player.getGuild()!!.lvl))//Límite miembros máx
                {
                    SocketManager.GAME_SEND_Im_PACKET(player, "155;" + (40 + player.getGuild()!!.lvl))
                    return
                }
                player.setInvitation(P.getId())
                P.setInvitation(player.getId())
                SocketManager.GAME_SEND_gJ_PACKET(player, "R" + packet.substring(1))
                SocketManager.GAME_SEND_gJ_PACKET(P, "r" + player.getId() + "|" + player.getName() + "|" + player.getGuild()!!.name)
            }
            'E' -> {
                if (packet.substring(1).equals((this.player!!.getInvitation()).toString()+ "", ignoreCase = true)) {
                    val p = World.world.getPlayer(this.player!!.getInvitation())
                    if (p == null)
                        return //No cens? llegar
                    SocketManager.GAME_SEND_gJ_PACKET(p, "Ec")
                }
            }
            'K' -> {
                if (packet.substring(1).equals((this.player!!.getInvitation()).toString()+ "", ignoreCase = true)) {
                    val p = World.world.getPlayer(this.player!!.getInvitation())
                    if (p == null)
                        return //Pas cens? arriver!!
                    val G = p.getGuild()
                    val GM = G!!.addNewMember(this.player!!)
                    Database.getDynamics().guildMemberData.update(this.player!!)
                    val player = this.player!!
                    player.setGuildMember(GM)
                    player.setInvitation(-1)
                    p.setInvitation(-1)
                    if (G.id == 1)
                        player.modifAlignement(3)
                    //Packet!!
                    SocketManager.GAME_SEND_gJ_PACKET(p, "Ka" + player.getName())
                    SocketManager.GAME_SEND_gS_PACKET(player, GM)
                    SocketManager.GAME_SEND_gJ_PACKET(player, "Kj")
                }
            }
        }
    }

    private fun banToGuild(name: String) {
        val player = this.player ?: return
        if (player.getGuild() == null)
            return
        val P = World.world.getPlayerByName(name)
        var guid = -1
        var guildId = -1
        var toRemGuild: Guild? = null
        var toRemMember: GuildMember? = null
        if (P == null) {
            val infos = Database.getDynamics().guildMemberData.isPersoInGuild(name)
            guid = infos[0]
            guildId = infos[1]
            if (guildId < 0 || guid < 0)
                return
            toRemGuild = World.world.getGuild(guildId)
            toRemMember = toRemGuild.getMember(guid)
        } else {
            toRemGuild = P.getGuild()
            if (toRemGuild == null)//La guilde du this!!.playernnage n'est pas charger ?
            {
                toRemGuild = World.world.getGuild(player.getGuild()!!.id) //On prend la guilde du this.player qui l'?jecte
            }
            toRemMember = toRemGuild.getMember(P.getId())
            if (toRemMember == null)
                return //Si el miembro no es en la gremio.
            if (toRemMember.guild.id != player.getGuild()!!.id)
                return //Si gremio diff?rente
        }
        //si pas la meme guilde!!
        if (toRemGuild.id != player.getGuild()!!.id) {
            SocketManager.GAME_SEND_gK_PACKET(player, "Ea")
            return
        }
        //S'il n'a pas le droit de kick, et que!! ce n'est pas lui m?me la cible
        if (!player.getGuildMember()!!.canDo(Constant.G_BAN) && player.getGuildMember()!!.getPlayerId() != toRemMember!!.getPlayerId()) {
            SocketManager.GAME_SEND_gK_PACKET(this.player!!, "Ed")
            return
        }
        //Si diff?rent : Expulsa
        if (player.getGuildMember()!!.getPlayerId() != toRemMember!!.getPlayerId()) {
            if (toRemMember.rank == 1) //Si quiere expulsar el meneur
                return

            toRemGuild.removeMember(toRemMember.player)
            if (P != null)
                P.setGuildMember(null)
            if (toRemGuild.id == 1)
                toRemMember.player.modifAlignement(0)
            SocketManager.GAME_SEND_gK_PACKET(player, "K" + player.getName() + "|" + name)
            if (P != null)
                SocketManager.GAME_SEND_gK_PACKET(P, "K" + player.getName())
        } else
        //si salir
        {
            val G = player.getGuild()!!
            if ((player.getGuildMember()!!.rank)== 1 && G.getPlayers().size > 1) //Si el meneur quiere salir la gremio pero que queda de otro jugadores
            {
                SocketManager.GAME_SEND_MESSAGE(player, "¡Debes poner otro líder para poder abandonar el gremio!")
                return
            }
            G.removeMember(player)
            player.setGuildMember(null)
            if (G.id == 1)
                player.modifAlignement(0)
            //S'il n'y a plus this!!.playernne
            if (G.getPlayers().isEmpty())
                World.world.removeGuild(G.id)
            SocketManager.GAME_SEND_gK_PACKET(player, "K" + name + "|" + name)
        }
    }

    private fun changeMemberProfil(packet: String) {
        val player = this.player ?: return
        if (player.getGuild() == null)
            return //Si le this.playernnage envoyeur n'a m?me pas de guilde

        val infos = java.util.regex.Pattern.compile("\\|").split(packet)
        val guid = (infos[0]).toInt() // ID del personaje
        val rank = (infos[1]).toInt() // Rango de gremio a poner
        val xpGive = (infos[2]).toByte() // % de xp
        val right = (infos[3]).toInt() // Los derechos

        var canDo = false
        val p = World.world.getPlayer(guid) //Busca el personaje a que el se cambio los derechos en la memoria

        val lanceur = player.getGuildMember()
        //Recuperación del personaje a cambiar, y verification de algunos condiciones de base
        if (p == null) // Si el jugador no existe no se hace nada
            return

        if (p.getGuild() == null) { // Si el jugador no ha de gremio
            SocketManager.GAME_SEND_gK_PACKET(player, "Ea")
            return
        }
        val toChange = p.getGuildMember()
        if (player.getGuild()!!.id != p.getGuild()!!.id) //Si ellos no su de la mismo gremio
        {
            SocketManager.GAME_SEND_gK_PACKET(player, "Ea")
            return
        }

        if (lanceur!!.rank == 1) //Si es el meneur
        {
            if (rank == 1 && toChange != lanceur) //Si il met!! un autre membre "Meneur"
            {
                lanceur.setAllRights(2, (-1).toByte(), 29694, player) //Pone el meneur "Brazo derecho"
            }
            canDo = true
        }
        else  //Si no, es un miembro normal
        {
            if(toChange!!.rank == 1){
                canDo= false // El gars no es meneur y quiere poner algún un meneur ? Él es fou
            }
            else{
                // Entonces la se va verificación este que se cambio y si se puede el hacer
                if(toChange.rank != rank && lanceur.canDo(Constant.G_RANK)) {
                    canDo = true
                }

                // Entonces la se va verificación este que se cambio y si se puede el hacer
                if(toChange.rights != right && lanceur.canDo(Constant.G_RIGHT)) {
                    canDo= true
                }

                // Entonces la se va verificación este que se cambio y si se puede el hacer
                if(toChange != lanceur) {
                    if (toChange.getXpGive() != xpGive.toInt() && lanceur.canDo(Constant.G_ALLXP)) {
                        canDo = true
                    }
                }
                else{
                    if (toChange.getXpGive() != xpGive.toInt() && lanceur.canDo(Constant.G_HISXP)) {
                        canDo = true
                    }
                }
            }
        }

        if(canDo) {
            toChange!!.setAllRights(rank, xpGive, right, p)
            SocketManager.GAME_SEND_gS_PACKET(player, player.getGuildMember()!!)
            if (p != null && p.getId() != player.getId())
                SocketManager.GAME_SEND_gS_PACKET(p, p.getGuildMember()!!)
        }
        else{
            player.sendMessage("No tienes los derechos necesarios para realizar esta acción")
            return
        }
    }

    private fun joinOrLeaveTaxCollector(packet: String) {
        // El Java pasa el id a base 36 y lo vuelve a leer en decimal (`GameClient.java:8308-8310`):
        // con los ids reales (desde -50, `CollectorData.getId`) falla y nadie puede defender. Se lee
        // el id en decimal y se ignora el `|<defensor>` que añade el Flash (sprint 49 del cliente).
        val id = packet.substring(1).substringBefore('|').toIntOrNull() ?: return

        val collector = World.world.getCollector(id)
        val player = this.player!!
        var fail = player.isDead().toInt() == 1 || collector == null || collector.inFight <= 0
        if(collector != null) {
            when (packet[0]) {
                'J' -> {
                    fail = collector.addDefenseFight(player)
                    if(fail) {
                        World.world.getGuild(collector.guildId).getPlayers().stream().filter { player -> player != null && player.isOnline() }.forEach { player -> 
                            Collector.parseDefense(player, collector.guildId) }
                    }
                }
                'V' -> {
                    fail = collector.delDefenseFight(player)
                    if(fail) {
                        // El Java manda el id de quien recibe, no el de quien se va (`GameClient.java:8330-8331`).
                        World.world.getGuild(collector.guildId).getPlayers().stream().filter { member -> member != null && member.isOnline() }.forEach { member ->
                            member!!.send("gITP-" + collector.id + "|" + java.lang.Integer.toString(player.getId(), 36)) }
                    }
                }
            }
        }
        if (!fail) {
            SocketManager.GAME_SEND_BN(player)
        }
    }

    private fun leavePanelGuildCreate() {
        val player = this.player ?: return
        SocketManager.GAME_SEND_gV_PACKET(player)
    }
}
