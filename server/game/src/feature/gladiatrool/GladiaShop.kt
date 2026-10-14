/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaShop.java
Descripción: Registre de toniques y tirada 3/2/1, génération estable grâce a la persistance.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / precio y bonus inconnus exclus más aunque inventés.
*/
package feature.gladiatrool

import feature.gladiatrool.GladiaState.Grade
import feature.gladiatrool.GladiaState.Kind
import feature.gladiatrool.GladiaState.Offer
import feature.gladiatrool.GladiaState.Run
import feature.gladiatrool.GladiaState.Tonic
import java.util.*

class GladiaShop(private val policy: GladiaPolicy) : GladiaEngine.ShopFactory {

    @Throws(Exception::class)
    override fun create(run: Run, generation: Int): List<Offer> {
        val random = Random(Objects.hash(run.id, run.room, generation).toLong())
        val stats = ArrayList<Tonic>()
        val spells = ArrayList<Tonic>()
        val passives = ArrayList<Tonic>()
        for (family in policy.values.getProperty("gladia.statFamilies", "").javaSplit(",")) {
            if (family.isEmpty()) continue
            for (grade in arrayOf(Grade.SIMPLE, Grade.MAGNUS, Grade.PERFECTUM)) for (tier in 1..3) {
                val key = "$family.$grade.$tier"
                if (!policy.enabled("tonic.$key.enabled")) continue
                if (!GladiaTonics.supported(policy, key)) continue
                if (!policy.confirmed("tonic.$key.minimumRoom") || !policy.confirmed("price.$key")) continue
                if (run.room < policy.minimumRoom("tonic.$key.minimumRoom")) continue
                val t = Tonic(family, Kind.STAT, grade, tier)
                GladiaTonics.configure(policy, t)
                policy.price(t)
                stats.add(t)
            }
        }
        for (e in run.spells.entries) {
            if (e.value.tier < 3 && policy.confirmed("price.EVOLUTIO.SIMPLE.1")) {
                val t = Tonic("EVOLUTIO", Kind.SPELL, Grade.SIMPLE, 1)
                t.spell = e.key
                spells.add(t)
            }
            if (!e.value.bestElement && policy.enabled("bestElement." + e.key) && policy.confirmed("price.MUTATIO.SIMPLE.1")) {
                val t = Tonic("MUTATIO", Kind.SPELL, Grade.SIMPLE, 1)
                t.spell = e.key
                policy.price(t)
                spells.add(t)
            }
        }
        for (family in policy.values.getProperty("gladia.passiveFamilies", "").javaSplit(",")) {
            if (family.isEmpty()) continue
            for (grade in arrayOf(Grade.SIMPLE, Grade.DIVINUS)) {
                if (!policy.enabled("passive.$family.$grade.enabled")) continue
                if (!GladiaTonics.supported(policy, "$family.$grade.1")) continue
                if (!policy.confirmed("passive.$family.$grade.minimumRoom") || run.room < policy.minimumRoom("passive.$family.$grade.minimumRoom")) continue
                if (!policy.confirmed("price.$family.$grade.1")) continue
                val t = Tonic(family, Kind.PASSIVE, grade, 1)
                policy.price(t)
                passives.add(t)
            }
        }
        val result = ArrayList<Offer>()
        for (i in 0..5) {
            val pool = if (i < 3) stats else if (i < 5) spells else passives
            val o = Offer()
            o.id = run.id + "-" + run.room + "-" + generation + "-" + i
            // Un kit como máximo no debe impedir de registrar una victoria.
            // Los dos emplazamientos de hechizos quedan presentes, explícitamente indisponibles.
            if (pool.isEmpty()) {
                o.tonic = Tonic(if (i < 3) "INDISPONIBLE" else if (i < 5) "EVOLUTIO" else "INDISPONIBLE", if (i < 3) Kind.STAT else if (i < 5) Kind.SPELL else Kind.PASSIVE, Grade.SIMPLE, 1)
                o.available = false
                o.unavailableReason = if (i < 5 && i >= 3) "Todos los hechizos han alcanzado su progresión disponible" else "Baremo o efecto no confirmado : oferta desactivada"
            } else {
                o.tonic = GladiaEngine.copy(pool[random.nextInt(pool.size)])
                o.price = policy.price(o.tonic!!)
            }
            result.add(o)
        }
        return result
    }

    companion object {
        @JvmStatic
        fun stats(p: GladiaPolicy, family: String?, grade: Grade?, tier: Int): MutableMap<Int, Int> {
            val key = "gladia.stats.$family.$grade.$tier"
            val s = p.values.getProperty(key) ?: throw IllegalStateException("Bonus de tónica no confirmado : $key")
            val values = LinkedHashMap<Int, Int>()
            if (s.isEmpty()) return values
            for (entry in s.javaSplit(",")) {
                val parts = entry.javaSplit(":")
                if (parts.size != 2) throw IllegalStateException("Bonus mal formado")
                val effect = Integer.parseInt(parts[0])
                val value = Integer.parseInt(parts[1])
                if (effect < 1 || values.put(effect, value) != null) throw IllegalStateException("Bonus duplicado")
            }
            return values
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

