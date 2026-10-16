package game.handler

import area.map.entity.MountPark
import client.Player
import common.SocketManager
import database.Database
import game.GameClient
import game.world.World
import java.util.*
import kernel.Constant
import org.slf4j.LoggerFactory
import client.toogleOnMount
import client.addObjet

private val log = LoggerFactory.getLogger("game.handler.MountPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class MountPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Grupo Paquete **/
    /**
     * MountPark Paquete *
     */
    fun parseMountPacket(packet: String) {
        when (packet[1]) {
            'b' -> {
                buyMountPark(packet)
            }
            'd' -> {
                dataMount(packet, true)
            }
            'p' -> {
                dataMount(packet, false)
            }
            'f' -> {
                killMount(packet)
            }
            'n' -> {
                renameMount(packet.substring(2))
            }
            'r' -> {
                rideMount()
            }
            's' -> {
                sellMountPark(packet)
            }
            'v' -> {
                SocketManager.GAME_SEND_R_PACKET((this.player)!!, "v")
            }
            'x' -> {
                setXpMount(packet)
            }
            'c' -> {
                castrateMount()
            }
            'o' -> {
                removeObjectInMountPark(packet)
            }
        }
    }

    private fun buyMountPark(packet: String) {
        val player = this.player ?: return
        SocketManager.GAME_SEND_R_PACKET(player, "v") //Fermeture del panel
        val MP = player.getCurMap().getMountPark()
        val Seller = World.world.getPlayer(MP!!.owner)
        if (MP.owner == -1) {
            SocketManager.GAME_SEND_Im_PACKET(player, "196")
            return
        }
        if (MP.price == 0) {
            SocketManager.GAME_SEND_Im_PACKET(player, "197")
            return
        }
        if (player.getGuild() == null) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1135")
            return
        }
        if (player.getGuildMember()!!.rank != 1) {
            SocketManager.GAME_SEND_Im_PACKET(player, "198")
            return
        }

        val enclosMax = (java.lang.Math.floor(player.getGuild()!!.lvl.toDouble()) / 10).toInt()
        val TotalEncloGuild = World.world.totalMPGuild(player.getGuild()!!.id)
        if (TotalEncloGuild >= enclosMax) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1103")
            return
        }
        if ((player.getKamas()) < MP.price) {
            SocketManager.GAME_SEND_Im_PACKET(player, "182")
            return
        }
        synchronized(player){synchronized(if (Seller == null) this.player!!.getAccount() else Seller.getAccount()) {
        if(Seller!=null)feature.hdv.HdvSaleRuntime.requireBankAvailable(Seller.getAccount())
        if(this.player!!.getKamas()<MP.price)return
        val NewKamas = this.player!!.getKamas() - MP.price
        this.player!!.setKamas(NewKamas)
        if (Seller != null) {
            Seller.getAccount().addBankKamas((MP.price).toLong())
            if (Seller.isOnline()) {
                SocketManager.GAME_SEND_MESSAGE(this.player!!, "¡Acabas de vender tu cercado! " + MP.price + ".")
            }
        }
        MP.price = 0 //Se vacío el precio
        MP.owner = this.player!!.getId()
        MP.guild = this.player!!.getGuild()
        Database.getDynamics().mountParkData.update(MP)
        Database.getStatics().playerData.update(this.player!!)
        //Se refresca el enclo
        for (z in this.player!!.getCurMap().getPlayers()) {
            SocketManager.GAME_SEND_Rp_PACKET(z, MP)
        }
        }}
    }

    private fun dataMount(packet: String, b: Boolean) {
        val id = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toInt()
        if (id != 0) {
            val mount = World.world.getMountById((if (b) -1 else 1) * id)
            if (mount != null) SocketManager.GAME_SEND_MOUNT_DESCRIPTION_PACKET((this.player)!!, mount)
        }
    }

    private fun killMount(packet: String) {
        val player = this.player ?: return
        if (player.getMount()!!.getObjects().size != 0) {
            SocketManager.GAME_SEND_Im_PACKET(player, "1106")
            return
        }

        if (player.getMount() != null && player.isOnMount())
            player.toogleOnMount()
        SocketManager.GAME_SEND_Re_PACKET(player, "-", player.getMount()!!)
        Database.getStatics().mountData.delete(player.getMount()!!.getId())
        World.world.removeMount((player.getMount()!!.getId()).toLong())
        player.setMount(null)
    }

    private fun renameMount(name: String) {
        val player = this.player ?: return
        if (player.getMount() == null)
            return
        player.getMount()!!.setName(name)
        Database.getStatics().mountData.update(player.getMount()!!)
        SocketManager.GAME_SEND_Rn_PACKET(player, name)
    }

    private fun rideMount() {
        val player = this.player ?: return
        if (!player.isSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(client, 'S')
            return
        }

        if (Constant.isInGladiatorDonjon((player.getCurMap().getId()).toInt()) || player.getCurMap().getId().toInt() == 12277 ) {
            this.player!!.sendMessage("Imposible modificar tu equipo en el Gladiatrool")
            return
        }

        player.toogleOnMount()
    }

    private fun sellMountPark(packet: String) {
        val player = this.player ?: return
        SocketManager.GAME_SEND_R_PACKET(player, "v") //Fermeture del panel
        val price = (packet.substring(2)).toInt()
        val MP1 = player.getCurMap().getMountPark()
        if (!MP1!!.etable.isEmpty() || !MP1.getListOfRaising().isEmpty()) {
            SocketManager.GAME_SEND_MESSAGE(player, "Imposible vender un cercado lleno.")
            return
        }
        if (MP1.owner == -1) {
            SocketManager.GAME_SEND_Im_PACKET(player, "194")
            return
        }
        if (MP1.owner != player.getId()) {
            SocketManager.GAME_SEND_Im_PACKET(player, "195")
            return
        }
        MP1.price = price
        Database.getDynamics().mountParkData.update(MP1)
        Database.getStatics().playerData.update(player)
        //Se refresca el enclo
        for (z in player.getCurMap().getPlayers()) {
            SocketManager.GAME_SEND_Rp_PACKET(z, MP1)
        }
    }

    private fun setXpMount(packet: String) {
        try {
            var xp = (packet.substring(2)).toInt()
            if (xp < 0)
                xp = 0
            if (xp > 90)
                xp = 90
            val player = this.player!!
            player.setMountGiveXp(xp)
            SocketManager.GAME_SEND_Rx_PACKET(player)
        } catch (e: Exception) {
            log.error("Error en setXpMount", e)
        }
    }

    private fun castrateMount() {
        val player = this.player ?: return
        if (player.getMount() == null) {
            SocketManager.GAME_SEND_Re_PACKET(player, "Er", null)
            return
        }
        player.getMount()!!.setCastrated()
        SocketManager.GAME_SEND_Re_PACKET(player, "+", player.getMount()!!)
    }

    private fun removeObjectInMountPark(packet: String) {
        val cell = (packet.substring(2)).toInt()
        val player = this.player ?: return
        val map = player.getCurMap()
        if (map.getMountPark() == null)
            return
        val MP = map.getMountPark()
        if (player.getGuild() == null) {
            SocketManager.GAME_SEND_BN(client)
            return
        }
        if (!player.getGuildMember()!!.canDo(8192)) {
            SocketManager.GAME_SEND_Im_PACKET(player, "193")
            return
        }

        val item = MP!!.cellAndObject.get(cell)
        val t = World.world.getObjTemplate((item)!!)
        val obj = t!!.createNewItem(1, false,0) // creation de el objeto al stats incorrecta

        var statNew = 0 // se ve buscar la valor de la resistance de el objeto
        for (entry in MP.objDurab.entries) {
            if (entry.key.equals(cell)) {
                for (entry2 in entry.value.entries)
                    statNew = entry2.value
            }
        }
        obj!!.getTxtStat().remove(812) //se quita los stats "32c"
        obj.addTxtStat(812, java.lang.Integer.toHexString(statNew)) // se ajthis los bonnes stats

        if (player.addObjet(obj, true))//Si el jugador no tenía de objeto similar
            World.world.addGameObject(obj, true)
        if (MP.delObject(cell))
            SocketManager.SEND_GDO_PUT_OBJECT_MOUNT(map,(cell).toString()+ ";0;0") // se quita el objeto del mapa
    }
}
