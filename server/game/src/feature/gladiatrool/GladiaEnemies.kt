/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaEnemies.java
Descripción: Correcciones ciblées de enemigos en un registre privado a el arena.
Ejecutar como: Servidor Game Demonis
Context: Aucun remplacement World ; attributs/IA locaux déclarés, valeurs client officielles.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.*
import entity.monster.Monster
import fight.spells.*
import java.nio.file.*
import java.util.*

class GladiaEnemies {
    private val monsters = LinkedHashMap<Int, Monster>()
    private val starting = LinkedHashMap<Int, MutableMap<Int, List<SpellGrade>>>()

    fun resolve(id: Int, normal: java.util.function.IntFunction<Monster>): Monster = if (monsters.containsKey(id)) monsters[id]!! else normal.apply(id)

    fun startup(id: Int, rank: Int): List<SpellGrade> = starting[id]?.get(rank) ?: emptyList()

    fun overlay(normal: Collection<Monster>): Collection<Monster> {
        val result = LinkedHashMap<Int, Monster>()
        for (m in normal) result[m.getId()] = m
        result.putAll(monsters)
        return result.values
    }

    companion object {
        private fun numbers(array: JsonNode, separator: String): String {
            val values = ArrayList<String>()
            for (v in array) values.add(Integer.toString(v.asInt()))
            return java.lang.String.join(separator, values)
        }

        @JvmStatic
        @Throws(Exception::class)
        fun read(file: Path, spells: GladiaSpells, lookup: java.util.function.IntFunction<Monster>): GladiaEnemies {
            val root = ObjectMapper().readTree(file.toFile())
            if (root.path("schema").asInt() != 1) throw IllegalStateException("Ennemis incompatibles")
            val result = GladiaEnemies()
            for (d in root.path("enemies")) {
                val id = d.path("id").asInt()
                val extension = d.path("enemyExtension").asBoolean()
                val base = lookup.apply(id)
                if ((!extension && base == null) || (extension && id >= 50000 && (id != 50000 + d.path("source").asInt() || base != null)) || result.monsters.containsKey(id) || d.path("grades").size() != 5 || d.path("provenance").asText().isEmpty()) throw IllegalStateException("Enemigo sin base/procedencia o colisión " + id)
                val grades = ArrayList<String>()
                val stats = ArrayList<String>()
                val hp = ArrayList<String>()
                val points = ArrayList<String>()
                val init = ArrayList<String>()
                for (g in d.path("grades")) {
                    if (g.path("rank").asInt() != grades.size + 1 || g.path("level").asInt() < 1 || g.path("hp").asInt() < 1 || g.path("ap").asInt() < 0 || g.path("mp").asInt() < 0 || g.path("resists").size() != 7 || g.path("attributes").size() != 5) throw IllegalStateException("Grado enemigo inválido " + id)
                    grades.add(g.path("level").asInt().toString() + "@" + numbers(g.path("resists"), ";"))
                    stats.add(numbers(g.path("attributes"), ","))
                    hp.add(g.path("hp").asText())
                    points.add(g.path("ap").asInt().toString() + ";" + g.path("mp").asInt())
                    init.add(g.path("initiative").asText())
                }
                val m = Monster(id, d.path("name").asText(), d.path("gfx").asInt(), if (base == null) d.path("align").asInt() else base.getAlign(), d.path("colors").asText(), java.lang.String.join("|", grades), "", java.lang.String.join("|", stats), d.path("statsInfo").asText(), java.lang.String.join("|", hp), java.lang.String.join("|", points), java.lang.String.join("|", init), 0, 0, "0", d.path("ai").asInt(), false, 0, if (base == null) d.path("type").asInt() else base.getType())
                if (m.getGrades().size != 5) throw IllegalStateException("Carga enemiga parcial " + id)
                for (rank in 1..5) {
                    val target = m.getGrades()[rank]!!
                    if (extension) {
                        val startup = ArrayList<SpellGrade>()
                        for (s in d.path("grades").get(rank - 1).path("spells")) {
                            val spell = spells.spell(s.path("id").asInt())
                            val grade = if (spell == null) null else spell.getStatsByLevel(s.path("rank").asInt())
                            if (grade == null) throw IllegalStateException("Kit privado enemigo ausente " + id)
                            if (grade.paCost != 0) target.spells[spell!!.spellID] = grade
                            else if (s.path("source").asInt() != 2499) startup.add(grade) // Raval : passif contextuel, jamás de estado global persisté.
                        }
                        if (target.spells.isEmpty()) throw IllegalStateException("Enemigo sin ataque " + id)
                        result.starting.computeIfAbsent(id) { LinkedHashMap() }[rank] = Collections.unmodifiableList(startup)
                        continue
                    }
                    val original = base!!.getGrades()[rank]
                    if (original == null || original.spells.isEmpty()) throw IllegalStateException("Kit natif ennemi manquant " + id)
                    target.spells.putAll(original.spells)
                    if (id == 226) {
                        val moon = spells.source(293)
                        if (moon == null || moon.getStatsByLevel(rank) == null) throw IllegalStateException("Critique final Moon absent")
                        target.spells.remove(293)
                        target.spells[moon.spellID] = moon.getStatsByLevel(rank)!!
                    }
                    if (id == 4101) {
                        val wool = spells.source(2437)
                        if (wool == null || wool.getStatsByLevel(1) == null || !original.spells.containsKey(4016)) throw IllegalStateException("Correspondencia Manteau de laine / Moumouth ausente")
                        target.spells.remove(4016)
                        target.spells[wool.spellID] = wool.getStatsByLevel(1)!!
                    }
                    // Los passifs de salida su disparados una vez por contexto,
                    // jamás proposés a el IA como una ataque répétable.
                    target.spells.remove(4163); target.spells.remove(4167); target.spells.remove(4168); target.spells.remove(3064); target.spells.remove(30303)
                }
                result.monsters[id] = m
            }
            if (result.monsters.size < 9 || !result.monsters.containsKey(929) || !result.monsters.containsKey(4101)) throw IllegalStateException("Se requieren correcciones concretas")
            return result
        }
    }
}
