package guild

import client.Player
import database.Database
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import game.world.World

import java.util.HashMap
import java.util.TreeMap
import client.levelUp

class Guild {

    val id: Int
    var xp: Long = 0
        private set
    val date: Long
    var name: String = ""
    val emblem: String
    private var _announce: String = ""
    private var _announceAuthor: String = ""
    private var _announceDate = 0L
    private var _note: String = ""
    private var _noteAuthor: String = ""
    private var _noteDate = 0L
    var lvl: Int = 0
        private set
    var capital: Int = 0
    var nbCollectors: Int = 0
    private val memberMap = TreeMap<Int, GuildMember>()
    val spells = HashMap<Int, SpellGrade?>() // <Id, Nivel>
    private val statsMap = HashMap<Int, Int>() // <Efecto, Quantity>
    val delayCollectors = HashMap<Short, Long>()

    constructor(name: String, emblem: String) {
        this.id = Database.getStatics().guildData.getNextId()
        this.name = name
        this.emblem = emblem
        this.lvl = 1
        this.xp = 0
        this.date = System.currentTimeMillis()
        this.decompileSpell("462;0|461;0|460;0|459;0|458;0|457;0|456;0|455;0|454;0|453;0|452;0|451;0|")
        this.decompileStats("176;100|158;1000|124;100|")
        this._announce = ""
    }

    constructor(id: Int, name: String, emblem: String, lvl: Int, xp: Long, capital: Int, nbCollectors: Int, sorts: String, stats: String, date: Long, announce: String) {
        this.id = id
        this.name = name
        this.emblem = emblem
        this.xp = xp
        this.lvl = lvl
        this.capital = capital
        this.nbCollectors = nbCollectors
        this.date = date
        this.decompileSpell(sorts)
        this.decompileStats(stats)
        this._announce = announce
    }

    fun addMember(id: Int, r: Int, pXp: Byte, x: Long, ri: Int, lastCo: String): GuildMember? {
        val player = World.world.getPlayer(id) ?: return null
        val guildMember = GuildMember(player, this, r, x, pXp, ri, lastCo)
        this.memberMap[id] = guildMember
        player.guildMember = guildMember
        return guildMember
    }

    fun addNewMember(player: Player): GuildMember {
        val guildMember = GuildMember(player, this, 0, 0, 0.toByte(), 0, player.account!!.lastConnectionDate)
        this.memberMap[player.id] = guildMember
        player.guildMember = guildMember
        return guildMember
    }

    fun getAnnounce(): String {
        return this._announce
    }

    fun setAnnounce(texte: String?) {
        this._announce = texte ?: ""
    }

    fun setAnnounce(texte: String?, author: String?, date: Long) {
        this._announce = texte ?: ""
        this._announceAuthor = author ?: ""
        this._announceDate = date
    }

    fun getAnnounceAuthor(): String {
        return this._announceAuthor
    }

    fun getAnnounceDate(): Long {
        return this._announceDate
    }

    fun getNote(): String {
        return this._note
    }

    fun setNote(texte: String?, author: String?, date: Long) {
        this._note = texte ?: ""
        this._noteAuthor = author ?: ""
        this._noteDate = date
    }

    fun getNoteAuthor(): String {
        return this._noteAuthor
    }

    fun getNoteDate(): Long {
        return this._noteDate
    }

    fun getStats(): Map<Int, Int> {
        return statsMap
    }

    fun boostSpell(id: Int) {
        val SS = this.spells[id]
        if (SS != null && SS.level == 5)
            return
        this.spells[id] = if (SS == null) World.world.getSort(id)!!.getStatsByLevel(1) else World.world.getSort(id)!!.getStatsByLevel(SS.level + 1)
    }

    fun unBoostSpell(id: Int): Boolean {
        val SS = this.spells[id]
        if (SS != null) {
            this.capital += 5 * SS.level
            this.spells[id] = null
            return true
        }
        return false
    }

    fun haveTenMembers(): Boolean {
        return this.id == 1 || this.id == 2 || (this.memberMap.size >= 10)
    }

    fun getPlayers(): List<Player> {
        return this.memberMap.values.filter { guildMember -> guildMember.player != null }.map { it.player }
    }

