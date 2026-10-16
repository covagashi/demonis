package client

import area.map.GameMap
import area.map.labyrinth.Minotoror
import area.map.labyrinth.PigDragon
import common.Formulas
import common.SocketManager
import database.Database
import entity.Collector
import entity.Prism
import game.GameClient
import game.GameServer
import game.action.ExchangeAction
import game.world.World
import java.io.PrintWriter
import java.io.StringWriter
import java.util.*
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern
import kernel.Config
import kernel.Constant
import kernel.Logging
import org.slf4j.LoggerFactory
import util.TimerWaiter

private val log = LoggerFactory.getLogger("client.Player")

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.teleportD(newMapID: Short, newCellID: Int) {
    if (this.getFight() != null) return
    if(!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,newMapID))return
    cancelHarvest()
    this.curMap = World.world.getMap(newMapID)
    this.curCell = World.world.getMap(newMapID)!!.getCase(newCellID)
    Database.getStatics().playerData.update(this)
}

fun Player.teleportLaby(newMapID: Short, newCellID: Int) {
    if (this.getFight() != null) return
    if(!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,newMapID))return
    val client = this.getGameClient()
    if (client == null)
        return

    if (World.world.getMap(newMapID) == null)
        return

    if (World.world.getMap(newMapID)!!.getCase(newCellID) == null)
        return

    cancelHarvest()
    SocketManager.GAME_SEND_GA2_PACKET(client, (this.getId()))
    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.curMap!!, this.getId().toLong())
    if (this.getMount() != null)
        if (this.getMount()!!.getFatigue() >= 220)
            this.getMount()!!.setEnergy(this.getMount()!!.getEnergy() - 1)
    if (this.curCell!!.getPlayers().contains(this))
        this.curCell!!.removePlayer(this)
    this.curMap = World.world.getMap(newMapID)
    this.curCell = this.curMap!!.getCase(newCellID)
    SocketManager.GAME_SEND_MAPDATA(client, newMapID.toInt(), this.curMap!!.getDate(), this.curMap!!.key)
    this.curMap!!.addPlayer(this)
    if (!this.follower.isEmpty())// Se pone a día el mapa de personajes que nosotros suivent
    {
        for (t in this.follower.values) {
            if (t.isOnline())
                SocketManager.GAME_SEND_FLAG_PACKET(t, this)
            else
                this.follower.remove(t.getId())
        }
    }
}

