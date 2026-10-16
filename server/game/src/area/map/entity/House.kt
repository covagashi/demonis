/*
Versión: 1.5.1 / corrective 1.0.46
Author: Demonis contributor
Script/File: House.java
Descripción: Gestiona el acceso, la propiedad y los derechos de casas con contrôles nulos y máscara de derechos fiable.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Demonis 1.43.7
*/
package area.map.entity

import client.Player
import common.SocketManager
import game.world.World
import kernel.Constant

import java.util.ArrayList
import java.util.TreeMap
import client.teleport

class House(val id: Int, val mapId: Short, val cellId: Int, val houseMapId: Int, val houseCellId: Int, houseMaps: String, val saleBase: Long) {

    var ownerId: Int = 0
    var sale: Int = 0
    var guildId: Int = 0
    var guildRights: Int = 0
        set(guildRights) {
            field = guildRights
            parseIntToRight(guildRights)
        }
    var access: Int = 0
    var key: String? = null
    private val houseMaps = ArrayList<Short>()
    //Derechos de chaques casas
    private val haveRight = TreeMap<Int, Boolean>()

    init {
        for (str in houseMaps.javaSplit(";")) {
            try {
                this.houseMaps.add(java.lang.Short.parseShort(str))
            } catch (ignored: Exception) {
            }
        }
        this.houseMaps.trimToSize()
    }

    fun getHouseMaps(): ArrayList<Short> {
        return houseMaps
    }

    fun open(P: Player, packet: String?, isHome: Boolean)//Ouvrir une maison ;o
    {
        // El appartenance a un grupo nunca contourne el código de la casa.
        val codeMatches = packet != null && packet == this.key
        if ((!this.canDo(Constant.H_OCANTOPEN) && codeMatches) || isHome) {
            P.teleport(this.houseMapId.toShort(), this.houseCellId)
            World.world.houseManager.closeCode(P)
        } else//Malos código o acceso extérieur prohibido
        {
            SocketManager.GAME_SEND_KODE(P, "KE")
            SocketManager.GAME_SEND_KODE(P, "V")
        }
    }

    fun setGuildRightsWithParse(guildRights: Int) {
        this.guildRights = guildRights
    }

    fun enter(P: Player) {//Entrar en la casa
        if (P.fight != null || P.exchangeAction != null)
            return
        if (this.ownerId == P.accID || (P.guild != null && P.guild!!.id == this.guildId && canDo(Constant.H_GNOCODE)))//Es su casa o méme gremio + derechos entrar sin pass
            open(P, "-", true)
        else if (this.ownerId > 0) //Una nadie otro la comprar, hay que el código para volver
            SocketManager.GAME_SEND_KODE(P, "CK0|8")//8 siendo el número de cifra del código
        else if (this.ownerId == 0)//Casa no comprar, pero achetable, se puede volver sin código
            open(P, "-", false)
    }

    fun buyIt(P: Player)//Comprar una casa
    {
        val h = P.inHouse
        // El diálogo de compra  debe ser abierto que para una casa effectivement en venta.
        if (h == null || h.sale <= 0) return
        val str = "CK" + h.id + "|" + h.sale//ID + Precio
        SocketManager.GAME_SEND_hOUSE(P, str)
    }

    fun sellIt(P: Player)//Vender una casa
    {
        val h = P.inHouse
        if (h != null && isHouse(P, h)) {
            val str = "CK" + h.id + "|" + h.sale//ID + Precio
            SocketManager.GAME_SEND_hOUSE(P, str)
        }
    }

    fun isHouse(P: Player?, h: House?): Boolean//Saber Si es su casa
    {
        return P != null && h != null && h.ownerId == P.accID
    }

    fun lock(P: Player) {
        SocketManager.GAME_SEND_KODE(P, "CK1|8")
    }

    fun canDo(rightValue: Int): Boolean {
        return java.lang.Boolean.TRUE == haveRight[rightValue]
    }

    private fun initRight() {
        haveRight[Constant.H_GBLASON] = false
        haveRight[Constant.H_OBLASON] = false
        haveRight[Constant.H_GNOCODE] = false
        haveRight[Constant.H_OCANTOPEN] = false
        haveRight[Constant.C_GNOCODE] = false
        haveRight[Constant.C_OCANTOPEN] = false
        haveRight[Constant.H_GREPOS] = false
        haveRight[Constant.H_GTELE] = false
    }

    fun parseIntToRight(total: Int) {
        // Los derechos de casa su de bits indépendants en un máscara entero.
        haveRight.clear()
        initRight()
        if (total <= 1) return

        for (right in ArrayList(haveRight.keys)) {
            haveRight[right] = (total and right) == right
        }
    }

}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

