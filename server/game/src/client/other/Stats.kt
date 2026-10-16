package client.other;

import client.Player;
import entity.monster.Monster;
import fight.spells.EffectConstant;
import guild.Guild;
import kernel.Constant;

import java.util.HashMap;
import java.util.LinkedHashMap;
import client.getTotalStats

class Stats {

    private var effects: MutableMap<Int, Int> = LinkedHashMap()

    constructor(stats: MutableMap<Int, Int>) {
        this.effects = stats
    }

    constructor(addBases: Boolean, player: Player?) {
        if (addBases) {
            this.effects[EffectConstant.STATS_ADD_PA] = if (player!!.getLevel() < 100) 6 else 7
            this.effects[EffectConstant.STATS_ADD_PM] = if (player.getLevel() == 200) 4 else 3
            this.effects[EffectConstant.STATS_ADD_PROS] = if (player.getClasse() == Constant.CLASS_ENUTROF) 120 else 100
            this.effects[EffectConstant.STATS_ADD_PODS] = 5000
            this.effects[EffectConstant.STATS_CREATURE] = 1
            this.effects[EffectConstant.STATS_ADD_INIT] = 1
        }
    }

    constructor(stats: MutableMap<Int, Int>, addBases: Boolean, player: Player?) {
        this.effects = stats
        if (addBases) {
            this.effects[EffectConstant.STATS_ADD_PA] = if (player!!.getLevel() < 100) 6 else 7
            this.effects[EffectConstant.STATS_ADD_PM] = if (player.getLevel() == 200) 4 else 3
            this.effects[EffectConstant.STATS_ADD_PROS] = if (player.getClasse() == Constant.CLASS_ENUTROF) 120 else 100
            this.effects[EffectConstant.STATS_ADD_PODS] = 5000
            this.effects[EffectConstant.STATS_CREATURE] = 1
            this.effects[EffectConstant.STATS_ADD_INIT] = 1
        }
    }

    constructor(monster: Monster.MobGrade) {
        this.effects[EffectConstant.STATS_ADD_PA] = monster.getPa()
        this.effects[EffectConstant.STATS_ADD_PM] = monster.getPm()
        this.effects[EffectConstant.STATS_ADD_VITA] = monster.getPdv()
        this.effects[EffectConstant.STATS_ADD_INIT] = monster.getInit()
        this.effects.putAll(monster.getStats().getEffects())
    }

    constructor(a: Boolean) { // Parchotage
        this.effects[EffectConstant.STATS_ADD_VITA] = 0
        this.effects[EffectConstant.STATS_ADD_SAGE] = 0
        this.effects[EffectConstant.STATS_ADD_INTE] = 0
        this.effects[EffectConstant.STATS_ADD_FORC] = 0
        this.effects[EffectConstant.STATS_ADD_CHAN] = 0
        this.effects[EffectConstant.STATS_ADD_AGIL] = 0
    }

    constructor() {
        this.effects = HashMap()
    }

    constructor(guild: Guild?) { // Stats recaudador in pelea
        if (guild != null) {
            this.effects[EffectConstant.STATS_ADD_SAGE] = guild.getStats(EffectConstant.STATS_ADD_SAGE)
            this.effects[EffectConstant.STATS_ADD_FORC] = guild.lvl
            this.effects[EffectConstant.STATS_ADD_INTE] = guild.lvl
            this.effects[EffectConstant.STATS_ADD_CHAN] = guild.lvl
            this.effects[EffectConstant.STATS_ADD_AGIL] = guild.lvl
            val floor = Math.floor((guild.lvl / 2).toDouble()).toInt()
            this.effects[EffectConstant.STATS_ADD_RP_NEU] = floor
            this.effects[EffectConstant.STATS_ADD_RP_FEU] = floor
            this.effects[EffectConstant.STATS_ADD_RP_EAU] = floor
            this.effects[EffectConstant.STATS_ADD_RP_AIR] = floor
            this.effects[EffectConstant.STATS_ADD_RP_TER] = floor
            this.effects[EffectConstant.STATS_ADD_AFLEE] = floor
            this.effects[EffectConstant.STATS_ADD_MFLEE] = floor
        }
    }

