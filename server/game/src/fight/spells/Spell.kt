package fight.spells

import java.util.HashMap

class Spell(aspellID: Int, name: String, aspriteID: Int,
            aspriteInfos: String, type: Int, duration: Int) {

    var name: String? = null
    var spellID: Int = 0
    var spriteID: Int = 0
    var spriteInfos: String? = null
    private val SpellGrade = HashMap<Int, SpellGrade>()

    var type: Int = 0
    var duration: Int = 0
        private set

    init {
        this.spellID = aspellID
        this.name = name
        this.spriteID = aspriteID
        this.spriteInfos = aspriteInfos
        this.duration = duration
        this.type = type
    }

    fun setInfos(aspriteID: Int, aspriteInfos: String, type: Int, duration: Int) {
        spriteID = aspriteID
        spriteInfos = aspriteInfos
        this.type = type
        this.duration = duration
    }

    fun getStatsByLevel(lvl: Int): SpellGrade? {
        return SpellGrade[lvl]
    }

    val sortsStats: Map<Int, SpellGrade>
        get() = SpellGrade

    fun getSpellGrade(lvl: Int): SpellGrade? {
        return SpellGrade[lvl]
    }

    fun addSortStats(lvl: Int?, stats: SpellGrade) {
        if (SpellGrade[lvl] != null)
            SpellGrade.remove(lvl)
        SpellGrade[lvl!!] = stats
    }
}
