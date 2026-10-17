package feature.hdv

import common.Formulas
import entity.pet.Pet
import game.world.World
import `object`.GameObject
import `object`.ObjectTemplate
import java.nio.file.*
import java.nio.charset.StandardCharsets
import java.util.*
import org.slf4j.LoggerFactory
import client.getGrade

private val log = LoggerFactory.getLogger("feature.hdv.AutoHdvRules")

/** Automatic stock only. Never cambios jugador crafting, FM or trade rules. */
object AutoHdvRules {
    private val STAFF = HashSet(Arrays.asList(6894, 6895, 7913, 7920, 22019))
    private val SPECIAL = intArrayOf(111, 128, 117)
    private var catalog: Map<Int, String> = Collections.emptyMap()
    private var monsters: Set<String> = Collections.emptySet()
    private var effects: Set<Int> = Collections.emptySet()

    @JvmStatic
    fun loadCatalog() {
        loadCatalog(Paths.get("hdv-auto/client-templates.tsv"))
    }

    @JvmStatic
    fun loadCatalog(path: Path) {
        val next = HashMap<Int, String>()
        try {
            for (row in Files.readAllLines(path, StandardCharsets.UTF_8)) {
                if (row.startsWith("#") || row.isBlank()) continue
                val f = row.split('\t')
                if (f.size != 3) throw IllegalArgumentException("Malformed HDV catalogue")
                next.put(Integer.parseInt(f[0]), Integer.parseInt(f[1]).toString() + ":" + Integer.parseInt(f[2]))
            }
            if (next.isEmpty()) throw IllegalStateException("Empty HDV catalogue")
            catalog = Collections.unmodifiableMap(next)
            val mob = HashSet<String>()
            for (row in Files.readAllLines(path.resolveSibling("client-monsters.tsv"), StandardCharsets.UTF_8)) {
                if (row.startsWith("#") || row.isBlank()) continue
                val f = row.split('\t')
                if (f.size != 2) throw IllegalArgumentException("Malformed monster catalogue")
                mob.add(Integer.parseInt(f[0]).toString() + ":" + Integer.parseInt(f[1]))
            }
            if (mob.isEmpty()) throw IllegalStateException("Empty monster catalogue")
            monsters = Collections.unmodifiableSet(mob)
            val fx = HashSet<Int>()
            for (row in Files.readAllLines(path.resolveSibling("client-effects.tsv"), StandardCharsets.UTF_8)) if (!row.startsWith("#") && !row.isBlank()) fx.add(Integer.parseInt(row))
            if (fx.isEmpty()) throw IllegalStateException("Empty effect catalogue")
            effects = Collections.unmodifiableSet(fx)
        } catch (e: Exception) {
            catalog = Collections.emptyMap()
            monsters = Collections.emptySet()
            effects = Collections.emptySet()
            log.error("[HDV] Automatic generation blocked: compatible client catalogue unavailable.")
        }
    }

    @JvmStatic
    fun hasEffect(stats: String?, id: Int): Boolean {
        if (stats == null) return false
        for (row in stats.javaSplit(",")) try {
            if (Integer.parseInt(row.javaSplit("#")[0], 16) == id) return true
        } catch (ignored: NumberFormatException) {
        }
        return false
    }

    @JvmStatic
    fun internal(id: Int, name: String?, stats: String?, conditions: String?): Boolean {
        if (STAFF.contains(id) || name == null || name.trim().isEmpty()) return true
        val n = name.lowercase(Locale.ROOT)
        return n.matches(Regex(".*\\((mj|gm)\\).*")) || n.matches(Regex("^\\[(boutique|gm|mj|test|debug)\\].*"))
            || hasEffect(stats, 983) || hasEffect(stats, 981)
            || (conditions != null && conditions.matches(Regex(".*\\bPX[=><!].*")))
    }

    @JvmStatic
    fun rejection(t: ObjectTemplate?): String? {
        if (feature.runeshield.RuneShieldSystem.isRuneShield(t)) return "RUNESHIELD_CONTROLLED_ISSUANCE_ONLY" // Upstream 1.8.102 (AutoHdvRules.java:65).
        if (t == null) return "NO_TEMPLATE"
        if (internal(t.getId(), t.getName(), t.getStrTemplate(), t.getConditions())) return "INTERNAL_OR_BOUND"
        if (catalog.get(t.getId()) != t.getType().toString() + ":" + t.getLevel()) return "CLIENT_INCOMPATIBLE"
        if (t.getStrTemplate() != null && !t.getStrTemplate().isBlank()) for (row in t.getStrTemplate().javaSplit(",")) try {
            if (!effects.contains(Integer.parseInt(row.javaSplit("#")[0], 16))) return "CLIENT_EFFECT_UNSUPPORTED"
        } catch (e: RuntimeException) {
            return "EFFECT_FORMAT_INVALID"
        }
        if (fullSoul(t.getType())) {
            try {
                feature.frigost.quests.QuestSouls.contents(t.getStrTemplate())
                if (!bossCapture(t.getStrTemplate())) return "CAPTURE_NOT_PREDEFINED_BOSS"
                if (catalog.get(10417) != "124:1") return "CAPTURE_BOSS_TEMPLATE_UNAVAILABLE"
                for (row in t.getStrTemplate().javaSplit(",")) {
                    val f = row.javaSplit("#")
                    val m = World.world.getMonstre(Integer.parseInt(f[3], 16))
                    if (m == null || m.getGrade(Integer.parseInt(f[1])) == null) return "CAPTURE_UNKNOWN_MONSTER_OR_GRADE"
                    if (!monsters.contains(Integer.parseInt(f[3], 16).toString() + ":" + Integer.parseInt(f[1]))) return "CAPTURE_CLIENT_INCOMPATIBLE"
                }
            } catch (e: Exception) {
                return "CAPTURE_CONTENT_INVALID"
            }
        }
        if (t.getType() == 18 && petCaps(t).isEmpty()) return "PET_WITHOUT_VALID_BONUS"
        return null
    }

