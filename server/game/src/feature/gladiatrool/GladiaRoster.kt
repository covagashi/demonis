/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaRoster.java
Descripción: Selección por salas/rôles/peso declarados, acotada y sin filtre de nivel implicite.
Ejecutar como: Servidor Game Demonis
Context: Aucun changement du registre des monstres ordinaires ; contenu indisponible hors pools.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.*
import entity.monster.Monster
import java.nio.file.*
import java.util.*

class GladiaRoster {
    class Entry {
        @JvmField var id = 0
        @JvmField var expectedLevel = 0
        @JvmField var name: String? = null
        @JvmField var prerequisite: String? = null
        @JvmField var compatibility: String? = null
        @JvmField var provenance: String? = null
        @JvmField var enabled = false
        @JvmField val roles = LinkedHashMap<Int, String>()
        @JvmField val weights = LinkedHashMap<Int, Int>()
    }

    private val entries = LinkedHashMap<Int, Entry>()
    private val counts = LinkedHashMap<Int, IntArray>()

    fun entries(): Collection<Entry> = Collections.unmodifiableCollection(entries.values)

    fun group(room: Int, catalog: Collection<Monster>?, random: Random?): String? {
        if (!counts.containsKey(room) || catalog == null || random == null) return null
        val grades = HashMap<Int, Monster.MobGrade>()
        for (monster in catalog) {
            val e = entries[monster.getId()]
            if (e == null || !e.enabled || !e.roles.containsKey(room)) continue
            val grade = GladiaSpawn.safeGrade(monster)
            if (grade != null && grade.getLevel() == e.expectedLevel) grades[e.id] = grade
        }
        val selected = ArrayList<Int>()
        val roles = arrayOf("normal", "archi", "boss")
        val wanted = counts[room]!!
        for (index in 0..2) {
            val pool = ArrayList<Entry>()
            for (e in entries.values) if (roles[index] == e.roles[room] && grades.containsKey(e.id)) pool.add(e)
            if (pool.size < wanted[index]) return null
            for (n in 0 until wanted[index]) {
                val e = choose(pool, room, random)
                selected.add(e.id)
                pool.remove(e)
            }
        }
        if (HashSet(selected).size != 4) return null
        val result = StringBuilder()
        for (id in selected) {
            val level = grades[id]!!.getLevel()
            result.append(id).append(',').append(level).append(',').append(level).append(';')
        }
        return result.toString()
    }

    companion object {
        @JvmStatic
        @Throws(Exception::class)
        fun read(file: Path): GladiaRoster {
            val root = ObjectMapper().readTree(file.toFile())
            if (root.path("schema").asInt() != 1) throw IllegalStateException("Roster incompatible")
            val result = GladiaRoster()
            for (room in root.path("rooms")) {
                val n = room.path("room").asInt()
                val normal = room.path("normal").asInt(-1)
                val archi = room.path("archi").asInt(-1)
                val boss = room.path("boss").asInt(-1)
                if (n < 1 || n > 10 || normal < 0 || archi < 0 || boss < 0 || normal + archi + boss != 4 || result.counts.put(n, intArrayOf(normal, archi, boss)) != null) throw IllegalStateException("Composición de sala inválida")
            }
            if (result.counts.size != 10) throw IllegalStateException("Dix salles requises")
            for (row in root.path("entries")) {
                val e = Entry()
                e.id = row.path("id").asInt(); e.expectedLevel = row.path("expectedLevel").asInt(); e.name = row.path("name").asText(); e.enabled = row.path("enabled").asBoolean()
                e.prerequisite = row.path("prerequisite").asText(); e.compatibility = row.path("compatibility").asText(); e.provenance = row.path("provenance").asText()
                if (e.id < 1 || e.expectedLevel < 1 || e.name!!.isEmpty() || e.prerequisite!!.isEmpty() || e.compatibility!!.isEmpty() || e.provenance!!.isEmpty() || result.entries.containsKey(e.id)) throw IllegalStateException("Entrada de roster incompleta")
                for (allowed in row.path("rooms")) {
                    val room = allowed.path("room").asInt()
                    val weight = allowed.path("weight").asInt()
                    val role = allowed.path("role").asText()
                    if (room < 1 || room > 10 || weight < 1 || weight > 10000 || !listOf("normal", "archi", "boss").contains(role) || e.roles.put(room, role) != null) throw IllegalStateException("Sala/rol/peso inválido")
                    e.weights[room] = weight
                }
                if (e.roles.isEmpty()) throw IllegalStateException("Monstruo sin sala")
                if (e.id == 2428 && e.roles.keys != LinkedHashSet(listOf(6, 7)) || e.id == 2476 && e.roles.keys.stream().anyMatch { it < 9 }) throw IllegalStateException("Restriction finale Crok/Fanjipann violée")
                result.entries[e.id] = e
            }
            return result
        }

        private fun choose(pool: List<Entry>, room: Int, random: Random): Entry {
            var total = 0
            for (e in pool) total = Math.addExact(total, e.weights[room]!!)
            var roll = random.nextInt(total)
            for (e in pool) {
                roll -= e.weights[room]!!
                if (roll < 0) return e
            }
            throw IllegalStateException("Tirage hors pool")
        }
    }
}
