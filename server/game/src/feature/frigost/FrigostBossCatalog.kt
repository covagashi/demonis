package feature.frigost

import java.util.Collections
import java.util.LinkedHashMap

object FrigostBossCatalog {

    const val ROYALMOUTH = 4104
    const val MANSOT_ROYAL = 4110
    const val BEN_LE_RIPATE = 4123
    const val OBSIDIANTRE = 4129
    const val TENGU_GIVREFOUX = 4135
    const val FUJI_GIVREFOUX = 4136
    const val KORRIANDRE = 4143
    const val KOLOSSO = 4150
    const val PROFESSEUR_XA = 4151
    const val GLOURSELESTE = 4159
    const val GROLLOUM = 4166
    const val NILEZA = 4172
    const val KLIME = 4178
    const val SYLARGH = 4185
    const val MISSIZ_FRIZZ = 4191
    const val COMTE_HAREBOURG = 4197

    const val YOKAI_GIVREFOUX = 4132
    const val YOMI_GIVREFOUX = 4134
    const val HAMRACK = 4198
    const val POUGNETTE = 4201

    const val MAP_ROYALMOUTH = 14000
    const val MAP_MANSOT_ROYAL = 14001
    const val MAP_BEN_LE_RIPATE = 14002
    const val MAP_OBSIDIANTRE = 14003
    const val MAP_TENGU_GIVREFOUX = 14004
    const val MAP_KORRIANDRE = 14005
    const val MAP_KOLOSSO = 14006
    const val MAP_GLOURSELESTE = 14007
    const val MAP_SAKAI = 14008
    const val MAP_KLIME = 31420
    const val MAP_MISSIZ_FRIZZ = 31423
    const val MAP_NILEZA = 31426
    const val MAP_SYLARGH = 31429
    const val MAP_COMTE_HAREBOURG = 31432

    private val BOSS_NAMES: Map<Int, String>

    init {
        val names = LinkedHashMap<Int, String>()
        names.put(ROYALMOUTH, "Royalmouth")
        names.put(MANSOT_ROYAL, "Mansot Royal")
        names.put(BEN_LE_RIPATE, "Ben le Ripate")
        names.put(OBSIDIANTRE, "Obsidiantre")
        names.put(TENGU_GIVREFOUX, "Tengu Givrefoux")
        names.put(FUJI_GIVREFOUX, "Fuji Givrefoux")
        names.put(KORRIANDRE, "Korriandre")
        names.put(KOLOSSO, "Kolosso")
        names.put(PROFESSEUR_XA, "Professeur Xa")
        names.put(GLOURSELESTE, "Glourséleste")
        names.put(GROLLOUM, "Grolloum")
        names.put(NILEZA, "Nileza")
        names.put(KLIME, "Klime")
        names.put(SYLARGH, "Sylargh")
        names.put(MISSIZ_FRIZZ, "Missiz Frizz")
        names.put(COMTE_HAREBOURG, "Comte Harebourg")
        BOSS_NAMES = Collections.unmodifiableMap(names)
    }

    @JvmStatic
    fun isBoss(monsterTemplateId: Int): Boolean = BOSS_NAMES.containsKey(monsterTemplateId)

    @JvmStatic
    fun getName(monsterTemplateId: Int): String = BOSS_NAMES.getOrDefault(monsterTemplateId, "Boss Frigost " + monsterTemplateId)

    @JvmStatic
    fun getBossNames(): Map<Int, String> = BOSS_NAMES
}
