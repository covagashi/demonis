/*
Versión: 1.5.1 / corrective 1.0.46
Author: Demonis contributor
Script/File: HouseManager.java
Descripción: Piloto compra, venta, gremio y persistance de casas con metadonnees cliente sures y control explicite de ventas.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Demonis 1.43.7
*/
package game.world;

import area.map.entity.House;
import area.map.entity.Trunk;
import client.Account;
import client.Player;
import common.SocketManager;
import database.Database;
import guild.Guild;
import kernel.Constant;

/**
 * Creado por Locos el 30/10/2016.
 */
class HouseManager {

    fun getHouseIdByCoord(map_id: Int, cell_id: Int): House? {
        for (house in World.world.getHouses().entries)
            if (house.value.mapId.toInt() == map_id
                    && house.value.cellId == cell_id)
                return house.value
        return null
    }

    fun load(player: Player, newMapID: Int) {
        World.world.getHouses().entries.stream().filter { house -> house.value.mapId.toInt() == newMapID }.forEach { house ->
            val packet = StringBuilder()
            packet.append("P").append(house.value.id).append("|")
            if (house.value.ownerId > 0) {
                val C = World.world.getAccount(house.value.ownerId)
                // Una reference de proprietaire orpheline nunca debe injecter el palabra "undefined" en el protocolo casa.
                if (C == null)
                    packet.append(";")
                else
                    packet.append(C.pseudo).append(";")
            } else {
                packet.append(";")
            }

            if (house.value.sale > 0)//Si precio > 0
                packet.append("1")//Achetable
            else
                packet.append("0")//No achetable

            if (house.value.guildId > 0) //Casa de gremio
            {
                val G = World.world.getGuild(house.value.guildId)
                if (G != null) {
                    val Gname = G.name
                    val Gemblem = G.emblem
                    if (G.getPlayers().size < 10 && G.id > 2)//Ya no es una casa de gremio
                    {
                        Database.getDynamics().houseData!!.updateGuild(house.value, 0, 0)
                    } else {
                        //Muestra el blason para los miembro de gremio O Muestra el blason para los no miembro de gremio
                        if (player.getGuild() != null
                                && player.getGuild()!!.id == house.value.guildId
                                && house.value.canDo(Constant.H_GBLASON))//mismo gremio
                        {
                            packet.append(";").append(Gname).append(";").append(Gemblem)
                        } else if (house.value.canDo(Constant.H_OBLASON))//No de gremio/gremio-diferente
                        {
                            packet.append(";").append(Gname).append(";").append(Gemblem)
                        }
                    }
                }
            }
            SocketManager.GAME_SEND_hOUSE(player, packet.toString())

            if (house.value.ownerId == player.getAccID()) {
                val packet1 = StringBuilder()
                packet1.append("L+|").append(house.value.id).append(";").append(house.value.access).append(";")

                if (house.value.sale <= 0) {
                    packet1.append("0;").append(house.value.sale)
                } else if (house.value.sale > 0) {
                    packet1.append("1;").append(house.value.sale)
                }
                SocketManager.GAME_SEND_hOUSE(player, packet1.toString())
            }
        }
    }

    fun buy(player: Player)//Comprar una casa
    {
        val house = player.getInHouse()
        if (house == null) {
            SocketManager.GAME_SEND_MESSAGE(player, "Casa inencontrable para esta acción.")
            return
        }

        if (house.sale <= 0) {
            SocketManager.GAME_SEND_MESSAGE(player, "Esta casa no está en venta.")
            closeBuy(player)
            return
        }

        if (World.world.getHouseManager().alreadyHaveHouse(player)) {
            SocketManager.GAME_SEND_Im_PACKET(player, "132;1")
            return
        }

        val saleAccount = if (house.ownerId > 0) World.world.getAccount(house.ownerId) else player.getAccount()
        if (saleAccount == null) return
        synchronized(player) {
            synchronized(saleAccount) {
                feature.hdv.HdvSaleRuntime.requireBankAvailable(saleAccount)
                if (player.getKamas() < house.sale)
                    return

                player.setKamas(player.getKamas() - house.sale)

                var kamas = 0
                for (trunk in Trunk.getTrunksByHouse(house)) {
                    if (house.ownerId > 0)
                        trunk.moveTrunkToBank(World.world.getAccount(house.ownerId)!!)//Déplacement de objetos hacia la banco

                    kamas = (kamas + trunk.kamas).toInt()
                    trunk.kamas = 0L//Retirada kamas
                    trunk.key = "-"//ResetPass
                    trunk.ownerId = player.getAccID()//ResetOwner
                    Database.getDynamics().trunkData!!.update(trunk)
                }

                //Añade de kamas en la banco del vendeur
                if (house.ownerId > 0) {
                    val seller = World.world.getAccount(house.ownerId)
                    seller!!.addBankKamas(house.sale.toLong() + kamas)

                    if (seller!!.currentPlayer != null)//FIXME: cambio the paquete (Im)
                        SocketManager.GAME_SEND_MESSAGE(seller!!.currentPlayer!!, "Una casa que te pertenecía ha sido vendida " + house.sale + " kamas.")
                    Database.getStatics().accountData!!.update(seller)
                }

                closeBuy(player)
                SocketManager.GAME_SEND_STATS_PACKET(player)
                Database.getDynamics().houseData!!.buy(player, house)

                for (viewer in player.getCurMap().getPlayers())
                    World.world.getHouseManager().load(viewer, viewer.getCurMap().getId().toInt())
            }
        }

        Database.getStatics().playerData!!.update(player)
    }