fun Player.teleport(newMapID: Short, newCellID: Int) {
    if (this.getFight() != null) return
    if(!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,newMapID)) {
        sendMessage("Gladiatrool : termina la sala o usa Abandonar la partida.");return
    }

    val client = this.account!!.gameClient
    if (client == null)
        return

        val map = World.world.getMap(newMapID)
        if (map == null) {
            GameServer.a("Map " + newMapID + " null ")
            return
        }

        if (map.getCase(newCellID) == null) {
            GameServer.a("Cell " + newCellID + " null on map " + newMapID)
            return
        }

        if (newMapID == this.curMap!!.getId()) {
            cancelHarvest()
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.curMap!!, this.getId().toLong())
            this.curCell!!.removePlayer(this)
            this.curCell = curMap!!.getCase(newCellID)
            this.curMap!!.addPlayer(this)
            SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.curMap!!, this)
            return
        }
        this.setAway(false)
        var fullmorph = false
        var deleteGladiaWeapon = false
        cancelHarvest()
        if (Constant.isInMorphDonjon(this.curMap!!.getId().toInt()))
            if (!Constant.isInMorphDonjon(newMapID.toInt()))
                fullmorph = true
        if (!feature.gladiatrool.GladiaRuntime.enabled() && (Constant.isInGladiatorDonjon(this.curMap!!.getId().toInt()) || this.curMap!!.getId().toInt() == 12277)) {

            if (!Constant.isInGladiatorDonjon(newMapID.toInt())) {
                fullmorph = true
                deleteGladiaWeapon = true
            }

            if (Constant.isInGladiatorDonjon(newMapID.toInt()) && this.curMap!!.getId().toInt() != 12277 ) {
                this.fullPDV()
                // Call your function (here)!!.toInt()
                SocketManager.GAME_SEND_wr(this, Constant.getPalierByNewMap(this.curMap!!.getId().toInt()))
            }
        }

        SocketManager.GAME_SEND_GA2_PACKET(client, (this.getId()))
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.curMap!!, this.getId().toLong())
        if (this.getMount() != null)
            if (this.getMount()!!.getFatigue() >= 220)
                this.getMount()!!.setEnergy(this.getMount()!!.getEnergy() - 1)
        if (this.curCell!!.getPlayers().contains(this))
            this.curCell!!.removePlayer(this)
        this.curMap = map
        this.curCell = this.curMap!!.getCase(newCellID)
        // Verification del mapa
        // Verificar la validité del mountpark

        if (this.curMap!!.getMountPark() != null && this.curMap!!.getMountPark()!!.owner > 0 && this.curMap!!.getMountPark()!!.guild == null) {

            //if (World.world.getGuild( this.curMap.getMountPark().getGuild().getId() ) == null) {// Ne devrait  pas  arriver
            //GameServer!!.a()
            this.curMap!!.getMountPark()!!.setData(0, -1, this.curMap!!.getMountPark()!!.priceBase, "", "", "", "")
            //Map.MountPark.removeMountPark(curMap.getMountPark().getGuild().getId())
            //}
        }

        // Verificar la validité del Recaudador
        val col = Collector.getCollectorByMapId(this.curMap!!.getId())
        if (col != null) {
            if (World.world.getGuild(col.guildId) == null)// No debería llegar
            {
                Collector.removeCollector(col.guildId)
            }
        }

        if (this.isInAreaNotSubscribe()) {
            if (!this.isInPrivateArea)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.getGameClient(), 'S')
            this.isInPrivateArea = true
        } else {
            this.isInPrivateArea = false
        }

    try {
        SocketManager.GAME_SEND_MAPDATA(client, newMapID.toInt(), this.curMap!!.getDate(), this.curMap!!.key)
        this.curMap!!.addPlayer(this)
        if (fullmorph)
            this.unsetFullMorph()
        if(deleteGladiaWeapon) {
            if ( Constant.isGladiatroolWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()) ) {
                this.removeByTemplateID(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId(),1)
            }
            for (i in Constant.ITEM_POS_TONIQUE_EQUILIBRAGE..Constant.ITEM_POS_TONIQUE9){
                this.removeTonique(i)
            }
        }

        if (this.follower != null && !this.follower.isEmpty())// Se pone a día el mapa de personajes que nosotros suivent
        {
            for (t in this.follower.values) {
                if (t.isOnline())
                    SocketManager.GAME_SEND_FLAG_PACKET(t, this)
                else
                    this.follower.remove(t.getId())
            }
        }

        if (this.getInHouse() != null)
            if (this.getInHouse()?.mapId == this.curMap!!.getId())
                this.setInHouse(null)
        if (map.getSubArea() != null) {
            if (map.getSubArea()!!.id == 200) {
                TimerWaiter.addNext({ PigDragon.sendPacketMap(this) }, 1000, TimeUnit.MILLISECONDS)
            } else if (map.getSubArea()!!.id == 210 || map.getSubArea()!!.id == 319) {
                TimerWaiter.addNext({ Minotoror.sendPacketMap(this) }, 1000, TimeUnit.MILLISECONDS)
            }
        }
    }
    catch (e: Exception){
        //e.printStackTrace()
        val sw = StringWriter()
        val pw = PrintWriter(sw)
        e.printStackTrace(pw)
        if (Logging.USE_LOG)
            Logging.getInstance().write("error", "tp error 1 " + e.message + " " + pw)
        return
    }
}

