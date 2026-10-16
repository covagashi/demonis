/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaSummons.java
Description: Templates privés d'invocations ; métadonnées officielles, IA/attributs Demonis déclarés.
Ejecutar como: Servidor Game Demonis
Contexto: Ningún reemplazo de monstruo del Mundo ni escritura SQL de template.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.*
import entity.monster.Monster
import fight.spells.*
import java.nio.file.*
import java.util.*
import client.getGrade

class GladiaSummons {
    private val definitions = LinkedHashMap<Int, JsonNode>()
    private val monsters = LinkedHashMap<Int, Monster>()
    private val starting = LinkedHashMap<Int, MutableMap<Int, List<SpellGrade>>>()

    fun mapping(): Map<Int, Int> {
        val map = LinkedHashMap<Int, Int>()
        for (e in definitions.entries) map[e.key] = if (e.value.path("enemyExtension").asBoolean()) e.value.path("id").asInt() else e.key
        return map
    }

    fun prepare(spells: GladiaSpells) {
        val prepared = LinkedHashMap<Int, Monster>()
        for (d in definitions.values) {
            val grades = ArrayList<String>()
            val stats = ArrayList<String>()
            val hp = ArrayList<String>()
            val points = ArrayList<String>()
            val init = ArrayList<String>()
            for (g in d.path("grades")) {
                grades.add(g.path("level").asInt().toString() + "@" + numbers(g.path("resists"), ";"))
                stats.add(numbers(g.path("attributes"), ","))
                hp.add(g.path("hp").asText())
                points.add(g.path("ap").asInt().toString() + ";" + g.path("mp").asInt())
                init.add(g.path("initiative").asText())
                for (s in g.path("spells")) {
                    val spell = spells.spell(s.path("id").asInt())
                    if (spell == null || spell.getStatsByLevel(s.path("rank").asInt()) == null) throw IllegalStateException("Grado de invocación ausente : " + s)
                }
            }
            val id = if (d.path("enemyExtension").asBoolean()) d.path("id").asInt() else d.path("source").asInt()
            val m = Monster(id, d.path("name").asText(), d.path("gfx").asInt(), d.path("align").asInt(), d.path("colors").asText(), java.lang.String.join("|", grades), "", java.lang.String.join("|", stats), d.path("statsInfo").asText(), java.lang.String.join("|", hp), java.lang.String.join("|", points), java.lang.String.join("|", init), 0, 0, "0", d.path("ai").asInt(), false, 0, 0)
            if (m.getGrades().size != grades.size) throw IllegalStateException("Carga de invocación parcial")
            for (g in d.path("grades")) {
                val grade = m.getGrade(g.path("rank").asInt())
                if (grade == null || grade.getPa() != g.path("ap").asInt() || grade.getPm() != g.path("mp").asInt() || grade.getPdvMax() != g.path("hp").asInt()) throw IllegalStateException("Grado de invocación divergente")
                val startup = ArrayList<SpellGrade>()
                for (s in g.path("spells")) {
                    val kit = spells.spell(s.path("id").asInt())!!.getStatsByLevel(s.path("rank").asInt())
                    if (d.path("enemyExtension").asBoolean() && kit!!.paCost == 0) {
                        if (s.path("source").asInt() != 2499) startup.add(kit)
                    } else grade.spells[s.path("id").asInt()] = kit!!
                }
                starting.computeIfAbsent(id) { LinkedHashMap() }[g.path("rank").asInt()] = Collections.unmodifiableList(startup)
            }
            prepared[id] = m
        }
        monsters.clear()
        monsters.putAll(prepared)
    }

    fun monster(id: Int): Monster {
        val m = monsters[id] ?: throw IllegalStateException("Invocación privada ausente : $id")
        return m
    }

    fun startup(id: Int, rank: Int): List<SpellGrade> = starting[id]?.get(rank) ?: emptyList()

    companion object {
        @JvmStatic
        @Throws(Exception::class)
        fun read(file: Path): GladiaSummons {
            val root = ObjectMapper().readTree(file.toFile())
            if (root.path("schema").asInt() != 1) throw IllegalStateException("Invocations incompatibles")
            val result = GladiaSummons()
            val expected = HashSet(Arrays.asList(3006, 3007, 3008, 3009, 3010, 117, 556))
            for (d in root.path("summons")) {
                val id = d.path("source").asInt()
                val extension = d.path("enemyExtension").asBoolean()
                if ((if (extension) d.path("id").asInt() != 50000 + id else !expected.remove(id)) || result.definitions.containsKey(id) || d.path("gfx").asInt() < 1 || d.path("grades").size() < 3 || d.path("provenance").path("adaptation").asText().isEmpty()) throw IllegalStateException("Invocación ausente o duplicada")
                var rank = 0
                for (g in d.path("grades")) {
                    if (g.path("rank").asInt() != ++rank || (if (extension) g.path("level").asInt() < 1 else g.path("level").asInt() != rank) || g.path("hp").asInt() < 1 || g.path("ap").asInt() < 0 || g.path("mp").asInt() < -1 || g.path("resists").size() != 7 || g.path("attributes").size() != 5) throw IllegalStateException("Grado de invocación inválido")
                    for (s in g.path("spells")) if (s.path("id").asInt() < 30000 || s.path("id").asInt() > 30399 || s.path("rank").asInt() < 1 || s.path("rank").asInt() > 6) throw IllegalStateException("Hechizo de invocación no aislado")
                }
                result.definitions[id] = d
            }
            if (!expected.isEmpty()) throw IllegalStateException("Catalogue invocations incomplet")
            return result
        }

        private fun numbers(array: JsonNode, separator: String): String {
            val values = ArrayList<String>()
            for (v in array) values.add(Integer.toString(v.asInt()))
            return java.lang.String.join(separator, values)
        }
    }
}
