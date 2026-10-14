/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaSpawn.java
Descripción: Construcción completa de un grupo antes publicación, grados réels obligatoires.
Ejecutar como: Servidor Game Demonis
Context: Java 11 / distribution historique de repli ; roster final traité séparément.
*/
package feature.gladiatrool

import entity.monster.Monster
import kernel.Constant
import java.util.*
import java.util.concurrent.ThreadLocalRandom

object GladiaSpawn {
    private val ROOMS = arrayOf(
        intArrayOf(40, 51, 0, 0, 0, 0), intArrayOf(50, 70, 0, 0, 0, 0), intArrayOf(60, 80, 40, 50, 0, 0), intArrayOf(80, 100, 50, 60, 0, 0),
        intArrayOf(90, 120, 0, 0, 140, 190), intArrayOf(115, 140, 0, 0, 140, 190), intArrayOf(120, 170, 90, 110, 140, 200),
        intArrayOf(125, 200, 100, 120, 140, 440), intArrayOf(130, 210, 120, 140, 180, 480), intArrayOf(170, 250, 140, 200, 440, 1000)
    )

    @JvmStatic
    fun safeGrade(monster: Monster?): Monster.MobGrade? {
        if (monster == null || monster.getGrades() == null) return null
        // Elegir el grado real más élevé, sin hypothèse sobria el existence del grado 5.
        return monster.getGrades().values.stream().filter { g -> g != null && g.getLevel() > 0 && g.spells != null && g.spells.isNotEmpty() }.max(Comparator.comparingInt(Monster.MobGrade::getLevel)).orElse(null)
    }

    private fun contains(values: IntArray, n: Int): Boolean {
        for (v in values) if (v == n) return true
        return false
    }

    @JvmStatic
    fun group(room: Int, catalog: Collection<Monster>?): String? {
        if (room < 1 || room > 10 || catalog == null) return null
        val range = ROOMS[room - 1]
        val normal = ArrayList<Monster.MobGrade>()
        val archi = ArrayList<Monster.MobGrade>()
        val boss = ArrayList<Monster.MobGrade>()
        for (m in catalog) {
            val g = safeGrade(m) ?: continue
            val level = g.getLevel()
            if (contains(Constant.BOSS_ID, m.getId())) {
                if (m.getAlign() == -1 && !contains(Constant.EXCEPTION_GLADIATROOL_BOSS, m.getId()) && range[4] > 0 && level >= range[4] && level < range[5]) boss.add(g)
            } else if (contains(Constant.MONSTRE_TYPE_ARCHI, m.getType())) {
                if (!contains(Constant.EXCEPTION_GLADIATROOL_ARCHI, m.getId()) && range[2] > 0 && level >= range[2] && level < range[3]) archi.add(g)
            } else if (m.getAlign() == -1 && !contains(Constant.FILTER_MONSTRE_SPE, m.getType()) && !contains(Constant.EXCEPTION_GLADIATROOL_MONSTRES, m.getId()) && level >= range[0] && level < range[1]) normal.add(g)
        }
        return compose(normal, archi, boss, range[2] > 0, range[4] > 0, ThreadLocalRandom.current())
    }

    @JvmStatic
    fun compose(normals: List<Monster.MobGrade>, archis: List<Monster.MobGrade>, bosses: List<Monster.MobGrade>, needArchi: Boolean, needBoss: Boolean, random: Random): String? {
        val result = ArrayList<Monster.MobGrade>()
        val available = ArrayList(normals)
        if (needBoss) {
            if (bosses.isEmpty()) return null
            result.add(bosses[random.nextInt(bosses.size)])
        }
        if (needArchi) {
            if (archis.isEmpty()) return null
            result.add(archis[random.nextInt(archis.size)])
        }
        if (available.size < 4 - result.size) return null
        while (result.size < 4) result.add(available.removeAt(random.nextInt(available.size)))
        val s = StringBuilder()
        for (g in result) {
            if (g == null || g.template == null || g.getLevel() < 1) return null
            s.append(g.template.getId()).append(',').append(g.getLevel()).append(',').append(g.getLevel()).append(';')
        }
        return s.toString()
    }
}
