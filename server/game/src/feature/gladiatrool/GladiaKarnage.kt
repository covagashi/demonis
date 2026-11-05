/* Versión 1.8.54 / Author: Demonis contributor
File: GladiaKarnage.java. Description: Formule patrimoniale Karnage isolée.
Ejecutar como: Servidor Game. Contexto: Compatibilité Demonis, baremo final 1.45 desconocido. */
package feature.gladiatrool

import client.other.Stats
import fight.spells.EffectConstant
import java.util.*

object GladiaKarnage {
    @Volatile
    private var divisors = intArrayOf(10, 100)

    private fun divisor(p: Properties, key: String, fallback: Int): Int {
        val full = "gladia.karnage." + key
        val raw = p.getProperty(full, Integer.toString(fallback))
        val n: Int
        try {
            n = Integer.parseInt(raw)
        } catch (e: NumberFormatException) {
            throw IllegalStateException("Fórmula de Karnage mal formada")
        }
        if (n < 1 || n > 1000) throw IllegalStateException("Diviseur Karnage hors limites")
        val status = p.getProperty(full + ".status", "LOCAL_COMPATIBILITY")
        val source = p.getProperty(full + ".source", "Demonis-1.8.53-h1-Constant.getMountStats-color91")
        if (!Arrays.asList("LOCAL_COMPATIBILITY", "LOCAL_PROVISIONAL", "OFFICIAL").contains(status) || source.trim().isEmpty() || source.equals("UNKNOWN", ignoreCase = true)) throw IllegalStateException("Provenance Karnage manquante")
        if (n != fallback && (!p.containsKey(full + ".status") || !p.containsKey(full + ".source"))) throw IllegalStateException("Modificación Karnage sin procedencia explícita")
        return n
    }

    @JvmStatic
    fun configure(p: Properties) {
        val damage = divisor(p, "damageLevelDivisor", 10)
        val pm = divisor(p, "pmLevelDivisor", 100)
        divisors = intArrayOf(damage, pm)
    }

    @JvmStatic
    fun stats(out: Stats, level: Int) {
        val d = divisors
        out.addOneStat(EffectConstant.STATS_ADD_DOMA, level / d[0])
        out.addOneStat(EffectConstant.STATS_ADD_PM, level / d[1])
    }
}