fun Player.teleport(map: GameMap, cell: Int) {

        if (this.getFight() != null) return
        if(map!=null&&!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,map.getId()))return
        var PW: GameClient? = null
        val account = this.account!!
        if (account.gameClient != null) {
            PW = account.gameClient
        }
        if (map == null) {
            // GameServer.a("Map voulu null")
            return
        }
        if (map.getCase(cell) == null) {
            //GameServer.a()
            return
        }
        cancelHarvest()
        if (!cantTP()) {
            if (this.getCurMap().getSubArea() != null && map.getSubArea() != null) {
                if (this.getCurMap().getSubArea()!!.id == 165 && map.getSubArea()!!.id == 165) {
                    if (this.hasItemTemplate(997, 1)) {
                        this.removeByTemplateID(997, 1)
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(this, "14")
                        return
                    }
                }
            }
        }

        var fullmorph = false
        if (Constant.isInMorphDonjon(curMap!!.getId().toInt()))
            if (!Constant.isInMorphDonjon(map.getId().toInt()))
                fullmorph = true
        if (map.getId() == curMap!!.getId()) {
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(curMap!!, this.getId().toLong())
            curCell!!.removePlayer(this)
            curCell = curMap!!.getCase(cell)
            curMap!!.addPlayer(this)
            SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(curMap!!, this)
            if (fullmorph)
                this.unsetFullMorph()
            return
        }
        if (PW != null) {
            SocketManager.GAME_SEND_GA2_PACKET(PW, (this.getId()))
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(curMap!!, this.getId().toLong())
        }

    try {

        if (this.getMount() != null)
            if (this.getMount()!!.getFatigue() >= 220)
                this.getMount()!!.setEnergy(this.getMount()!!.getEnergy() - 1)
        curCell!!.removePlayer(this)
        curMap = map
        curCell = curMap!!.getCase(cell)
        // Verification del mapa
        // Verificar la validité del mountpark
        if (curMap!!.getMountPark() != null && curMap!!.getMountPark()!!.owner > 0 && curMap!!.getMountPark()!!.guild!!.id != -1) {
            if (World.world.getGuild(curMap!!.getMountPark()!!.guild!!.id) == null)// No debería  llegar
            {
                GameServer.a("El gremio " + curMap!!.getMountPark()!!.guild!!.id + " semble ne pas exister")
                //FIXME : Map.MountPark.removeMountPark(curMap.getMountPark().getGuild().getId())
            }
        }
        // Verificar la validité del Recaudador
        if (Collector.getCollectorByMapId(curMap!!.getId()) != null) {
            if (World.world.getGuild(Collector.getCollectorByMapId(curMap!!.getId())!!.guildId) == null)// No debería llegar
            {
                GameServer.a("El gremio " + Collector.getCollectorByMapId(curMap!!.getId())!!.guildId + " semble ne pas exister")
                Collector.removeCollector(Collector.getCollectorByMapId(curMap!!.getId())!!.guildId)
            }
        }

        if (PW != null) {
            SocketManager.GAME_SEND_MAPDATA(PW, map.getId().toInt(), curMap!!.getDate(), curMap!!.key)
            curMap!!.addPlayer(this)
            if (fullmorph)
                this.unsetFullMorph()
        }

        if (!follower.isEmpty())// Se pone a día el mapa de personajes que nosotros suivent
        {
            for (t in follower.values) {
                if (t.isOnline())
                    SocketManager.GAME_SEND_FLAG_PACKET(t, this)
                else
                    follower.remove(t.getId())
            }
        }
    }
    catch (e: Exception){
        log.error("Error en teleport", e)
        if (Logging.USE_LOG)
            Logging.getInstance().write("error", "tp error 2 " + e.message + " " + e.getLocalizedMessage())
        return

    }
}

fun Player.refreshMapAfterFight() {
    SocketManager.send(this, "ILS" + 500)
    this.regenRate = 500
    this.curMap!!.addPlayer(this)
    if (this.account!!.gameClient != null)
        SocketManager.GAME_SEND_STATS_PACKET(this)
    this.fight = null
    this.away = false
}

fun Player.warpToSavePos() {
    try {
        val infos = java.util.regex.Pattern.compile(",").split(_savePos)
        this.teleport((infos[0]).toShort(), (infos[1]).toInt())
    } catch (e: Exception) {
        log.error("Error en warpToSavePos", e)
    }
}

