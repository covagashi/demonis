package game.handler

import client.Player
import common.SocketManager
import database.Database
import game.GameClient
import game.world.World
import java.text.DecimalFormat
import java.util.*
import kernel.Config
import kernel.Constant
import org.apache.commons.lang3.ArrayUtils
import org.slf4j.LoggerFactory
import other.QuickSets
import other.Titre
import client.getGrade
import client.hasItemTemplate
import client.showFightCells
import client.changePlayerName
import client.haveTitrebyID
import client.setAllTitle

private val log = LoggerFactory.getLogger("game.handler.MapPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class MapPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    fun parseMapPacket(packet: String) {
        when (packet[1]) {
            'C' -> {
                fightCell()
            }
            'c' -> {
                fightCellcancel()
            }
            'E' -> {
                showMonsterInfo(packet.substring(2))
            }
            'e' -> {
                showMonsterLoc(packet.substring(2))
            }
            'M' -> {
                showMerchant(packet.substring(2))
            }
            'N' -> {
                bestiaireUse()
            }
            's', 'S' -> {
                if(this.player != null) {
                    DemonisService(packet)
                }
            }
            'V' -> {
                searchByMonster(packet.substring(2))
            }
            'v' -> {
                searchByDrops(packet.substring(2))
            }
            'w' -> {
                client.prismLeave()
            }
            't' -> {
                sendTitre()
            }
            'T' -> {
                setTitre(packet.substring(2))
            }
        }
    }

    private fun showMerchant(packet: String) {
        val packetSplit = java.util.regex.Pattern.compile(";").split(packet)
        val nomVendeur = packetSplit[0]
        val arriere = (packetSplit[1]).toBoolean()
        val vendeur = World.world.getPlayerByName(nomVendeur)
        val player = this.player!!
        val actualMap = player.getCurMap()
        val idVendeur = World.world.getSeller(actualMap.getId())!!.toList()
        var actualIndex = 0
        for (i in 0 until idVendeur.size)
        {
            if(idVendeur.get(i)== vendeur!!.getId())
            {
                actualIndex = i
            }
        }
        if(arriere)
        {
            if(actualIndex == 0)
            {
                actualIndex = idVendeur.size - 1
            }
            else {
                actualIndex -= 1
            }
        }
        else
        {
            if(actualIndex == idVendeur.size - 1)
            {
                actualIndex = 0
            }
            else {
                actualIndex += 1
            }
        }
        val seller = World.world.getPlayer(idVendeur[actualIndex])
        SocketManager.GAME_SEND_ECK_PACKET(player, 4, java.lang.String.valueOf(seller!!.getId()))
        SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(seller, player)
    }

    private fun setTitre(Titre: String) {
        val perso = client.getPlayer()
        val titre = java.util.regex.Pattern.compile(";").split(Titre)
        val TitreToSet = (titre[0]).toInt()
        val yo = World.world.getTitreById(TitreToSet)
        if(yo == null)
            return

        if(perso.haveTitrebyID(TitreToSet) ){
            perso.set_title(yo.id)
            Database.getStatics().playerData.update(perso)
            if (perso.getFight() == null)
                SocketManager.GAME_SEND_ALTER_GM_PACKET(perso.getCurMap(), perso)
            SocketManager.GAME_SEND_Ow_PACKET(perso)
            SocketManager.GAME_SEND_STATS_PACKET(perso)
            perso.sendMessage("Cambio de título realizado")
        }
        else {
            if (yo.conditions == null || yo.conditions!!.length == 0) {
                newTitreifKamas(perso, yo)
            } else {
                if (yo.conditions.equals("ISVIP") && perso.getAccount().vip == 1) {
                    newTitreifKamas(perso, yo)
                } else if(yo.conditions.equals("HAVEDOFUS1") ) {
                    if( perso.hasItemTemplate(7114,1) && perso.hasItemTemplate(7115,1) && perso.hasItemTemplate(694,1) && perso.hasItemTemplate(739,1) && perso.hasItemTemplate(737,1) && perso.hasItemTemplate(7754,1) ){
                        newTitreifKamas(perso, yo)
                    }
                    else{
                        perso.sendMessage("No tienes todos los dofus primordiales, necesarios para la obtención del título")
                    }
                }
                else if (yo.conditions.equals("HAVEDOFUS2")){
                    if( perso.hasItemTemplate(972,1) && perso.hasItemTemplate(8072,1) && perso.hasItemTemplate(12000,1) && perso.hasItemTemplate(12001,1) && perso.hasItemTemplate(12002,1) && perso.hasItemTemplate(6980,1) ){
                        newTitreifKamas(perso, yo)
                    }
                    else{
                        perso.sendMessage("No tienes todos los dofus secundarios, necesarios para la obtención del título")
                    }
                }
                else if (yo.conditions.equals("JOB6")){
                    val jobs = perso.getMetiers()
                    if(jobs.size >= 6){
                        var i = 0
                        for (entry in jobs.entries) {
                            val stats = entry.value
                            if(stats.get_lvl() >= 100){
                                i++
                            }
                        }

                        if(i>=6){
                            newTitreifKamas(perso, yo)
                            perso.sendMessage("A partir de ahora posees el título "+ yo.name )
                        }
                        else{
                            perso.sendMessage("No todos tus oficios son nivel 100")
                        }
                    }
                    else{
                        perso.sendMessage("No tienes 6 oficios nivel 100")
                    }

                }
                else if (yo.conditions.equals("DON1")){
                    if (!Config.INSTANCE.AZURIOM || perso.getAccount().webAccount == null) {
                        perso.sendMessage("Esta condición depende de Azuriom y no está disponible en modo cuentas locales.")
                        return
                    }
                    val role = perso.getAccount().webAccount!!.getRole()
                    if(role >= 4){
                        newTitreifKamas(perso, yo)
                        perso.sendMessage("A partir de ahora posees el título "+ yo.name )
                    }
                    else{
                        perso.sendMessage("No has hecho donaciones para el servidor o aún no ha sido tratada por el staff")
                    }

                }
                else if (yo.conditions.equals("DON2")){
                    if (!Config.INSTANCE.AZURIOM) {
                        perso.sendMessage("Esta condición depende de Azuriom y no está disponible en modo cuentas locales.")
                        return
                    }
                    Database.getSites().accountWebData.load(perso.getAccount().id)
                    if (perso.getAccount().webAccount == null) {
                        perso.sendMessage("Ninguna cuenta Web Azuriom está vinculada a esta cuenta de juego.")
                        return
                    }
                    val role = perso.getAccount().webAccount!!.getRole()
                    if(role == 5){
                        newTitreifKamas(perso, yo)
                        perso.sendMessage("A partir de ahora posees el título "+ yo.name )
                    }
                    else{
                        perso.sendMessage("No has hecho donaciones para el servidor o aún no ha sido tratada por el staff")
                    }
                }
                else{
                    perso.sendMessage("No tienes las condiciones para obtener este título")
                }

            }
        }
    }

    private fun newTitreifKamas(perso: Player, yo: Titre) {
        if( perso.getKamas() > yo.price ){
            perso.setKamas( perso.getKamas() - yo.price )
            perso.sendMessage("Has pagado "+ yo.price +" kamas para comprar tu nuevo título !")
            perso.set_title(yo.id)
            perso.setAllTitle(""+yo.id)
            Database.getStatics().playerData.update(perso)
            if (perso.getFight() == null)
                SocketManager.GAME_SEND_ALTER_GM_PACKET(perso.getCurMap(), perso)
            SocketManager.GAME_SEND_Ow_PACKET(perso)
            SocketManager.GAME_SEND_STATS_PACKET(perso)
        }
        else {
            perso.sendMessage("No tienes los kamas para comprar este título")
        }
    }

    private fun sendTitre() {
        var titretosend =""
        val titres = World.world.getTitres()
        var test: MutableMap<Int, String>? = null
        for (entry in titres.entries) {
            val titre = entry.value
            if( this.player!!.haveTitrebyID(titre.id) ){
                titretosend = titretosend+ titre.id+",T;"
            }
            else{
                if(titre.price != -1){
                    titretosend = titretosend+ titre.id+","+titre.price+";"
                }
            }
        }
        titretosend =  titretosend.substring(0, titretosend.length - 1)
        SocketManager.send(client, "bt"+ titretosend)
    }

    private fun createSet(packet: String) {
        try {
            val player = this.player!!
            // Upstream 1.8.102 (GameClient.java:1411-1418).
            if (!client.soulStoneClient) { player.sendMessage("Hay que actualizar el cliente Demonis."); return }
            val packetSplit = java.util.regex.Pattern.compile("\\|").split(packet)
            val nb = (packetSplit[0]).toInt()
            val name = packetSplit[1]
            val icon = (packetSplit[2]).toInt()
            var objects = packetSplit[3]
            val validated = feature.inventory.SoulStoneSlot.readSet(player,objects)
            objects = validated.entries.sortedBy { it.key }.joinToString(";") { it.value.toString() + "," + it.key }
            val playerId = player.getId()
            if( World.world.getSetByPersoIDandNB(playerId,nb) ==null ) {
                val newset = QuickSets(Database.getStatics().getSetsData()!!.getNextId(), playerId, nb, name, objects, icon)
                if (!Database.getStatics().getSetsData()!!.add(newset)) {
                    player.sendMessage("[ERROR] Se ha producido un error al crear el equipo rápido")
                    return
                }
                World.world.addSets(newset)
                player.sendMessage("Has creado un nuevo equipo rápido : " + name)
            }
            else{
                val newset = World.world.getSetByPersoIDandNB(playerId,nb)
                newset!!.objects = objects
                if (!Database.getStatics().getSetsData()!!.updateInfos(newset)) {
                    player.sendMessage("[ERROR] Se ha producido un error al modificar el equipo rápido")
                    return
                }
                player.sendMessage("Has modificado el equipo rápido : " + name)
            }
        }
        catch (e: Exception){
            this.player!!.sendMessage("[ERROR] Se ha producido un error al crear el equipo rápido")
            log.error("Error en createSet", e)
        }

    }

    private fun deleteSet(packet: String) {
        val nb = (packet).toInt()
        val player = this.player ?: return
        val playerId = player.getId()
        val newset = World.world.getSetByPersoIDandNB(playerId,nb)
        val Name = newset!!.name
        if(newset != null) {
            if (!Database.getStatics().getSetsData()!!.delete(newset)) {
                player.sendMessage("[ERROR] Se ha producido un error al eliminar el equipo rápido")
                return
            }
            player.sendMessage("Has eliminado el equipo rápido : " + Name)
        }
        else{
            player.sendMessage("[ERROR] El equipo rápido seleccionado no ha sido encontrado")
        }
        (World.world.getQuickSets() as java.util.Map<Int, *>).remove(newset.id)
    }

    private fun DemonisService(packet: String) {
        when (packet[2])
        {
            'N' -> {
                player!!.changePlayerName(packet)
            }
            'C' -> {
                createSet(packet.substring(3))
            }
            'U' -> {
                client.setSets(packet.substring(3))
            }
            'B' -> {
                deleteSet(packet.substring(3))
            }
        }
    }

    private fun showMonsterLoc(Idmonstre: String) {
        val Id = (Idmonstre).toInt()
        val maps = World.world.getMaps()
        for (map in maps) {
            val Monstres = map.getMobGroups()
            for (entry in Monstres.entries) {
                val mobGroup = entry.value
                for (entry2 in mobGroup.getMobs().entries) {
                    val mobGrade = entry2.value
                    if( mobGrade.template.getId() == Id ){
                        SocketManager.GAME_SEND_FLAG_PACKET((player)!!, map)
                        this.player!!.sendMessage("El monstruo ha sido encontrado en ["+ map.getX() + "," + map.getY() + "]")
                        return
                    }
                }

            }

        }
        this.player!!.sendMessage("El monstruo no ha sido encontrado en el mundo de los doce")
    }

    private fun showMonsterInfo(Idmonstre: String) {
        try {
            val Id = (Idmonstre).toInt()
            val Monstre = World.world.getMonstre(Id)
            val Drops = Monstre!!.getDrops()
            var drops = ""
            var formatter = DecimalFormat("#0.000")
            var FullPP = 0 
            var GroupSize = 1
            val chancebasesolo = 1.0
            for (drop in Drops) {
                if(!(drop.getisOnAllMob())) {

                    var prospecting = this.player!!.getProspection() / 100.0
                    if (prospecting < 1) prospecting = (1).toDouble()
                    var chanceSolo = 0.0
                    if(drop.isNoPPInfluence()) {
                        chanceSolo = drop.getPercentbyGrade(1) * Config.INSTANCE.RATE_DROP * chancebasesolo * 2
                    }
                    else{
                        chanceSolo = drop.getPercentbyGrade(1) * prospecting * Config.INSTANCE.RATE_DROP * chancebasesolo * 2
                    }
                    val itemId = drop.getObjectId()
                    var seuils = ""
                    var level = 1
                    if(drop.getLevel() != -1)
                        level = drop.getLevel()
                    when (drop.getAction()) {
                        -2, -1 -> {
                            seuils = "Sin condiciones"
                        }
                        1 -> {
                            seuils = "Cazador nivel" + level
                        }
                        2 -> {
                            seuils = "Mapa específico"
                        }
                        3 -> {
                            seuils = "Alignement "
                            when (drop.getCondition()) {
                                "0" -> {
                                    seuils += "Neutre"
                                }
                                "1" -> {
                                    seuils += "Bontarien"
                                }
                                "2" -> {
                                    seuils += "Brakmarien"
                                }
                                "3" -> {
                                    seuils += "Seriane"
                                }
                            }

                        }
                        4 -> {
                            seuils = "Tener la misión "+drop.getCondition()
                        }
                        5 -> {
                            seuils = "Drop 1 fois"
                        }
                        6 -> {
                            seuils = "Tener el objeto "+World.world.getObjTemplate((drop.getCondition()).toInt())!!.getName()
                        }
                        7 -> {
                            seuils = "Mapa específico, 1 vez"
                        }
                        8 -> {
                            seuils = "Sin condiciones"
                        }
                        9 -> {
                            seuils = "Map Dj Mino"
                        }
                        10 -> {
                            seuils = "Dificultad "+drop.getCondition()
                            if(drop.getCondition().equals("4"))
                                seuils = "Dificultad Hotomanía"
                        }
                        999 -> {
                            seuils = "Sin condiciones"
                        }
                        else -> {
                            seuils = "Sin condiciones"
                        }
                    }

                    var percent = ""
                    if(chanceSolo > 100){
                        chanceSolo = 100.0
                    }
                    percent = ((chanceSolo).toString()+"")
                    var quantite = ""
                    val objectTemplate = World.world.getObjTemplate(drop.getObjectId())
                    if( ArrayUtils.contains( Constant.FILTER_RESSOURCES, objectTemplate!!.getType() ) && (objectTemplate.getType() != Constant.ITEM_TYPE_CLEFS) && (objectTemplate.getId() != 12885) ) {
                        quantite = "1 a " + Config.INSTANCE.RATE_DROP +" + dif por monstruo"
                    }
                    else{
                        quantite = "1 por monstruo"
                    }
                    drops +=(itemId).toString()+ "," + seuils + "#" + percent + "#" + quantite + ";"
                }
                else{
                    //println("Etrange" + drop.getObjectId())
                }
            }
            if(drops.length>0){
                drops = drops.substring(0,drops.length-1)
            }
            var gradeString = ""
            val grades = Monstre.getGrades()
            for (entry in grades.entries) {
                val actualgrade = entry.value
                var gradeinfo = ""
                val Life = actualgrade.getPdvMax()
                val PA = actualgrade.getPa()
                val PM = actualgrade.getPm()
                val Lvl = actualgrade.getLevel()
                val ResiStats = actualgrade.getStringResi()
                val Spells = actualgrade.getSpells()
                var SpellString = ""
                for (spell in Spells.entries) {
                    val sort =  spell.value
                    SpellString += sort.spellID
                    SpellString += "@"
                    SpellString +=  sort.level
                    SpellString += ","
                }
                if(SpellString.length>0){
                    SpellString = SpellString.substring(0,SpellString.length-1)
                }

                val Xp = actualgrade.getBaseXp()
                gradeinfo =(Life).toString()+ "~" + PA + "~" + PM + "~" + Lvl + "," + ResiStats + "~" +  SpellString + "~" + (Xp*Config.INSTANCE.RATE_XP)
                gradeString += "|" + gradeinfo 
            }
            // La famille je no sé o ella es almacenado , je voy enviado 1 de base
            val packet =(Monstre.getId()).toString()+ "|" + (Monstre.getMinKamas()*Config.INSTANCE.RATE_KAMAS) +"-"+(Monstre.getMaxKamas()*Config.INSTANCE.RATE_KAMAS)  + "|" + drops + gradeString 
            //String paquete = "1|"+""
            SocketManager.send(client, "XE"+ packet)
        } catch (e: Exception) {
            log.error("Error en showMonsterInfo", e)
            this.player!!.sendMessage( e.toString() )
        }
    }

    private fun bestiaireUse() {

        var packet = ""
        val player = this.player ?: return
        val zoneArea = player.getCurMap().getMobPossibles()
        for (mob in zoneArea) {
            val Id = mob.template.getId()
            val idS =(Id).toString()+""
            if(!packet.contains(idS) ) {
                packet +=(Id).toString()+ ","
            }
        }
        if(packet.length>0){
            packet = packet.substring(0,packet.length-1)
        }

        SocketManager.send(client, "XF"+ packet)
    }

    private fun searchByMonster(MonstreSearch: String) {

        var Monstre = MonstreSearch.trim().lowercase()
        //println(MonstreSearch)
        if(Monstre.length < 3){
            this.player!!.sendMessage("No has introducido suficientes caracteres para hacer una búsqueda")
        }
        else{
            val Monstres =	World.world.getMonstres()
            var packet = ""
            for (mob in Monstres) {
                val little = mob.getName()!!.lowercase()
                Monstre = Monstre.lowercase()
                if( ( little.contains(Monstre) || little.equals(Monstre)) && !(mob.getGrade(1)!!.getSpells().keys.isEmpty()) ){
                    val Id = mob.getId()
                    val idS = (Id).toString()+""
                    if(!packet.contains(idS) ) {
                        packet +=(Id).toString()+ ","
                    }
                }
            }

            if( packet.length <= 0){
                this.player!!.sendMessage("Ningún monstruo encontrado que se llame "+Monstre)
                SocketManager.send(client, "XR")
            }
            else{
                packet = packet.substring(0,packet.length-1)
                SocketManager.send(client, "XR"+ packet)
            }
        }
    }

    private fun searchByDrops(DropSearch: String) {
        val Drops = DropSearch.trim().lowercase()
        //println(Drops)
        if(Drops.length < 3){
            this.player!!.sendMessage("No has introducido suficientes caracteres para hacer una búsqueda")
            SocketManager.send(client, "Xr")
        }
        else{
            val Monstres = World.world.getMonstres()
            var packet = ""
            try{
                for (mob in Monstres) {
                    val dropofMonster = mob.getDrops()
                    for (Drop in dropofMonster) {
                        val ItemName = World.world.getObjTemplate(Drop.getObjectId())!!.getName().lowercase()
                        if( (ItemName.contains(Drops) || ItemName.equals(Drops)) && !(mob.getGrade(1)!!.getSpells().keys.isEmpty()) ){
                            //println("On a trouvé " +ItemName)
                            val Id = mob.getId()
                            val idS = (Id).toString()+""
                            if(!packet.contains(idS) ) {
                                packet +=(Id).toString()+ ","
                            }
                        }
                    }
                }
            }
            catch (e: Exception){
                log.error("Error en searchByDrops", e)
            }
            if( packet.length <= 0){
                this.player!!.sendMessage("Ningún monstruo encontrado que dropee : "+ Drops)
                SocketManager.send(client, "Xr")
            }
            else{
                packet = packet.substring(0,packet.length-1)
                SocketManager.send(client, "Xr"+ packet)
            }
        }
    }

    private fun fightCell() {
        val player = this.player ?: return
        player.showFightCells()
    }

    private fun fightCellcancel() {
        val player = this.player ?: return
        player.cancelFightCells()
    }
}
