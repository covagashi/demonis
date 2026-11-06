package feature.league.ghost

import area.map.GameMap
import client.Player
import client.getDonsStats
import client.getStuffStats
import client.other.Stats
import game.world.World
import `object`.GameObject
import org.slf4j.LoggerFactory
import java.util.TreeMap

private val log = LoggerFactory.getLogger("feature.league.ghost.GhostClone")

/**
 * Clon de combate montado desde la instantánea, no desde el personaje vivo (`docs/pvp-fantasma.md`,
 * «Combate»). Es un `Player` con `_isClone`, como el de `Player.ClonePerso`: en el `Fighter` va como
 * doble (tipo 10), sin cuenta ni invocador.
 */
object GhostClone {

    private const val ID_BASE = 1_000_000
    private const val ITEM_GUID_STRIDE = 100L

    /** Id del fantasma en combate: negativo y propio de cada personaje. */
    fun cloneId(playerId: Int): Int = -(ID_BASE + playerId)

    fun isGhostId(id: Int): Boolean = id <= -ID_BASE

    fun ownerId(cloneId: Int): Int = -cloneId - ID_BASE

    /**
     * Estadísticas base del clon para que sus totales salgan iguales a los de la instantánea:
     * `getTotalStats` suma base, equipo y prestigio, así que la base es el total menos lo demás.
     */
    fun baseFor(total: Map<Int, Int>, stuff: Map<Int, Int>, extra: Map<Int, Int>): MutableMap<Int, Int> {
        val out = TreeMap<Int, Int>()
        for (k in total.keys + stuff.keys + extra.keys) {
            val v = (total[k] ?: 0) - (stuff[k] ?: 0) - (extra[k] ?: 0)
            if (v != 0) out[k] = v
        }
        return out
    }

    /** Monta el clon para la copia del mapa del combate [fightMap]. [grade] es el grado de alas a mostrar. */
    fun build(s: GhostSnapshot, fightMap: GameMap, grade: Int): Player {
        val id = cloneId(s.playerId)
        val seeAlign: Byte = if (s.showWings) 1 else 0
        val clone = Player(id, s.name, -1, s.sex, s.classId, s.colors[0], s.colors[1], s.colors[2], s.level, s.size, s.gfx, HashMap(), "", 100, seeAlign, -1, grade, s.align.toByte())
        clone.objects = HashMap()
        for ((i, item) in s.items.withIndex()) {
            val obj = buildItem(id, i, item) ?: continue
            clone.objects[obj.getGuid()] = obj
        }
        clone.stats = Stats(baseFor(s.totalStats, clone.getStuffStats().getMap(), clone.getDonsStats().getMap()))
        for (sp in s.spells) {
            val grade0 = World.world.getSort(sp.id)?.getStatsByLevel(sp.level) ?: continue
            clone._sorts[sp.id] = grade0
            if (sp.position != '_') clone._sortsPlaces[sp.id] = sp.position
        }
        clone.maxPdv = s.maxHp
        clone.curPdv = s.maxHp
        clone.regenRate = 0
        clone.curMap = fightMap
        return clone
    }

    private fun buildItem(cloneId: Int, index: Int, item: GhostItem): GameObject? {
        if (World.world.getObjTemplate(item.template) == null) return null
        val guid = cloneId.toLong() * ITEM_GUID_STRIDE - index
        return try {
            GameObject(guid, item.template, 1, item.position, item.stats, 0, item.rarity, -1)
        } catch (e: IllegalArgumentException) {
            log.warn("Fantasma: objeto {} no montado: {}", item.template, e.toString())
            null
        } catch (e: IllegalStateException) {
            log.warn("Fantasma: objeto {} no montado: {}", item.template, e.toString())
            null
        }
    }
}