fun Player.parseZaapList(): String {
    val curMap = this.curMap!!
    var map =(curMap.getId()).toString()+ ""
    try {
        map = java.util.regex.Pattern.compile(",").split(_savePos)[0]
    } catch (e: Exception) {
        log.error("Error en parseZaapList", e)
    }

    val str = StringBuilder()
    str.append(map)
    val SubAreaID = curMap.getSubArea()!!.area!!.superArea
    for (i in _zaaps) {
        if (World.world.getMap(i) == null)
            continue
        if (World.world.getMap(i)!!.getSubArea()!!.area!!.superArea != SubAreaID)
            continue
        var cost = Formulas.calculZaapCost(curMap, World.world.getMap(i)!!)
        if (i == curMap.getId())
            cost = 0
        str.append("|").append(i).append(";").append(cost)
    }
    return str.toString()
}

fun Player.parsePrismesList(): String {
    val curMap = this.curMap!!
    val map =(curMap.getId()).toString()+ ""
    var str = map + ""
    val SubAreaID = curMap.getSubArea()!!.area!!.superArea
    val finalPrismes: ArrayList<Prism> = ArrayList()
    for (Prisme in World.world.AllPrisme() ?: emptyList()) {

        if (Prisme.alignement != _align.toInt())
            continue
        val MapID = Prisme.map
        if (World.world.getMap(MapID) == null)
            continue
        if (World.world.getMap(MapID)!!.getSubArea()!!.area!!.superArea != SubAreaID)
            continue
        finalPrismes.add(Prisme)
    }

    Collections.sort(finalPrismes, Prism.PrimsXComparator())
    for (Prisme in finalPrismes) {
        val MapID = Prisme.map
        if (Prisme.inFight == 0 || Prisme.inFight == -2) {
            str += "|" + MapID + ";*"
        } else {
            var costo = Formulas.calculZaapCost(curMap, World.world.getMap(MapID)!!)
            if (MapID == curMap.getId())
                costo = 0
            str += "|" + MapID + ";" + costo
        }
    }
    return str
}

fun Player.openZaapMenu() {
    if (this.fight == null) {
        if (!verifOtomaiZaap())
            return
        if (getDeshonor() >= 3) {
            SocketManager.GAME_SEND_Im_PACKET(this, "183")
            return
        }

        this.setExchangeAction(ExchangeAction(ExchangeAction.IN_ZAAPING, 0))
        //verifAndAddZaap(curMap.getId())
        SocketManager.GAME_SEND_WC_PACKET(this)
    }
}

fun Player.verifAndAddZaap(mapId: Short) {
    if (!verifOtomaiZaap())
        return
    if (!_zaaps.contains(mapId)) {
        _zaaps.add(mapId)
        SocketManager.GAME_SEND_Im_PACKET(this, "024")
        Database.getStatics().playerData.update(this)
    }
}

fun Player.openPrismeMenu() {
    if (this.fight == null) {
        if (getDeshonor() >= 3) {
            SocketManager.GAME_SEND_Im_PACKET(this, "183")
            return
        }

        this.setExchangeAction(ExchangeAction(ExchangeAction.IN_PRISM, 0))
        SocketManager.SEND_Wp_MENU_Prisme(this)
    }
}

/** Snapshot only explicitly linked, colocated && available followers. */
private fun Player.travelFollowers(): MutableList<Player> {
    val result: MutableList<Player> = ArrayList()
    if (getSlaves() == null || getParty() == null || getCurMap() == null || getAccount() == null)
        return result
    val ip = getAccount().currentIp
    if (ip == null || ip.isEmpty()) return result
    for (p in ArrayList(getSlaves())) {
        if (p == null || p == this || !p.allowsHeroWorldTravel() || p.getSlaveLeader() != this || p.getParty() != getParty() || !p.isOnline() || p.getFight() != null || p.getCurMap() != getCurMap() || p.getExchangeAction() != null || p.isAway() || p.cantTP() || p.getAccount() == null || !ip.equals(p.getAccount().currentIp)) continue
        result.add(p)
    }
    return result
}