    fun getEffects(): MutableMap<Int, Int> {
        return this.effects
    }

    fun get(id: Int): Int {
        return if (this.effects[id] == null) 0 else this.effects[id]!!
    }

    fun addOneStat(id: Int, `val`: Int): Int {
        var id = id
        if (id == 121) id = EffectConstant.STATS_ADD_DOMA
        if (this.effects[id] == null || this.effects[id] == 0) {
            this.effects[id] = `val`
        } else {
            val newVal = (this.effects[id]!! + `val`)
            if (newVal <= 0) {
                this.effects.remove(id)
                return 0
            } else this.effects[id] = newVal
        }
        if (this.effects.containsKey(id)) {
            return this.effects[id]!!
        } else {
            return 0
        }
    }

    fun isSameStats(other: Stats): Boolean { //Compara uniquement los stats de el objeto sin los degat de el arma

        if (this.effects.size == 0 && other.getEffects().size == 0) {
            return true
        } else {
            for ((key, value) in this.effects.entries) {
                //Si la stat no existe en el otro mapa
                if (other.getEffects()[key] == null)
                    return false
                //Si la stat existe pero no ha la méme valor
                if (other.getEffects()[key]!!.compareTo(value) != 0)
                    return false
            }
            for ((key, value) in other.getEffects().entries) {
                //Si la stat no existe en el otro mapa
                if (this.effects[key] == null)
                    return false
                //Si la stat existe pero no ha la méme valor
                if (this.effects[key]!!.compareTo(value) != 0)
                    return false
            }
            return true
        }
    }

    fun parseToItemSetStats(): String {
        val str = StringBuilder()
        if (this.effects.isEmpty())
            return ""
        for ((key, value) in this.effects.entries) {
            if (value > 0) {
                if (str.isNotEmpty())
                    str.append(",")
                str.append(Integer.toHexString(key)).append("#").append(Integer.toHexString(value)).append("#0#0")
            }
        }
        return str.toString()
    }

