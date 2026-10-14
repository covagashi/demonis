/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaTonics.java
Descripción: Registre de efectos officiels de toniques, costes/salas separados y UNKNOWN.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / ningún objeto ni bonus del mundo normal reemplazado.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.*
import feature.gladiatrool.GladiaState.Grade
import feature.gladiatrool.GladiaState.Kind
import feature.gladiatrool.GladiaState.Tonic
import feature.gladiatrool.GladiaState.Trigger
import java.nio.file.*
import java.io.*
import java.util.*

object GladiaTonics {
    @JvmStatic
    @Throws(IOException::class)
    fun defaults(path: Path): Properties {
        val root = ObjectMapper().readTree(path.toFile())
        if (root.path("schema").asInt() != 1) throw IllegalStateException("Registre toniques incompatible")
        val p = Properties()
        val statFamilies = LinkedHashSet<String>()
        val passiveFamilies = LinkedHashSet<String>()
        val keys = HashSet<String>()
        for (d in root.path("definitions")) {
            val family = d.path("family").asText()
            val kind = Kind.valueOf(d.path("kind").asText())
            val grade = Grade.valueOf(d.path("grade").asText())
            val tier = d.path("tier").asInt()
            if (!family.matches("[A-Z]+".toRegex()) || tier < 1 || tier > 3 || kind == Kind.SPELL || kind == Kind.STAT && grade == Grade.DIVINUS || kind == Kind.PASSIVE && (tier != 1 || grade == Grade.MAGNUS || grade == Grade.PERFECTUM)) throw IllegalStateException("Tonique non valide")
            val key = "$family.$grade.$tier"
            if (!keys.add(key)) throw IllegalStateException("Tónica duplicada $key")
            (if (kind == Kind.STAT) statFamilies else passiveFamilies).add(family)
            p.setProperty("gladia.price.$key", "UNKNOWN")
            p.setProperty("gladia.resale.$key", "UNKNOWN")
            p.setProperty("gladia.source.$key", d.path("source").asText())
            p.setProperty("gladia.name.$key", d.path("name").asText())
            p.setProperty("gladia.supported.$key", java.lang.Boolean.toString(d.path("supported").asBoolean()))
            if (kind == Kind.STAT) {
                val prefix = "gladia.tonic.$key"
                p.setProperty("$prefix.enabled", "false")
                p.setProperty("$prefix.minimumRoom", "UNKNOWN")
                val stats = ArrayList<String>()
                d.path("stats").fields().forEachRemaining { e -> stats.add(e.key + ":" + e.value.asInt()) }
                p.setProperty("gladia.stats.$key", java.lang.String.join(",", stats))
                val triggers = ArrayList<String>()
                for (trigger in d.path("triggers")) {
                    val args = trigger.path("args")
                    triggers.add(trigger.path("effect").asInt().toString() + ":" + args.get(0).asInt() + ":" + args.get(1).asInt() + ":" + args.get(2).asInt())
                }
                p.setProperty("gladia.triggers.$key", java.lang.String.join(",", triggers))
            } else {
                p.setProperty("gladia.passive.$family.$grade.enabled", "false")
                p.setProperty("gladia.passive.$family.$grade.minimumRoom", "UNKNOWN")
            }
        }
        if (keys.size != 126 || passiveFamilies.size != 12) throw IllegalStateException("Registre toniques incomplet")
        p.setProperty("gladia.statFamilies", java.lang.String.join(",", statFamilies))
        p.setProperty("gladia.passiveFamilies", java.lang.String.join(",", passiveFamilies))
        return p
    }

    @JvmStatic
    fun triggers(p: GladiaPolicy, family: String?, grade: Grade?, tier: Int): List<IntArray> {
        val raw = p.values.getProperty("gladia.triggers.$family.$grade.$tier", "")
        val result = ArrayList<IntArray>()
        if (!raw.isEmpty()) for (value in raw.javaSplit(",")) {
            val fields = value.javaSplit(":")
            if (fields.size != 4) throw IllegalStateException("Disparador mal formado")
            val t = IntArray(4)
            for (i in 0..3) t[i] = Integer.parseInt(fields[i])
            result.add(t)
        }
        return result
    }

    @JvmStatic
    fun supported(p: GladiaPolicy, key: String): Boolean = "false" != p.values.getProperty("gladia.supported.$key")

    @JvmStatic
    fun configure(p: GladiaPolicy, tonic: Tonic) {
        tonic.stats = GladiaShop.stats(p, tonic.family, tonic.grade, tonic.tier)
        val prior = tonic.triggers
        tonic.triggers = ArrayList()
        for (raw in triggers(p, tonic.family, tonic.grade, tonic.tier)) {
            if (!listOf(2161, 2163, 2164, 2165, 2166).contains(raw[0])) throw IllegalStateException("Disparador fuera del pool " + raw[0])
            val t = Trigger()
            t.effect = raw[0]; t.attribute = raw[1]; t.value = raw[3]
            t.threshold = raw[2]
            if (t.value < 1 || t.value > 1000 || listOf(2165, 2166).contains(t.effect) && !listOf(10, 13, 14, 15).contains(t.attribute) || (t.effect == 2163 || t.effect == 2164) && (t.threshold < 1 || t.threshold > 100)) throw IllegalStateException("Disparador no válido")
            if (prior != null) for (old in prior) if (old.effect == t.effect && old.attribute == t.attribute) t.counter = Math.addExact(t.counter, old.counter)
            tonic.triggers.add(t)
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

