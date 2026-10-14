/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaWeapons.java
Descripción: Doce armas virtuelles no persistées, catálogo oficial y correctifs finaux.
Ejecutar como: Servidor Game Demonis
Context: Aucun remplacement des templates ou objets normaux ; CaC natif conservé.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.*
import java.nio.file.*
import java.util.*
import `object`.*
import fight.spells.*
import fight.*
import common.PathFinding

class GladiaWeapons {
    private val weapons = LinkedHashMap<Int, Weapon>()

    fun weapon(incarnation: Int): GameObject {
        val w = weapons[incarnation] ?: throw IllegalStateException("Arma de encarnación ausente")
        return w
    }

    fun allowed(fight: Fight?, caster: Fighter?, cell: Int, incarnation: Int): Boolean {
        val w = weapons[incarnation]
        if (w == null || fight == null || caster == null || caster.getCell() == null || fight.getMap().getCase(cell) == null) return false
        val from = caster.getCell()!!.getId()
        return (!w.line || PathFinding.casesAreInSameLine(fight.getMap(), from, cell, 'z', 70)) && (!w.los || PathFinding.checkLoS(fight.getMap(), from, cell, caster, false))
    }

    private class Weapon(data: JsonNode) : GameObject(0L) {
        val definition: ObjectTemplate
        val data: JsonNode
        val line: Boolean
        val los: Boolean

        init {
            this.data = data
            line = data.path("line").asBoolean()
            los = data.path("los").asBoolean()
            val info = data.path("ap").asInt().toString() + ";" + data.path("minRange").asInt() + ";" + data.path("maxRange").asInt() + ";" + data.path("critical").asInt() + ";" + data.path("failure").asInt() + ";" + data.path("bonusCritical").asInt() + ";0"
            definition = ObjectTemplate(data.path("source").asInt(), "", data.path("name").asText(), data.path("type").asInt(), 50, 0, 0, -1, "PB=86", info, 0, 0, 0, 0, 0)
        }

        override fun getTemplate(): ObjectTemplate = definition

        private fun effects(critical: Boolean): ArrayList<Effect> {
            val list = ArrayList<Effect>()
            for (e in data.path("effects")) {
                val id = e.path("effect").asInt()
                var min = e.path("min").asInt()
                var max = e.path("max").asInt()
                // El retirada PA de el arma es conservado y no multiplicado en CC.
                if (id <= 100 && critical) {
                    min += definition.getBonusCC()
                    max += definition.getBonusCC()
                }
                val jet = if (max == 0) "0d0+$min" else "1d" + (max - min + 1) + "+" + (min - 1)
                list.add(Effect(id, definition.getId(), definition.getType(), jet, min, max))
            }
            return list
        }

        override fun getEffects(): ArrayList<Effect> = effects(false)
        override fun getCritEffects(): ArrayList<Effect> = effects(true)
    }

    companion object {
        @JvmStatic
        @Throws(Exception::class)
        fun read(file: Path): GladiaWeapons {
            val root = ObjectMapper().readTree(file.toFile())
            if (root.path("schema").asInt() != 1) throw IllegalStateException("Catalogue armes incompatible")
            val result = GladiaWeapons()
            for (w in root.path("weapons")) {
                val clazz = w.path("incarnation").asInt()
                if (clazz < 1 || clazz > 12 || result.weapons.containsKey(clazz) || w.path("source").asInt() != 12781 + clazz) throw IllegalStateException("Encarnación de arma inválida")
                for (key in arrayOf("ap", "minRange", "maxRange", "critical", "failure")) if (w.path(key).asInt() < 1) throw IllegalStateException("Metadato de arma inválido : " + key)
                if (w.path("minRange").asInt() > w.path("maxRange").asInt() || w.path("effects").size() < 2) throw IllegalStateException("Arma incompleta")
                for (e in w.path("effects")) if (e.path("effect").asInt() < 91 || e.path("effect").asInt() > 101 || e.path("min").asInt() < 1 || e.path("max").asInt() != 0 && e.path("max").asInt() < e.path("min").asInt()) throw IllegalStateException("Efecto de arma inválido")
                result.weapons[clazz] = Weapon(w)
            }
            if (result.weapons.size != 12) throw IllegalStateException("Douze armes requises")
            return result
        }
    }
}
