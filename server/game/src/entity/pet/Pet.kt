package entity.pet

import common.Formulas
import game.world.World
import kernel.Constant

import java.util.ArrayList
import java.util.HashMap


class Pet(val templateId: Int, val type: Int, val gap: String, val statsUp: String, val max: Int,
          val gain: Int, Dtemplate: Int, val epo: Int, val chenilCertificat: Int, private val jet: String) {

    //0 no mange nada, 1 mange de creatures, 2 mange de objetos, 3 mange un grupo de objeto, 4 Difficulty Eater.
    //gap : En hora 5,72 si tipo = 2 o 3
    val deadTemplate: Int = Dtemplate
    private val categ = HashMap<Int, ArrayList<Int>>()    // si type 3 StatID|categID#categID;StatID2| ...
    private val template = HashMap<Int, ArrayList<Int>>()    // si type 2 StatID|templateId#templateId#;StatID2| ...
    private val monster = HashMap<Int, ArrayList<Map<Int, Int>>>()    // si type 1 StatID|monsterID,qua#monsterID,qua;StatID2|monsterID,qua#monsterID,qua ...

    init {
        decompileStatsUpItem()
    }

    fun getChenilCertificatId(): Int {
        return this.chenilCertificat
    }

    fun getPetFromChenilCertificat(CertificatID: Int): Pet? {
        for (pet in World.world.getPets()!!) {
            if (pet.getChenilCertificatId() == CertificatID)
                return pet
        }
        return null
    }

    fun getMonsters(): Map<Int, ArrayList<Map<Int, Int>>> {
        return this.monster
    }

    fun getNumbMonster(StatID: Int, monsterID: Int): Double {
        for (ID in this.monster.entries) {
            if (ID.key == StatID) {
                for (entry in ID.value) {
                    for (monsterEntry in entry.entries) {
                        if (monsterEntry.key == monsterID) {
                            val test = (monsterEntry.value.toDouble() / 10.0)
                            return test
                        }
                    }
                }
            }
        }
        return 0.0
    }

    fun decompileStatsUpItem() {
        if (this.type == 3 || this.type == 2) {
            if (this.statsUp.contains(";"))//Varios stats
            {
                for (cut in this.statsUp.javaSplit(";"))//Se corta b2|41#49#62 luego 70|63#64
                {
                    val cut2 = cut.javaSplit("|")
                    val statsID = Integer.parseInt(cut2[0], 16)
                    val ar = ArrayList<Int>()

                    for (categ in cut2[1].javaSplit("#")) {
                        val categID = Integer.parseInt(categ)
                        ar.add(categID)
                    }
                    if (this.type == 3)
                        this.categ[statsID] = ar
                    if (this.type == 2)
                        this.template[statsID] = ar
                }

            } else
            //Un único stats
            {
                val cut2 = this.statsUp.javaSplit("|")//Se corta b2 luego 41#49#62
                val statsID = Integer.parseInt(cut2[0], 16)
                val ar = ArrayList<Int>()
                for (categ in cut2[1].javaSplit("#")) {
                    val categID = Integer.parseInt(categ)
                    ar.add(categID)
                }
                if (this.type == 3)
                    this.categ[statsID] = ar
                if (this.type == 2)
                    this.template[statsID] = ar
            }
        } else if (this.type == 1) //StatID|monsterID,qua#monsterID,qua;StatID2|monsterID,qua#monsterID,qua
        {
            if (this.statsUp.contains(";"))//Varios stats
            {
                for (cut in this.statsUp.javaSplit(";"))//Se corta
                {
                    val cut2 = cut.javaSplit("|")
                    val statsID = Integer.parseInt(cut2[0], 16)
                    val ar = ArrayList<Map<Int, Int>>()
                    for (soustotal in cut2[1].javaSplit("#")) {
                        var monsterID = 0
                        var qua = 0
                        for (Iqua in soustotal.javaSplit(",")) {
                            if (monsterID == 0) {
                                monsterID = Integer.parseInt(Iqua)
                            } else {
                                qua = Integer.parseInt(Iqua)
                                val Mqua = HashMap<Int, Int>()
                                Mqua[monsterID] = qua
                                ar.add(Mqua)
                                this.monster[statsID] = ar
                                monsterID = 0
                            }
                        }
                    }
                }
            } else
            //Un único stats 8a|64,50#65,50#68,50#72,50#96,50#97,40#99,40#179,40#182,10#181,10#180,1
            {
                val cut2 = this.statsUp.javaSplit("|")//Se corta 8a luego 64,50#65,50#68,50#72,50#96,50#97,40#99,40#179,40#182,10#181,10#180,1
                val statsID = Integer.parseInt(cut2[0], 16)
                val ar = ArrayList<Map<Int, Int>>()
                for (categ in cut2[1].javaSplit("#")) {
                    var monsterID = 0
                    var qua = 0
                    for (Iqua in categ.javaSplit(",")) {
                        if (monsterID == 0) {
                            monsterID = Integer.parseInt(Iqua)
                        } else {
                            qua = Integer.parseInt(Iqua)
                            val Mqua = HashMap<Int, Int>()
                            Mqua[monsterID] = qua
                            ar.add(Mqua)
                            this.monster[statsID] = ar
                        }
                    }
                }
            }
        }
    }

    fun canEat(Tid: Int, categID: Int, monsterId: Int): Boolean {
        if (this.type == 1) {
            for (ID in this.monster.entries)
                for (entry in ID.value)
                    for (monsterEntry in entry.entries)
                        if (monsterEntry.key == monsterId)
                            return true
            return false
        } else if (this.type == 2) {
            for (ID in this.template.entries)
                if (ID.value.contains(Tid))
                    return true
            return false
        } else if (this.type == 3) {
            for (ID in this.categ.entries)
                if (ID.value.contains(categID))
                    return true
            return false
        } else {
            return false
        }
    }

    fun statsIdByEat(Tid: Int, categID: Int, monsterId: Int): Int {
        if (this.type == 1) {
            for (ID in this.monster.entries)
                for (entry in ID.value)
                    for (monsterEntry in entry.entries)
                        if (monsterEntry.key == monsterId)
                            return ID.key
            return 0
        } else if (this.type == 2) {
            for (ID in this.template.entries)
                if (ID.value.contains(Tid))
                    return ID.key
            return 0
        } else if (this.type == 3) {
            for (ID in this.categ.entries)
                if (ID.value.contains(categID))
                    return ID.key
            return 0
        } else {
            return 0
        }
    }

    fun generateNewtxtStatsForPets(): MutableMap<Int, String> {
        val txtStat = HashMap<Int, String>()
        txtStat[Constant.STATS_PETS_PDV] = "a"
        txtStat[Constant.STATS_PETS_DATE] = "0"
        txtStat[Constant.STATS_PETS_POIDS] = "0"
        return txtStat
    }

    fun getJet(): String {
        if (!this.jet.contains("\\|")) return jet
        val split = this.jet.javaSplit("|")
        return split[Formulas.getRandomValue(1, split.size) - 1]
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