/** Called only from authenticated admin travel entry points; never a player packet. */
fun Player.teleportWithFollowers(administrator: Player, mapId: Short, cell: Int) {
    if (administrator == null || administrator.getGroupe()?.isPlayer() != false) return
    val destination = World.world.getMap(mapId)
    if (destination == null || destination.getCase(cell) == null || !destination.getCase(cell)!!.isWalkable(false)) return
    val origin = getCurMap()
    val followers = travelFollowers()
    teleport(mapId, cell)
    if (getCurMap() != destination || getCurCell() == null || getCurCell()!!.getId() != cell || getFight() != null) return
    for (p in followers) if (p.getCurMap() == origin && p.getFight() == null && !p.cantTP()) p.teleport(mapId, cell)
}

fun Player.useZaap(id: Short) {
    val origin = getCurMap()
    val followers = travelFollowers()
    useZaapInternal(id, false)
    if (getCurMap() != origin && getCurMap().getId() == id)
        for (p in followers) if (p.getCurMap() == origin) p.useZaapInternal(id, true)
}

private fun Player.useZaapInternal(id: Short, following: Boolean) {
    if (if (following) this.getExchangeAction() != null else (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_ZAAPING))
        return //S'il n'a pas ouvert l'interface Zaap(hack?)

    if (fight != null || curMap == null || cantTP() || World.world.getMap(id) == null)
        return //Si él combate

    if (!_zaaps.contains(id))
        return //S'il n'a pas le zaap demandé(ne devrais pas arriver)

    val cost = Formulas.calculZaapCost(curMap!!, World.world.getMap(id)!!)
    if (kamas < cost || curMap == World.world.getMap(id) )
        return //Si no ha los kamas (verif lado cliente)

    if (cost < 0)
        return

    val mapID = id
    val SubAreaID = curMap!!.getSubArea()!!.area!!.superArea
    val cellID = World.world.getZaapCellIdByMapId(id)
    if (World.world.getMap(mapID) == null) {
        //GameServer.a()
        SocketManager.GAME_SEND_WUE_PACKET(this)
        return
    }
    if (World.world.getMap(mapID)!!.getCase(cellID) == null) {
        //GameServer.a()
        SocketManager.GAME_SEND_WUE_PACKET(this)
        return
    }
    if (!World.world.getMap(mapID)!!.getCase(cellID)!!.isWalkable(true)) {
        //GameServer.a()
        SocketManager.GAME_SEND_WUE_PACKET(this)
        return
    }
    if (World.world.getMap(mapID)!!.getSubArea()!!.area!!.superArea != SubAreaID) {
        SocketManager.GAME_SEND_WUE_PACKET(this)
        return
    }
    if (id.toInt() == 4263 && this.get_align().toInt() == 2)
        return
    if (id.toInt() == 5295 && this.get_align().toInt() == 1)
        return
    kamas -= cost
    teleport(mapID, cellID)
    SocketManager.GAME_SEND_STATS_PACKET(this) //Se envía la pérdida de kamas
    SocketManager.GAME_SEND_WV_PACKET(this) //Se cierra el interfaz Zaap
    this.setExchangeAction(null)
}

fun Player.usePrisme(packet: String) {
    val origin = getCurMap()
    val followers = travelFollowers()
    usePrismeInternal(packet, false)
    if (getCurMap() != origin) for (p in followers)
        if (p.getCurMap() == origin && p.get_align() == get_align()) p.usePrismeInternal(packet, true)
}

private fun Player.usePrismeInternal(packet: String, following: Boolean) {
    if (fight != null || curMap == null || cantTP()) return
    if (if (following) this.getExchangeAction() != null else (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_PRISM))
        return

    var celdaID = 340
    var MapID: Short = 7411
    var canGo = false
    for (Prisme in World.world.AllPrisme() ?: emptyList()) {
        if (Prisme.map == java.lang.Short.valueOf(packet.substring(2)) && (!following || Prisme.alignement == get_align().toInt())) {
            celdaID = Prisme.cell
            MapID = Prisme.map
            canGo = true
            break
        }
    }

    if (!canGo) {
        //World.sendWebhookMessage(Config.INSTANCE.getDISCORD_CHANNEL_FAILLE(),"**" + this.getName() + "** ha intentado usar un exploit de TP PRISMA. (ID PERSO: **" + this.getId() + "**)",this )
        this.send("Im182")
        return
    }

    var costo = Formulas.calculZaapCost(curMap!!, World.world.getMap(MapID)!!)
    if (MapID == curMap!!.getId())
        costo = 0
    if (kamas < costo || costo < 0) {
        SocketManager.GAME_SEND_MESSAGE(this, "No tienes suficientes Kamas para realizar esta acción.")
        return
    }

    kamas -= costo
    SocketManager.GAME_SEND_STATS_PACKET(this)
    this.teleport(MapID, celdaID)
    SocketManager.SEND_Ww_CLOSE_Prisme(this)
    this.setExchangeAction(null)
}