    fun getMembers(): MutableCollection<GuildMember> {
        return this.memberMap.values
    }

    fun getMember(id: Int): GuildMember? {
        val guildMember = this.memberMap[id]
        if (guildMember == null)
            Database.getDynamics().guildMemberData.load(id)
        return if (this.memberMap[id] == null) this.memberMap[id] else guildMember
    }

    fun removeMember(player: Player) {
        val house = World.world.houseManager.getHouseByPerso(player)
        if (house != null)
            if (World.world.houseManager.houseOnGuild(this.id) > 0)
                Database.getDynamics().houseData.updateGuild(house, 0, 0)

        this.memberMap.remove(player.id)
        Database.getDynamics().guildMemberData.delete(player.id)
    }

    fun addXp(xp: Long) {
        this.xp += xp
        while (this.xp >= World.world.getGuildXpMax(this.lvl) && this.lvl < 200) this.levelUp()
    }

    private fun levelUp() {
        this.lvl++
        this.capital += 5
    }

    private fun decompileSpell(spells: String) {
        for (split in spells.javaSplit("|"))
            this.spells[Integer.parseInt(split.javaSplit(";")[0])] = World.world.getSort(Integer.parseInt(split.javaSplit(";")[0]))!!.getStatsByLevel(Integer.parseInt(split.javaSplit(";")[1]))
    }

    fun compileSpell(): String {
        if (this.spells.isEmpty())
            return ""

        val toReturn = StringBuilder()
        var isFirst = true

        for (curSpell in this.spells.entries) {
            if (!isFirst)
                toReturn.append("|")
            toReturn.append(curSpell.key).append(";").append(if (curSpell.value == null) 0 else curSpell.value!!.level)
            isFirst = false
        }

        return toReturn.toString()
    }

    private fun decompileStats(statsStr: String) {
        for (split in statsStr.javaSplit("|"))
            this.statsMap[Integer.parseInt(split.javaSplit(";")[0])] = Integer.parseInt(split.javaSplit(";")[1])
    }

    fun compileStats(): String {
        if (this.statsMap.isEmpty())
            return ""

        val toReturn = StringBuilder()
        var isFirst = true

        for (curStats in this.statsMap.entries) {
            if (!isFirst)
                toReturn.append("|")

            toReturn.append(curStats.key).append(";").append(curStats.value)

            isFirst = false
        }

        return toReturn.toString()
    }

    fun upgradeStats(id: Int, add: Int) {
        this.statsMap[id] = (this.statsMap[id]!! + add)
    }

    fun resetStats(id: Int): Int {
        val quantity = this.statsMap[id]!!
        this.statsMap[id] = 0
        return quantity
    }

    fun getStats(id: Int): Int {
        return statsMap[id]!!
    }

    //region Parsea paquete
    fun parseCollectorToGuild(): String {
        // Le client 1.43.7 attend exactement sept champs numeriques avant les couples sort;niveau.
        return (100 * lvl).toString() + "|" + lvl + "|" + getStats(158) + "|" + getStats(176) + "|" + getStats(124) + "|" + nbCollectors + "|" + capital + "|" + compileSpell()
    }

    fun parseQuestionTaxCollector(): String {
        return "1" + ';' + name + ',' + getStats(EffectConstant.STATS_ADD_PODS) + ',' + getStats(EffectConstant.STATS_ADD_PROS) + ',' + getStats(EffectConstant.STATS_ADD_SAGE) + ',' + nbCollectors
    }

    fun parseMembersToGM(): String {
        val str = StringBuilder()
        for (GM in this.memberMap.values) {
            var online = "0"
            if (GM.player != null)
                if (GM.player.isOnline)
                    online = "1"
            if (str.length != 0)
                str.append("|")
            str.append(GM.getPlayerId()).append(";")
            str.append(GM.getName()).append(";")
            str.append(GM.getLvl()).append(";")
            str.append(GM.getGfx()).append(";")
            str.append(GM.rank).append(";")
            str.append(GM.xpGave).append(";")
            str.append(GM.getXpGive()).append(";")
            str.append(GM.rights).append(";")
            str.append(online).append(";")
            str.append(GM.getAlign()).append(";")
            str.append(GM.getHoursFromLastCo())
        }
        return str.toString()
    }

    //endregion
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

