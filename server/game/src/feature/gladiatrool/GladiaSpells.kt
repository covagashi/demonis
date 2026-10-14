/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaSpells.java
Descripción: catálogo dedicado de hechizos, grados y correspondencias, sin reemplazo de hechizos del mundo.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / referencia Ankama 612 adaptée a los identificadores Retro Demonis.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.*
import java.nio.file.*
import java.util.*
import fight.spells.*
import fight.*
import area.map.GameCase
import game.world.World
import kernel.Constant

class GladiaSpells private constructor(summons: Map<Int, Int>) {
    private val spells = LinkedHashMap<Int, Spell>()
    private val kits = LinkedHashMap<Int, List<Int>>()
    private val nativeAliases = LinkedHashMap<Int, Int>()
    private val crosswalk = LinkedHashMap<Int, Int>()
    private val gradeIds = LinkedHashMap<Int, IntArray>()
    private val summons: Map<Int, Int> = LinkedHashMap(summons)

    fun kit(clazz: Int): List<Int> {
        val kit = kits[clazz] ?: throw IllegalStateException("Classe native requise")
        return kit
    }

    fun spell(id: Int): Spell? = spells[id]

    fun source(source: Int): Spell? {
        val id = crosswalk[source]
        return if (id == null) null else spells[id]
    }

    fun nativeSpell(dedicated: Int): Int = nativeAliases.getOrDefault(dedicated, dedicated)

    fun challengeSpell(run: GladiaState.Run, nativeId: Int): Int {
        for (id in kit(run.incarnation)) if (run.spells.containsKey(id) && nativeSpell(id) == nativeId) return id
        return -1
    }

    fun all(): Collection<Spell> = Collections.unmodifiableCollection(spells.values)

    fun register() {
        // Précontrôle completo antes de la primera mutation del registre en memoria.
        for (id in spells.keys) if (World.world.getSort(id) != null) throw IllegalStateException("Colisión de hechizo dedicado : " + id)
        for (spell in spells.values) {
            World.world.addSort(spell)
            for (grade in spell.sortsStats.values) World.world.addSortGrade(grade)
        }
    }

    private fun dedicated(source: Int): Int {
        val id = crosswalk[source] ?: throw IllegalStateException("Hechizo vinculado sin correspondencia : " + source)
        return id
    }

    private class Grade(id: Int, rank: Int, a: JsonNode, forbidden: ArrayList<Int>, required: Int) :
        SpellGrade(id, rank, number(a, 2), number(a, 3), number(a, 4), number(a, 5), number(a, 6), a.get(7).asBoolean(), a.get(8).asBoolean(), a.get(9).asBoolean(), a.get(10).asBoolean(), number(a, 12), number(a, 13), number(a, 14), number(a, 18), a.get(19).asBoolean(), forbidden, required) {
        private val alternatives = ArrayList<Int>()

        init {
            for (state in a.get(16)) alternatives.add(state.asInt())
        }

        // Las formas de Hécate su alternatives, no simultanées.
        fun required(caster: Fighter?): Boolean = alternatives.isEmpty() || caster != null && alternatives.stream().anyMatch { caster.haveState(it) }

        override fun applySpellEffectToFight(fight: Fight, caster: Fighter?, cell: GameCase, critical: Boolean, trap: Boolean) {
            if (caster == null || fight.getType() != Constant.FIGHT_TYPE_GLADIATROOL && !(spellID == 30165 && GladiaRuntime.boufteaCaster(caster))) return
            if (!required(caster)) return
            // Las condiciones évaluent todas el mismo estado antes de los déplacements/désenvoûtements.
            val effects = ArrayList<Effect>()
            for (effect in effects) if ((effect as GladiaEffect).accepts(fight, caster)) effects.add(effect)
            Effect.applyAllEffectFromList(fight, effects, critical, caster, cell)
        }
    }