    @JvmStatic
    fun fullSoul(type: Int): Boolean = type == 85 || type == 124 || type == 125

    /** Only complete, predefined boss gem compositions; never assemble unrelated monsters. */
    @JvmStatic
    fun bossCapture(stats: String?): Boolean {
        try {
            val ids = feature.frigost.quests.QuestSouls.contents(stats).keys
            for (boss in kernel.Constant.BOSS_ID) if (ids.contains(boss)) return true
        } catch (ignored: IllegalArgumentException) {
        }
        return false
    }

    @JvmStatic
    fun createBossCapture(id: Long, source: ObjectTemplate?, quantity: Int): GameObject? {
        if (source == null || !fullSoul(source.getType()) || rejection(source) != null) return null
        return `object`.entity.SoulStone(id, quantity, 10417, kernel.Constant.ITEM_POS_NO_EQUIPED,
            source.getStrTemplate(), 0, 0, -1)
    }

    @JvmStatic
    fun equipment(type: Int): Boolean = (type >= 1 && type <= 11) || type == 16 || type == 17 || type == 82

    @JvmStatic
    fun exoCandidates(natural: String?, effects: Map<Int, Int>): List<Int> {
        val result = ArrayList<Int>()
        for (id in SPECIAL) if (effects.getOrDefault(id, 0) > 0 && !hasEffect(natural, id)) return result
        for (id in SPECIAL) if (!hasEffect(natural, id) && effects.getOrDefault(id, 0) == 0) result.add(id)
        return result
    }

    @JvmStatic
    fun exotic(natural: String?, instance: String?): Boolean {
        if (instance == null) return false
        for (row in instance.javaSplit(",")) try {
            val f = row.javaSplit("#"); val id = Integer.parseInt(f[0], 16)
            for (special in SPECIAL) if (id == special && Integer.parseInt(f[1], 16) > 0 && !hasEffect(natural, id)) return true
        } catch (ignored: RuntimeException) {
        }
        return false
    }

    @JvmStatic
    fun petCaps(t: ObjectTemplate): MutableMap<Int, Int> {
        val result = TreeMap<Int, Int>()
        val pet = World.world.getPets(t.getId())
        if (pet == null) return result
        // Learned bonuses use the native weighted presupuesto, limited by explicit template maxima.
        val template = t.generateNewStatsFromTemplate(t.getStrTemplate(), true, 1).getEffects()
        if (pet.type > 0 && pet.max > 0) for (rule in pet.statsUp.javaSplit(";")) try {
            val stat = Integer.parseInt(rule.javaSplit("|")[0], 16); val weight = Formulas.getWeightByStat(stat)
            if (weight <= 0) continue
            var cap = Math.floor(pet.max / weight).toInt()
            if (template.getOrDefault(stat, 0) > 0) cap = Math.min(cap, template.get(stat)!!)
            if (cap > 0) result.put(stat, cap)
        } catch (ignored: RuntimeException) {
        }
        else if (pet.type <= 0 && pet.max > 0) {
            val fixed = t.generateNewStatsFromTemplate(pet.getJet(), true, 1).getEffects()
            for (e in fixed.entries) if (e.value > 0 && Formulas.getWeightByStat(e.key) > 0) {
                val cap = Math.min(e.value, Math.floor(pet.max / Formulas.getWeightByStat(e.key)).toInt())
                if (cap > 0) result.put(e.key, cap)
            }
        }
        return result
    }

    @JvmStatic
    fun createPet(t: ObjectTemplate, random: Random, minPercent: Int, maxPercent: Int): GameObject? {
        val caps = petCaps(t); if (caps.isEmpty()) return null
        val pet = World.world.getPets(t.getId()); val item = t.createNewItem(1, false, 1)
        if (pet!!.type <= 0) item!!.getStats().getEffects().putAll(caps)
        else {
            val stats = ArrayList(caps.keys); val id = stats[random.nextInt(stats.size)]
            val low = Math.max(1, Math.min(100, minPercent)); val high = Math.max(low, Math.min(100, maxPercent))
            val percent = low + random.nextInt(high - low + 1)
            item!!.getStats().getEffects().put(id, Math.max(1, caps.get(id)!! * percent / 100))
        }
        return item
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