    fun getEffect(id: Int): Int {

        var `val` = if (this.effects[id] == null) 0 else this.effects[id]!!

        when (id) {
            EffectConstant.STATS_ADD_SAGE ->
                if (this.effects[EffectConstant.STATS_REM_SAGE] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_SAGE]!!
            EffectConstant.STATS_ADD_AFLEE -> {
                if (this.effects[EffectConstant.STATS_REM_AFLEE] != null)
                    `val` -= getEffect(EffectConstant.STATS_REM_AFLEE)
                if (this.effects[EffectConstant.STATS_ADD_SAGE] != null)
                    `val` += getEffect(EffectConstant.STATS_ADD_SAGE) / 4
            }
            EffectConstant.STATS_ADD_MFLEE -> {
                if (this.effects[EffectConstant.STATS_REM_MFLEE] != null)
                    `val` -= getEffect(EffectConstant.STATS_REM_MFLEE)
                if (this.effects[EffectConstant.STATS_ADD_SAGE] != null)
                    `val` += getEffect(EffectConstant.STATS_ADD_SAGE) / 4
            }
            EffectConstant.STATS_ADD_INIT ->
                if (this.effects[EffectConstant.STATS_REM_INIT] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_INIT]!!
            EffectConstant.STATS_ADD_CC ->
                if (this.effects[EffectConstant.STATS_REM_CC] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_CC]!!
            EffectConstant.STATS_CREATURE ->
                if (this.effects[EffectConstant.STATS_REM_INVO] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_INVO]!!
            EffectConstant.STATS_RETDOM ->
                if (this.effects[EffectConstant.STATS_REM_RENVOI] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_RENVOI]!!
            EffectConstant.STATS_ADD_SOIN ->
                if (this.effects[EffectConstant.STATS_REM_SOIN] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_SOIN]!!
            EffectConstant.STATS_TRAPPER ->
                if (this.effects[EffectConstant.STATS_REM_TRAPPER] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_TRAPPER]!!
            EffectConstant.STATS_TRAPDOM ->
                if (this.effects[EffectConstant.STATS_REM_TRAPDOM] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_TRAPDOM]!!
            EffectConstant.STATS_ADD_AGIL ->
                if (this.effects[EffectConstant.STATS_REM_AGIL] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_AGIL]!!
            EffectConstant.STATS_ADD_FORC ->
                if (this.effects[EffectConstant.STATS_REM_FORC] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_FORC]!!
            EffectConstant.STATS_ADD_CHAN ->
                if (this.effects[EffectConstant.STATS_REM_CHAN] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_CHAN]!!
            EffectConstant.STATS_ADD_INTE ->
                if (this.effects[EffectConstant.STATS_REM_INTE] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_INTE]!!
            EffectConstant.STATS_ADD_PA -> {
                if (this.effects[EffectConstant.STATS_ADD_PA2] != null)
                    `val` += this.effects[EffectConstant.STATS_ADD_PA2]!!
                if (this.effects[EffectConstant.STATS_REM_PA] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_PA]!!
                if (this.effects[EffectConstant.STATS_REM_PA2] != null)//No esquivable
                    `val` -= this.effects[EffectConstant.STATS_REM_PA2]!!
                if (this.effects[EffectConstant.STATS_REM_PA3] != null)//No esquivable
                    `val` -= this.effects[EffectConstant.STATS_REM_PA3]!!
            }
            EffectConstant.STATS_ADD_PM -> {
                if (this.effects[EffectConstant.STATS_ADD_PM2] != null)
                    `val` += this.effects[EffectConstant.STATS_ADD_PM2]!!
                if (this.effects[EffectConstant.STATS_REM_PM] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_PM]!!
                if (this.effects[EffectConstant.STATS_REM_PM2] != null)//No esquivable
                    `val` -= this.effects[EffectConstant.STATS_REM_PM2]!!
            }
            EffectConstant.STATS_ADD_EC ->
                if (this.effects[EffectConstant.STATS_ADD_EC] != null)
                    `val` = this.effects[EffectConstant.STATS_ADD_EC]!!
            EffectConstant.STATS_ADD_PO ->
                if (this.effects[EffectConstant.STATS_REM_PO] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_PO]!!
            EffectConstant.STATS_ADD_VITA ->
                if (this.effects[EffectConstant.STATS_REM_VITA] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_VITA]!!
            EffectConstant.STATS_ADD_VIE ->
                `val` = EffectConstant.STATS_ADD_VIE
            EffectConstant.STATS_ADD_DOMA ->
                if (this.effects[EffectConstant.STATS_REM_DOMA] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_DOMA]!!
            EffectConstant.STATS_ADD_DOMA2 ->
                if (this.effects[EffectConstant.STATS_ADD_DOMA2] != null)
                    `val` += this.effects[EffectConstant.STATS_ADD_DOMA2]!!
            EffectConstant.STATS_ADD_PODS ->
                if (this.effects[EffectConstant.STATS_REM_PODS] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_PODS]!!
            EffectConstant.STATS_ADD_PROS ->
                if (this.effects[EffectConstant.STATS_REM_PROS] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_PROS]!!
            EffectConstant.STATS_ADD_R_TER ->
                if (this.effects[EffectConstant.STATS_REM_R_TER] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_R_TER]!!
            EffectConstant.STATS_ADD_R_EAU ->
                if (this.effects[EffectConstant.STATS_REM_R_EAU] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_R_EAU]!!
            EffectConstant.STATS_ADD_R_AIR ->
                if (this.effects[EffectConstant.STATS_REM_R_AIR] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_R_AIR]!!
            EffectConstant.STATS_ADD_R_FEU ->
                if (this.effects[EffectConstant.STATS_REM_R_FEU] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_R_FEU]!!
            EffectConstant.STATS_ADD_R_NEU ->
                if (this.effects[EffectConstant.STATS_REM_R_NEU] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_R_NEU]!!
            EffectConstant.STATS_ADD_RP_TER ->
                if (this.effects[EffectConstant.STATS_REM_RP_TER] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_RP_TER]!!
            EffectConstant.STATS_ADD_RP_EAU ->
                if (this.effects[EffectConstant.STATS_REM_RP_EAU] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_RP_EAU]!!
            EffectConstant.STATS_ADD_RP_AIR ->
                if (this.effects[EffectConstant.STATS_REM_RP_AIR] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_RP_AIR]!!
            EffectConstant.STATS_ADD_RP_FEU ->
                if (this.effects[EffectConstant.STATS_REM_RP_FEU] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_RP_FEU]!!
            EffectConstant.STATS_ADD_RP_NEU ->
                if (this.effects[EffectConstant.STATS_REM_RP_NEU] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_RP_NEU]!!
            EffectConstant.STATS_ADD_FLEE ->
                if (this.effects[EffectConstant.STATS_REM_FLEE] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_FLEE]!!
            EffectConstant.STATS_ADD_TACKLE ->
                if (this.effects[EffectConstant.STATS_REM_TACKLE] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_TACKLE]!!
            EffectConstant.STATS_ADD_FINALDMG ->
                if (this.effects[EffectConstant.STATS_REM_FINALDMG] != null)
                    `val` -= this.effects[EffectConstant.STATS_REM_FINALDMG]!!
            EffectConstant.STATS_ADD_MAITRISE ->
                if (this.effects[EffectConstant.STATS_ADD_MAITRISE] != null)
                    `val` = this.effects[EffectConstant.STATS_ADD_MAITRISE]!!
            EffectConstant.STATS_SPELL_ADD_PO ->
                if (this.effects[EffectConstant.STATS_SPELL_ADD_PO] != null)
                    `val` = this.effects[EffectConstant.STATS_SPELL_ADD_PO]!!
            EffectConstant.STATS_SPELL_REM_PA ->
                if (this.effects[EffectConstant.STATS_SPELL_REM_PA] != null)
                    `val` = this.effects[EffectConstant.STATS_SPELL_REM_PA]!!
            EffectConstant.STATS_SPELL_ADD_LAUNCH ->
                if (this.effects[EffectConstant.STATS_SPELL_ADD_LAUNCH] != null)
                    `val` = this.effects[EffectConstant.STATS_SPELL_ADD_LAUNCH]!!
            EffectConstant.STATS_SPELL_ADD_PER_TARGET ->
                if (this.effects[EffectConstant.STATS_SPELL_ADD_PER_TARGET] != null)
                    `val` = this.effects[EffectConstant.STATS_SPELL_ADD_PER_TARGET]!!
        }

        return `val`
    }