    companion object {
        @JvmStatic
        @Throws(Exception::class)
        fun read(file: Path, summons: Map<Int, Int>): GladiaSpells {
            val root = ObjectMapper().readTree(file.toFile())
            if (root.path("schema").asInt() != 1) throw IllegalStateException("Catalogue Gladiatrool incompatible")
            val result = GladiaSpells(summons)
            root.path("crosswalk").fields().forEachRemaining { e -> result.crosswalk[Integer.parseInt(e.key)] = e.value.asInt() }
            for (s in root.path("definitions")) for (grade in s.path("grades")) {
                val raw = grade.path("data")
                if (raw.size() != 21) throw IllegalStateException("Structure de grade non reconnue")
                result.gradeIds[raw.get(20).asInt()] = intArrayOf(s.path("id").asInt(), grade.path("rank").asInt())
            }
            for (s in root.path("definitions")) {
                val id = s.path("id").asInt()
                if (id < 30000 || id > 30399 || result.spells.containsKey(id)) throw IllegalStateException("Identificador dedicado inválido")
                val spell = Spell(id, s.path("name").asText(), s.path("sprite").asInt(-1), s.path("spriteInfo").asText("0,0,0"), 0, 0)
                if (s.path("nativeSpell").asInt() > 0) result.nativeAliases[id] = s.path("nativeSpell").asInt()
                for (g in s.path("grades")) {
                    val rank = g.path("rank").asInt()
                    val a = g.path("data")
                    val forbidden = ArrayList<Int>()
                    for (state in a.get(17)) forbidden.add(state.asInt())
                    val required = if (a.get(16).size() == 1) a.get(16).get(0).asInt() else -1
                    val grade = Grade(id, rank, a, forbidden, required)
                    val areas = a.get(15).asText()
                    var offset = 0
                    for (critical in 0..1) {
                        var ordinal = 0
                        for (e in a.get(critical)) {
                            if (offset + 2 > areas.length) throw IllegalStateException("Zona de efecto ausente : " + id)
                            val area = areas.substring(offset, offset + 2)
                            offset += 2
                            val effect = e.get(0).asInt()
                            var first = number(e, 1)
                            var second = number(e, 2)
                            var third = number(e, 3)
                            if (effect == 400 || effect == 401 || effect == 402 || effect == 293) first = result.dedicated(first)
                            if (effect == 181 || effect == 185) {
                                val mapped = result.summons[first]
                                if (mapped == null || mapped < 1) throw IllegalStateException("Invocación sin correspondencia : " + first + " para " + id)
                                first = mapped
                            }
                            if (effect == 300) {
                                val linked = result.gradeIds[third] ?: throw IllegalStateException("Grado activado ausente : " + third)
                                first = linked[0]
                                second = linked[1]
                                third = 0
                            }
                            val condition = if (e.size() > 6) e.get(6).asText("") else ""
                            if (!GladiaEffect.knownCondition(condition)) throw IllegalStateException("Condición no adaptada : " + condition)
                            val dispellable = e.size() > 7 && e.get(7).asBoolean()
                            val target = target(s.path("source").asInt(), effect, critical == 1, ordinal++)
                            grade.addEffectSpell(GladiaEffect(effect, id, rank, first, second, third, area, number(e, 5), number(e, 4), critical == 1, if (e.size() > 8) e.get(8).asText("") else "", target, condition, dispellable))
                        }
                    }
                    spell.addSortStats(rank, grade)
                }
                result.spells[id] = spell
            }
            root.path("classes").fields().forEachRemaining { e ->
                val list = ArrayList<Int>()
                e.value.forEach { v -> list.add(v.asInt()) }
                result.kits[Integer.parseInt(e.key)] = Collections.unmodifiableList(list)
            }
            for (clazz in 1..12) if (result.kit(clazz).size != 15 || HashSet(result.kit(clazz)).size != 15) throw IllegalStateException("Kit incomplet : " + clazz)
            return result
        }

        private fun number(n: JsonNode, at: Int): Int = if (n.get(at) == null) 0 else n.get(at).asInt()

        private fun target(source: Int, effect: Int, critical: Boolean, ordinal: Int): Int {
            if (source == 2459) return 4 // Croissance : apoyo a el equipo de Rosal, jamás a los adversarios.
            if (source == 2492 || source == 2249 || source == 2503 || source == 2444 || source == 2468 || source == 2447) return 32
            if (source == 1192) return 32 // Pacto sanglant, daños/costes/bonus personnels de Djaul.
            // El Radio critique no touche los aliados. Los costes de vida su personnels.
            if (source == 4066 && critical) return 1
            if (effect == 2136) return 32
            // Adaptation por efecto : un apoyo de zona no debe ser limitado al lanzador.
            if (source == 4033) return 4 // Inmunidad : lanzador o aliado.
            if (source == 4045) return if (ordinal < 2) 4 or 8 else 4 or 16 // Espalda bonus distintos invocaciones / aliados.
            if (source == 4046) return if (effect == 2171) 4 or (if (ordinal == 0) 8 else 16) else 4
            if (source == 4047) return 32
            if (source == 4069) return if (effect == 5) 2 else 32 // Huida empuja los otros, no el lanzador.
            if (source == 4070) return if (effect == 111) 4 else 32
            if (source == 4083) return 1
            if (source == 4091) return 4
            if (source == 4161) return 0 // Roue de la Fortuna vise una objetivo, no uniquement sí.
            if (source == 4162) return 4
            if (source == 4032 || source == 4046 || source == 4045 || source == 4047 || source == 4087 || source == 4089) return 4
            if (source == 4033 || source == 4031 || source == 4068 || source == 4069 || source == 4070 || source == 4073 || source == 4083 || source == 4091 || source == 4095 && effect == 293 || source == 4100 || source == 4101 || source == 4115 || source == 4124 || source == 4128 || source == 4137 || source == 4159 || source == 4160 || source == 4161 || source == 4162) return 32
            return 0
        }

        @JvmStatic
        fun requiredStates(spell: SpellGrade, caster: Fighter): Boolean = spell !is Grade || spell.required(caster)
    }
}
