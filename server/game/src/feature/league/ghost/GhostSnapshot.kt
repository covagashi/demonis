package feature.league.ghost

import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import com.fasterxml.jackson.databind.node.ObjectNode
import java.security.MessageDigest
import java.util.TreeMap

/** Un objeto equipado: plantilla, posición y efectos tal como los guarda la base (`parseToSave`). */
data class GhostItem(val template: Int, val position: Int, val stats: String, val rarity: Int = 0)

/** Un hechizo del personaje: id, nivel y posición en la barra (carácter de `_sortsPlaces`, `_` si no está). */
data class GhostSpell(val id: Int, val level: Int, val position: Char = '_')

/**
 * Instantánea del personaje para su fantasma (`docs/pvp-fantasma.md`, «Instantánea»). Es dato puro:
 * se monta desde un [client.Player] en [GhostCapture] y se convierte en clon en [GhostClone].
 * Las estadísticas son los mapas crudos de `Stats` (id de efecto a valor): `baseStats` las del
 * personaje y `totalStats` las de `getTotalStatsWithoutFightBuffs` (base, equipo, panoplias,
 * prestigio y montura).
 */
data class GhostSnapshot(
    val playerId: Int,
    val name: String,
    val level: Int,
    val classId: Int,
    val sex: Int,
    val gfx: Int,
    val size: Int,
    val colors: List<Int>,
    val align: Int,
    val grade: Int,
    val showWings: Boolean,
    val baseStats: Map<Int, Int>,
    val totalStats: Map<Int, Int>,
    val maxHp: Int,
    val initiative: Int,
    val items: List<GhostItem>,
    val spells: List<GhostSpell>,
) {
    init {
        require(colors.size == COLORS) { "el fantasma lleva $COLORS colores" }
    }

    companion object {
        const val COLORS = 3
    }
}

/**
 * JSON de la instantánea, estable: claves en orden fijo, mapas ordenados por id, objetos por
 * posición y hechizos por id. Así el mismo contenido da siempre el mismo texto y el mismo hash.
 */
object GhostSnapshotCodec {

    /** Versión del formato del JSON, por si cambia más adelante. */
    const val FORMAT = 1

    private val mapper = ObjectMapper()

    fun encode(s: GhostSnapshot): String {
        val root = mapper.createObjectNode()
        root.put("v", FORMAT)
        root.put("playerId", s.playerId)
        root.put("name", s.name)
        root.put("level", s.level)
        root.put("classId", s.classId)
        root.put("sex", s.sex)
        root.put("gfx", s.gfx)
        root.put("size", s.size)
        val colors = root.putArray("colors")
        s.colors.forEach { colors.add(it) }
        root.put("align", s.align)
        root.put("grade", s.grade)
        root.put("showWings", s.showWings)
        putStats(root, "baseStats", s.baseStats)
        putStats(root, "totalStats", s.totalStats)
        root.put("maxHp", s.maxHp)
        root.put("initiative", s.initiative)
        val items = root.putArray("items")
        for (i in s.items.sortedWith(compareBy({ it.position }, { it.template }))) {
            val n = items.addObject()
            n.put("template", i.template)
            n.put("position", i.position)
            n.put("stats", i.stats)
            n.put("rarity", i.rarity)
        }
        val spells = root.putArray("spells")
        for (sp in s.spells.sortedBy { it.id }) {
            val n = spells.addObject()
            n.put("id", sp.id)
            n.put("level", sp.level)
            n.put("position", sp.position.toString())
        }
        return mapper.writeValueAsString(root)
    }

    fun decode(json: String): GhostSnapshot {
        val n = mapper.readTree(json)
        return GhostSnapshot(
            playerId = n.path("playerId").asInt(),
            name = n.path("name").asText(),
            level = n.path("level").asInt(),
            classId = n.path("classId").asInt(),
            sex = n.path("sex").asInt(),
            gfx = n.path("gfx").asInt(),
            size = n.path("size").asInt(DEFAULT_SIZE),
            colors = n.path("colors").map(JsonNode::asInt),
            align = n.path("align").asInt(),
            grade = n.path("grade").asInt(),
            showWings = n.path("showWings").asBoolean(),
            baseStats = readStats(n.path("baseStats")),
            totalStats = readStats(n.path("totalStats")),
            maxHp = n.path("maxHp").asInt(),
            initiative = n.path("initiative").asInt(),
            items = n.path("items").map { GhostItem(it.path("template").asInt(), it.path("position").asInt(), it.path("stats").asText(), it.path("rarity").asInt()) },
            spells = n.path("spells").map { GhostSpell(it.path("id").asInt(), it.path("level").asInt(), it.path("position").asText("_").firstOrNull() ?: '_') },
        )
    }

    /** SHA-256 en hexadecimal del JSON: 64 caracteres, como la columna `hash`. */
    fun hash(payload: String): String =
        MessageDigest.getInstance("SHA-256").digest(payload.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

    private fun putStats(root: ObjectNode, field: String, stats: Map<Int, Int>) {
        val node = root.putObject(field)
        for ((k, v) in TreeMap(stats)) if (v != 0) node.put(k.toString(), v)
    }

    private fun readStats(node: JsonNode): Map<Int, Int> {
        val out = TreeMap<Int, Int>()
        node.fields().forEach { (k, v) -> k.toIntOrNull()?.let { out[it] = v.asInt() } }
        return out
    }

    private const val DEFAULT_SIZE = 100
}

/** Iniciativa con la vida llena, con la fórmula de `Player.getInitiative` (el Sacrógrito divide entre 8). */
object GhostInitiative {
    private const val BASE_LIFE = 55
    private const val FACTOR = 4
    private const val FACTOR_SACRIEUR = 8

    fun atFullLife(maxHp: Int, isSacrieur: Boolean, stuffInitiative: Int, strength: Int, intelligence: Int, chance: Int, agility: Int): Int {
        val life = maxHp - BASE_LIFE
        if (life == 0) return 1
        val coef = life / (if (isSacrieur) FACTOR_SACRIEUR else FACTOR) + stuffInitiative + strength + intelligence + chance + agility
        return coef.coerceAtLeast(0)
    }
}