fun Player.parseZaaps(): String {
    val str = StringBuilder()
    var first = true
    if (_zaaps.isEmpty())
        return ""
    for (i in _zaaps) {
        if (!first)
            str.append(",")
        first = false
        str.append(i)
    }
    return str.toString()
}

fun Player.parsePrisme(): String {
    var str = ""
    val Prisme = World.world.getPrisme(curMap!!.getSubArea()!!.prismId)
    if (Prisme == null)
        str = "-3"
    else if (Prisme.inFight == 0) {
        str = "0;" + Prisme.turnTime + ";45000;7"
    } else {
        str =(Prisme.inFight).toString()+ ""
    }
    return str
}

fun Player.stopZaaping() {
    if (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_ZAAPING)
        return

    this.setExchangeAction(null)
    SocketManager.GAME_SEND_WV_PACKET(this)
}

fun Player.Zaapi_close() {
    if (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_ZAPPI)
        return
    this.setExchangeAction(null)
    SocketManager.GAME_SEND_CLOSE_ZAAPI_PACKET(this)
}

fun Player.Prisme_close() {
    if (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_PRISM)
        return
    this.setExchangeAction(null)
    SocketManager.SEND_Ww_CLOSE_Prisme(this)
}

fun Player.Zaapi_use(packet: String) {
    val origin = getCurMap()
    val followers = travelFollowers()
    useZaapiInternal(packet, false)
    if (getCurMap() != origin) for (p in followers)
        if (p.getCurMap() == origin) p.useZaapiInternal(packet, true)
}

private fun Player.useZaapiInternal(packet: String, following: Boolean) {
    if (fight != null || curMap == null || cantTP()) return
    if (if (following) this.getExchangeAction() != null else (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_ZAPPI))
        return
    val map = World.world.getMap(java.lang.Short.valueOf(packet.substring(2)))
    var cell = 100
    if (map != null) {
        for (entry in map.getCases()) {
            val obj = entry.getObject()
            if (obj != null) {
                if (obj.id == 7031 || obj.id == 7030) {
                    cell = ((entry.getId()).toShort() + 18)
                }
            }
        }
        if (map.getSubArea() != null && (map.getSubArea()!!.area!!.id == 7 || map.getSubArea()!!.area!!.id == 11)) {
            var price = (20).toInt()
            if (this.get_align().toInt() == 1 || this.get_align().toInt() == 2)
                price = 10
            // Automation must not create a negative balance || pay for an
            // invalid destino. Apply each follower's own native price.
            if (kamas < price || curMap!!.getSubArea() == null || map.getSubArea()!!.area!!.id != curMap!!.getSubArea()!!.area!!.id || map.getCase(cell) == null || !map.getCase(cell)!!.isWalkable(true)) return
            kamas -= price
            SocketManager.GAME_SEND_STATS_PACKET(this)
            if ((map.getSubArea()!!.area!!.id == 7 && this.getCurMap().getSubArea()!!.area!!.id == 7) || (map.getSubArea()!!.area!!.id == 11 && this.getCurMap().getSubArea()!!.area!!.id == 11)) {
                this.teleport(java.lang.Short.valueOf(packet.substring(2)), cell)
            }
            SocketManager.GAME_SEND_CLOSE_ZAAPI_PACKET(this)
            this.setExchangeAction(null)
        }
    }
}

