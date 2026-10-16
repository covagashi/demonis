package guild

import org.joda.time.Days
import org.joda.time.LocalDate
import client.Player
import database.Database
import kernel.Constant

import java.util.TreeMap
import client.addXp

/**
 * Creado por Locos el 31/01/2017
 **/
class GuildMember(val player: Player, val guild: Guild, rank: Int, xpGave: Long, xpGive: Byte, rights: Int, lastCo: String?) {

    var rank: Int = rank
    var xpGave: Long = xpGave
        private set
    private var xpGive: Byte = xpGive
    var rights: Int = rights
        private set
    var lastCo: String? = lastCo
    private val haveRights = TreeMap<Int, Boolean>()

    init {
        this.parseIntToRight(this.rights)
    }

    fun getPlayerId(): Int {
        return player.id
    }

    fun getName(): String {
        return player.name!!
    }

    fun getAlign(): Int {
        return player._align.toInt()
    }

    fun getGfx(): Int {
        return player.gfxId
    }

    fun getLvl(): Int {
        return player.level
    }

    fun getXpGive(): Int {
        return xpGive.toInt()
    }

    fun giveXpToGuild(xp: Long) {
        this.xpGave += xp
        this.guild.addXp(xp)
    }

    fun parseRights(): String {
        return Integer.toString(this.rights, 36)
    }

    fun getHoursFromLastCo(): Int {
        val split = this.lastCo!!.javaSplit("~")
        val localDate = LocalDate(Integer.parseInt(split[0]), Integer.parseInt(split[1]), Integer.parseInt(split[2]))
        return Days.daysBetween(localDate, LocalDate()).days * 24
    }

    fun canDo(rightValue: Int): Boolean {
        if (this.rights == 1)
            return true
        val allowed = this.haveRights[rightValue]
        return allowed != null && allowed
    }

    fun setAllRights(rank: Int, xp: Byte, right: Int, perso: Player) {
        var rank = rank
        var xp = xp
        var right = right
        if (rank == -1) rank = this.rank
        if (xp < 0) xp = this.xpGive
        if (xp > 90) xp = 90
        if (right == -1) right = this.rights

        this.rank = rank
        this.xpGive = xp

        if (rank == 1)
            right = 1

        if (right != this.rights && right != 1) //Vérifie si les droits sont pareille ou si des droits de meneur; pour ne pas faire la conversion pour rien
            this.parseIntToRight(right)
        this.rights = right

        Database.getDynamics().guildMemberData.update(perso)
        Database.getDynamics().guildMemberData.update(this.player)
    }



    private fun initRights() {
        for (right in Constant.G_RIGHTS) {
            this.haveRights[right] = false
        }
    }

    private fun parseIntToRight(total: Int) {
        this.haveRights.clear()
        this.initRights()
        if (total == 1)
            return

        // Cada derecho es un bit independant del máscara transmitido por el cliente.
        for (right in Constant.G_RIGHTS)
            this.haveRights[right] = (total and right) == right
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