    fun sell(P: Player, packet: String)//Vender una casa
    {
        val h = P.getInHouse() ?: return
        val price: Int
        try {
            price = packet.toInt()
        } catch (ignored: NumberFormatException) {
            return
        }
        if (h.isHouse(P, h)) {
            SocketManager.GAME_SEND_hOUSE(P, "V")
            SocketManager.GAME_SEND_hOUSE(P, "SK" + h.id + "|" + price)
            //Venta de la casa
            Database.getDynamics().houseData!!.sell(h, price)
            //Refrescar el mapa aprés la posta en venta
            for (z in P.getCurMap().getPlayers())
                load(z, z.getCurMap().getId().toInt())
        }
    }

    fun closeCode(P: Player) {
        SocketManager.GAME_SEND_KODE(P, "V")
        P.setInHouse(null)
    }

    fun closeBuy(P: Player) {
        SocketManager.GAME_SEND_hOUSE(P, "V")
    }

    fun lockIt(P: Player, packet: String) {
        val h = P.getInHouse()
        if (h != null && h.isHouse(P, h)) {
            Database.getDynamics().houseData!!.updateCode(P, h, packet)//Cambio el código
            closeCode(P)
        } else {
            closeCode(P)
        }
    }

    fun parseHouseToGuild(P: Player): String {
        var isFirst = true
        var packet = "+"
        for (house in World.world.getHouses().entries) {
            if (house.value.guildId == P.getGuild()!!.id
                    && house.value.guildRights > 0) {
                var name = ""
                val id = house.value.ownerId
                if (id != -1) {
                    val a = World.world.getAccount(id)
                    if (a != null) {
                        name = a.pseudo
                    }
                }
                if (isFirst) {
                    packet += house.key.toString() + ";"
                    // ownerId referencia un cuenta y no debe ser resuelto como GUID personaje.
                    packet += "$name;"
                    packet += (World.world.getMap(house.value.houseMapId.toShort())!!.getX().toString()
                            + ","
                            + World.world.getMap(house.value.houseMapId.toShort())!!.getY()
                            + ";")
                    packet += "0;"
                    packet += house.value.guildRights.toString()
                    isFirst = false
                } else {
                    packet += "|"
                    packet += house.key.toString() + ";"
                    // ownerId referencia un cuenta y no debe ser resuelto como GUID personaje.
                    packet += "$name;"
                    packet += (World.world.getMap(house.value.houseMapId.toShort())!!.getX().toString()
                            + ","
                            + World.world.getMap(house.value.houseMapId.toShort())!!.getY()
                            + ";")
                    packet += "0;"
                    packet += house.value.guildRights.toString()
                }
            }
        }
        return packet
    }

    fun alreadyHaveHouse(P: Player?): Boolean {
        if (P == null) return false
        for (house in World.world.getHouses().entries)
            if (house.value.ownerId == P.getAccID())
                return true
        return false
    }

    fun parseHG(P: Player, packet: String?) {
        val h = P.getInHouse()
        if (h == null || P.getGuild() == null)
            return
        if (packet != null) {
            if (packet[0] == '+') {
                //Añade en gremio
                val HouseMaxOnGuild = Math.floor((P.getGuild()!!.lvl / 10).toDouble()).toInt().toByte()
                if (houseOnGuild(P.getGuild()!!.id) >= HouseMaxOnGuild && P.getGuild()!!.id > 2) {
                    P.send("Im1151")
                    return
                }
                if (P.getGuild()!!.getPlayers().size < 10 && P.getGuild()!!.id > 2) {
                    return
                }
                Database.getDynamics().houseData!!.updateGuild(h, P.getGuild()!!.id, 0)
                parseHG(P, null)
            } else if (packet[0] == '-') {
                //Quita de la gremio
                Database.getDynamics().houseData!!.updateGuild(h, 0, 0)
                parseHG(P, null)
            } else {
                Database.getDynamics().houseData!!.updateGuild(h, h.guildId, packet.toInt())
                h.parseIntToRight(packet.toInt())
            }
        } else {
            if (h.guildId <= 0) {
                SocketManager.GAME_SEND_hOUSE(P, "G" + h.id)
            } else if (h.guildId > 0) {
                SocketManager.GAME_SEND_hOUSE(P, "G" + h.id + ";"
                        + P.getGuild()!!.name + ";"
                        + P.getGuild()!!.emblem + ";" + h.guildRights)
            }
        }
    }

    fun houseOnGuild(GuildID: Int): Byte {
        var i: Byte = 0
        for (house in World.world.getHouses().entries)
            if (house.value.guildId == GuildID)
                i++
        return i
    }

    fun leave(player: Player, packet: String) {
        val h = player.getInHouse()
        if (h == null || !h.isHouse(player, h))
            return
        val Pguid = packet.toInt()
        val Target = World.world.getPlayer(Pguid)
        if (Target == null || !Target.isOnline() || Target.getFight() != null
                || Target.getCurMap().getId() != player.getCurMap().getId())
            return
        Target.teleport(h.mapId, h.cellId)
        SocketManager.GAME_SEND_Im_PACKET(Target, "018;" + player.name)
    }

    fun getHouseByPerso(player: Player): House? {
        for (house in World.world.getHouses().entries)
            if (house.value.ownerId == player.getAccID())
                return house.value
        return null
    }

    fun removeHouseGuild(guildId: Int) {
        World.world.getHouses().entries.stream().filter { h -> h.value.guildId == guildId }.forEach { h ->
            h.value.guildRights = 0
            h.value.guildId = 0
        }
        Database.getDynamics().houseData!!.removeGuild(guildId) //Elimina las casas de gremio
    }
}