    fun getMap(): MutableMap<Int, Int> {
        return this.effects
    }

    fun equilibreStat(statadd: Int, statrem: Int, player: Player, fullMorph: Map<String, String>, test: String) {
        if (player.getTotalStats().getEffect(statadd) == fullMorph[test]!!.toInt()) {
        } else if (player.getTotalStats().getEffect(statadd) > fullMorph[test]!!.toInt()) {
            this.addOneStat(statrem, player.getTotalStats().getEffect(statadd) - fullMorph[test]!!.toInt())
        } else {
            this.addOneStat(statadd, fullMorph[test]!!.toInt() - player.getTotalStats().getEffect(statadd))
        }
    }

    companion object {
        @JvmStatic
        fun cumulStat(s1: Stats, s2: Stats): Stats {
            val effets = HashMap<Int, Int>()
            for (a in 0..Constant.MAX_EFFECTS_ID) {
                if (s1.effects[a] == null && s2.effects[a] == null)
                    continue

                var som = 0
                if (s1.effects[a] != null)
                    som += s1.effects[a]!!
                if (s2.effects[a] != null)
                    som += s2.effects[a]!!

                effets[a] = som
            }
            return Stats(effets, false, null)
        }

        @JvmStatic
        fun cumulStatFight(s1: Stats, s2: Stats): Stats {
            val effets = HashMap<Int, Int>()
            for (a in 0..Constant.MAX_EFFECTS_ID) {
                if ((s1.effects[a] == null || s1.effects[a] == 0)
                        && (s2.effects[a] == null || s2.effects[a] == 0))
                    continue
                var som = 0
                if (s1.effects[a] != null)
                    som += s1.effects[a]!!
                if (s2.effects[a] != null)
                    som += s2.effects[a]!!
                effets[a] = som
            }
            return Stats(effets, false, null)
        }
    }
}