fun Player.teleportWithoutBlocked(newMapID: Short, newCellID: Int) {
    if(!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,newMapID))return
    var PW: GameClient? = null
    val account = this.account!!
    if (account.gameClient != null) {
        PW = account.gameClient
    }
    if (World.world.getMap(newMapID) == null) {
        //GameServer.a()
        return
    }
    if (World.world.getMap(newMapID)!!.getCase(newCellID) == null) {
        //GameServer.a()
        return
    }
    if (PW != null) {
        SocketManager.GAME_SEND_GA2_PACKET(PW, (this.getId()))
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(curMap!!, this.getId().toLong())
    }
    curCell!!.removePlayer(this)
    curMap = World.world.getMap(newMapID)
    curCell = curMap!!.getCase(newCellID)
    //Verification del mapa
    //Verificar la validité del mountpark
    if (curMap!!.getMountPark() != null && curMap!!.getMountPark()!!.owner > 0 && curMap!!.getMountPark()!!.guild!!.id != -1) {
        if (World.world.getGuild(curMap!!.getMountPark()!!.guild!!.id) == null)//No debería llegar
        {
            //GameServer!!.a()
            GameMap.removeMountPark(curMap!!.getMountPark()!!.guild!!.id)
        }
    }
    //Verificar la validité del Recaudador
    if (Collector.getCollectorByMapId(curMap!!.getId()) != null) {
        if (World.world.getGuild(Collector.getCollectorByMapId(curMap!!.getId())!!.guildId) == null)//No debería llegar
        {
            //GameServer!!.a()
            Collector.removeCollector(Collector.getCollectorByMapId(curMap!!.getId())!!.guildId)
        }
    }

    if (PW != null) {
        SocketManager.GAME_SEND_MAPDATA(PW, newMapID.toInt(), curMap!!.getDate(), curMap!!.key)
        curMap!!.addPlayer(this)
    }

    if (!follower.isEmpty())//Se pone a día el mapa de personajes que nosotros suivent
    {
        for (t in follower.values) {
            if (t.isOnline())
                SocketManager.GAME_SEND_FLAG_PACKET(t, this)
            else
                follower.remove(t.getId())
        }
    }
}

fun Player.teleportFaction(factionEnnemy: Int) {
    var mapID = 0
    var cellID = 0
    enteredOnEnnemyFaction = System.currentTimeMillis()
    isInEnnemyFaction = true
    when ((factionEnnemy).toInt()) {
        1 -> {
            mapID = (6164).toShort().toInt()
            cellID = 236
        }
        2 -> {
            mapID = (6171).toShort().toInt()
            cellID = 397
        }
        3 -> {
            mapID = (1002).toShort().toInt()
            cellID = 326
        }
        else -> { //neutre(WTF? XD)
            mapID = (8534).toShort().toInt()
            cellID = 297
            }
    }
    this.sendMessage("¡Estás en prisión!<br />\nTendrás que esperar unos Minutos antes de poder salir.<br/>\nHabla con el guardián de la prisión para obtener más información.")
    if (this.getEnergy() <= 0) {
        if (isOnMount())
            toogleOnMount()
        this.isGhost = true
        setGfxId(8004)
        setCanAggro(false)
        setAway(true)
        setSpeed(-40)
    }
    teleportWithoutBlocked(mapID.toShort(), cellID)
    Database.getStatics().playerData.update(this)
}

fun Player.isInAreaNotSubscribe(): Boolean {
    var ok = Config.INSTANCE.subscription
    if (this.curMap == null)
        return false
    val curMap = this.curMap!!
    when ((curMap.getId()).toInt()) {
        6824, 6825, 6826 -> {
            return false
        }
    }
    if (curMap.getSubArea() == null)
        return false
    if (curMap.getSubArea()!!.area == null)
        return false
    if (curMap.getSubArea()!!.area!!.superArea == 3 || curMap.getSubArea()!!.area!!.superArea == 4 || curMap.getSubArea()!!.area!!.id == 18)
        ok = false
    return ok
}

fun Player.isInPrison(): Boolean {
    if (this.curMap == null)
        return false
    when ((this.curMap!!.getId()).toInt()) {
        666, 8726 -> {
            return true
        }
    }
    return false
}
