package client;

import fight.spells.EffectConstant;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.concurrent.atomic.AtomicReference;

class Classe(val id: Int, private var name: String, gfxs: String, size: String, private var MapInit: Int, private var CellInit: Int, private var pdv: Int, boostVita: String,
             boostSagesse: String, boostForce: String, boostIntel: String, boostChance: String, boostAgil: String, stats: String, sorts: String) {
    private val _gfxs = ArrayList<Int>(3)
    private val _size = ArrayList<Int>(3)
    private val _boostForce = ArrayList<BoostStat>()
    private val _boostIntel = ArrayList<BoostStat>()
    @JvmField
    var _boostVita = ArrayList<BoostStat>()
    private val _boostSage = ArrayList<BoostStat>()
    private val _boostAgi = ArrayList<BoostStat>()
    private val _boostChance = ArrayList<BoostStat>()
    private val _stats = HashMap<Int, Int>()
    private val _sorts = HashMap<Int, Int>()

    init {
        for (s in gfxs.javaSplit(",")) {
            try {
                this._gfxs.add(s.toInt())
            } catch (ignored: Exception) {
            }
        }
        for (s in size.javaSplit(",")) {
            try {
                this._size.add(s.toInt())
            } catch (ignored: Exception) {
            }
        }

        addBoostStat(boostVita, this._boostVita)
        addBoostStat(boostSagesse, this._boostSage)
        addBoostStat(boostForce, this._boostForce)
        addBoostStat(boostIntel, this._boostIntel)
        addBoostStat(boostAgil, this._boostAgi)
        addBoostStat(boostChance, this._boostChance)
        for (s in stats.javaSplit("|")) {
            try {
                this._stats[s.javaSplit(",")[0].toInt()] = s.javaSplit(",")[1].toInt()
            } catch (ignored: Exception) {
            }
        }
        for (s in sorts.javaSplit("|")) {
            try {
                this._sorts[s.javaSplit(",")[1].toInt()] = s.javaSplit(",")[0].toInt()
            } catch (ignored: Exception) {
            }
        }
    }

    class BoostStat(@JvmField var inicio: Int, @JvmField var cost: Int, @JvmField var puntos: Int)

    private fun addBoostStat(sBoost: String, boost: ArrayList<BoostStat>) {
        for (s in sBoost.javaSplit("|")) {
            try {
                val ss = s.javaSplit(",")
                val inicio = ss[0].toInt()
                val coste = ss[1].toInt()
                var puntos = 1
                try {
                    puntos = ss[2].toInt()
                } catch (ignored: Exception) {
                }
                boost.add(BoostStat(inicio, coste, puntos))
            } catch (ignored: Exception) {
            }
        }
    }

    fun getBoostStat(statID: Int, valorStat: Int): BoostStat {
        var boosts: ArrayList<BoostStat> = ArrayList()

        when (statID) {
            EffectConstant.STATS_ADD_VITA -> boosts = this._boostVita
            EffectConstant.STATS_ADD_FORC -> boosts = this._boostForce
            EffectConstant.STATS_ADD_INTE -> boosts = this._boostIntel
            EffectConstant.STATS_ADD_AGIL -> boosts = this._boostAgi
            EffectConstant.STATS_ADD_CHAN -> boosts = this._boostChance
            EffectConstant.STATS_ADD_SAGE -> boosts = this._boostSage
            else -> boosts = ArrayList()
        }
        var boost = BoostDefecto
        var temp = -1
        for (b in boosts) {
            if (b.inicio >= temp + 1 && b.inicio <= valorStat) {
                temp = b.inicio
                boost = b
            }
        }
        return boost
    }

    fun aprenderHechizo(perso: Player, nivel: Int): Boolean? {
        val loop = AtomicReference(false)
        this._sorts.forEach { (key, value) ->
            if (value == nivel) {
                perso.learnSpell(key, 1)
                loop.set(true)
            }
        }
        return loop.get()
    }

    fun getGfxs(index: Int): Int {
        try {
            return this._gfxs[index]
        } catch (e: Exception) {
            return id * 10 + 3
        }
    }

    fun getTallas(index: Int): Int {
        try {
            return this._size[index]
        } catch (e: Exception) {
            return 100
        }
    }

    companion object {
        @JvmField
        val BoostDefecto = BoostStat(0, 1, 1)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

