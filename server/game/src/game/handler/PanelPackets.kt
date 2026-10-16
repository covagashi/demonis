package game.handler

import client.Player
import common.SocketManager
import game.GameClient
import java.util.*
import kernel.Config
import kernel.Constant
import client.setTonique
import client.changeClasse

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class PanelPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    fun parsePanel(packet: String) {
        when (packet[1]) {
            'a' -> {
                val prix_de_base3 = Config.INSTANCE.PRIX_CHANGEMENT_COULEUR + Config.INSTANCE.PRIX_CHANGEMENT_PSEUDO
                val player = this.player!!
                if(player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM){
                    val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                    player.sendMessage(mess)
                    return
                }
                var ogrineAcc3 = 0
                if(Config.INSTANCE.AZURIOM) {
                    ogrineAcc3 = player.getAccount().webAccount!!.getPoints()
                }
                else{
                    ogrineAcc3 = player.getAccount().oldpoints
                }

                val difference3 = ogrineAcc3 - prix_de_base3
                var canBuy3 = true
                if(difference3 < 0)
                {
                    canBuy3 = false
                }
                if (!canBuy3)
                {

                    return
                }
                SocketManager.send(player, "wEa;"+prix_de_base3)
            }
            'c' -> {
                createTonique(packet)
            }
            'C' -> {
                val prix_de_base1 = Config.INSTANCE.PRIX_CHANGEMENT_COULEUR
                val player = this.player!!
                if(player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM){
                    val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                    player.sendMessage(mess)
                    return
                }
                var ogrineAcc1 = 0
                if(Config.INSTANCE.AZURIOM) {
                    ogrineAcc1 = player.getAccount().webAccount!!.getPoints()
                }
                else{
                    ogrineAcc1 = player.getAccount().oldpoints
                }

                val difference1 = ogrineAcc1 - prix_de_base1
                var canBuy1 = true
                if(difference1 < 0)
                {
                    canBuy1 = false
                }
                if (!canBuy1)
                {
                    return
                }
                SocketManager.send(player, "wEc;"+prix_de_base1)
            }
            'G' -> {
                var announce = ""
                val player = this.player!!
                if(player.getGuild() != null)
                {
                    announce = packet.substring(2)
                    player.getGuild()!!.setAnnounce(announce)
                }
            }
            'g' -> {
                val player = this.player!!
                if(player.getGuild() != null)
                {
                    SocketManager.send(player, "wg" + player.getGuild()!!.getAnnounce())
                }
            }
            'l' -> {
            {
            }
                if(player != null)
                {
                    val player = this.player!!
                    if(player.getFight() != null){
                        return
                    }
                    val precioBase = Config.INSTANCE.PRIX_CHANGEMENT_CLASSE
                    if(Config.INSTANCE.AZURIOM) {
                        SocketManager.send(player, "bOC" + player.getAccount().webAccount!!.getPoints() + "^" + precioBase)
                    }
                    else{
                        SocketManager.send(player, "bOC" + player.getAccount().oldpoints + "^" + precioBase)
                    }
                }
            }
            'L' -> {
            {
            }
                if ((!player!!.isDispo(player!!))){
                    return
                }
                val prix_de_base = Config.INSTANCE.PRIX_CHANGEMENT_CLASSE
                val player = this.player!!
                if(player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM ){
                    val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                    player.sendMessage(mess)
                    return
                }

                var ogrineAcc = 0
                if(Config.INSTANCE.AZURIOM) {
                    ogrineAcc = player.getAccount().webAccount!!.getPoints()
                }
                else{
                    ogrineAcc = player.getAccount().oldpoints
                }

                val difference = ogrineAcc - prix_de_base
                var canBuy = true
                if(difference < 0)
                {
                    canBuy = false
                }
                else{
                    if(Config.INSTANCE.AZURIOM) {
                        player.getAccount().webAccount!!.setPoints(difference)
                    }
                    else{
                        player.getAccount().oldpoints = difference
                    }
                    player.sendMessage("Te quedan <b>" + (difference) + "</b>PB tras esta compra")
                }
                if (!canBuy)
                {

                    player.sendMessage("Te faltan <b>" + (difference) + "</b>PB para realizar esta compra")
                    return
                }

                val clase = (packet.substring(2)).toInt()
                player.changeClasse(clase)
                SocketManager.GAME_SEND_bV_CLOSE_PANEL(player)
            }
            'n' -> {
                val prix_de_base2 = Config.INSTANCE.PRIX_CHANGEMENT_PSEUDO
                val player = this.player!!
                if(player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM){
                    val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                    player.sendMessage(mess)
                    return
                }

                var ogrineAcc2 = 0
                if(Config.INSTANCE.AZURIOM) {
                    ogrineAcc2 = player.getAccount().webAccount!!.getPoints()
                }
                else{
                    ogrineAcc2 = player.getAccount().oldpoints
                }
                val difference2 = ogrineAcc2 - prix_de_base2
                var canBuy2 = true
                if(difference2 < 0)
                {
                    canBuy2 = false
                }
                if (!canBuy2)
                {
                    return
                }
                SocketManager.send(player, "wEn;"+prix_de_base2)
            }
            'm' -> {
                parsePanelMorph(packet, (this.player)!!)
            }
        }
    }

    private fun createTonique(packet: String) {
        val ToniqueChoosedPos = try {
            (packet.substring(2)).toInt()
        } catch (e: Exception) {
            return
        }
        if (ToniqueChoosedPos < 0 || ToniqueChoosedPos >= this.player!!.LastTonicProposed.size)
            return
        val player = this.player!!
        val ToniqueTemplateID = player.LastTonicProposed[ToniqueChoosedPos]
        if (ToniqueTemplateID <= 0)
            return
        val palier = Constant.getPalierByNewMap((player.getCurMap().getId()).toInt())
        val toniquePos = 64 + palier
        val StatsToadd = Constant.getStatStringbyPalier(palier)
        player.LastTonicProposed[0] = -1
        player.LastTonicProposed[1] = -1
        player.LastTonicProposed[2] = -1
        player.lastTonicPacket = ""
        player.setTonique(ToniqueTemplateID,toniquePos,StatsToadd)
    }

    private fun parsePanelMorph(packet: String, player: Player) {
        when (packet[2])
        {
            'm' -> {
                client.MorphitemChange(packet, player)
            }
            /*casilla 'i':
                CustomItem(packet,_perso)
                break;*/
            else -> {
                //println(packet)
            }
        }
    }
}
