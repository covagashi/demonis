// Port de upstream 1.8.102 (feature/runeshield/RuneShieldConfig.java, sprint S07).
package feature.runeshield

import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import java.io.IOException
import java.math.BigDecimal
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.nio.file.StandardCopyOption
import java.util.Locale
import java.util.Properties
import java.util.SortedMap
import java.util.TreeMap

private val log = org.slf4j.LoggerFactory.getLogger("feature.runeshield.RuneShieldConfig")

/** One policy file for Java and the administration. Invalid settings abort
 * loading; no silent fallback or mutation of possessed objects. Restart only. */
class RuneShieldConfig @Throws(IOException::class) constructor(p: Properties, policy: Path) {
    @JvmField val chances = IntArray(4)
    @JvmField val capacityUnits = IntArray(4)
    @JvmField val caps: MutableMap<Int, IntArray> = LinkedHashMap()
    @JvmField val weightUnits: MutableMap<Int, Int> = LinkedHashMap()
    @JvmField val cost: MutableMap<Int, Int> = LinkedHashMap()
    private val labels: MutableMap<Int, String> = HashMap()
    @JvmField val effective: SortedMap<String, String> = TreeMap()
    @JvmField val enabled: Boolean
    @JvmField val dropEnabled: Boolean
    @JvmField val starterEnabled: Boolean
    @JvmField val colorMode: String?
    @JvmField val defaultDropPercent: Double
    @JvmField val dropMinProspecting: Int

    init {
        val doc = ObjectMapper().readTree(Files.readAllBytes(policy))
        require(
            "demonis-rune-shield-policy-1" == doc.path("format").asText() && doc.path("unit").asInt() == UNIT &&
                doc.path("templateId").asInt() == TEMPLATE_ID && doc.path("restartRequired").asBoolean(),
        ) { "Unsupported runic policy" }
        val tiers = doc.path("tiers")
        require(tiers.size() == 4) { "Runic tiers" }
        for (i in 0 until 4) require(tiers.get(i).asText() == RuneShieldRarity.entries[i].key) { "Runic tier identity" }
        doc.path("settings").fields().forEachRemaining { e -> value(p, e.key, e.value, e.value.get("default")) }
        enabled = java.lang.Boolean.parseBoolean(effective["runeShield.enabled"])
        dropEnabled = java.lang.Boolean.parseBoolean(effective["runeShield.dropEnabled"])
        starterEnabled = java.lang.Boolean.parseBoolean(effective["runeShield.starterEnabled"])
        colorMode = effective["runeShield.colorMode"]
        defaultDropPercent = java.lang.Double.parseDouble(effective["runeShield.defaultDropPercent"])
        dropMinProspecting = Integer.parseInt(effective["runeShield.dropMinProspecting"])
        var sum = 0
        for (tier in 0 until 4) {
            val key = tiers.get(tier).asText()
            chances[tier] = BigDecimal(value(p, "runeShield.rarity.$key", doc.get("rarity"), doc.get("rarity").get("defaults").get(tier))).movePointRight(2).intValueExact()
            sum += chances[tier]
            capacityUnits[tier] = Math.multiplyExact(UNIT, Integer.parseInt(value(p, "runeShield.capacity.$key", doc.get("capacity"), doc.get("capacity").get("defaults").get(tier))))
            require(tier == 0 || capacityUnits[tier] >= capacityUnits[tier - 1]) { "Runic capacities must be nondecreasing" }
        }
        require(sum == 10000) { "Runic probabilities must total 100%" }
        val ordinary = Integer.parseInt(effective["runeShield.ordinaryRuneFactor"])
        for (stat in doc.path("stats")) {
            val id = stat.path("id").asInt()
            require(!caps.containsKey(id) && STATS.any { n -> n == id }) { "Runic stat identity" }
            val cap = IntArray(4)
            val bounds: JsonNode = ObjectMapper().createObjectNode().put("min", 0).put("max", stat.path("capMax").asInt())
            for (tier in 0 until 4) {
                cap[tier] = Integer.parseInt(value(p, "runeShield.cap." + id + "." + tiers.get(tier).asText(), bounds, stat.path("caps").get(tier)))
                require(tier == 0 || cap[tier] >= cap[tier - 1]) { "Runic caps must be nondecreasing" }
            }
            caps[id] = cap
            labels[id] = stat.path("label").asText()
            val weight = BigDecimal(value(p, "runeShield.weight.$id", doc.get("weightBounds"), stat.get("weight"))).multiply(BigDecimal.valueOf(UNIT.toLong())).intValueExact()
            weightUnits[id] = weight
            cost[id] = if (special(id)) Integer.parseInt(value(p, "runeShield.runeCost.$id", doc.get("specialRuneCostBounds"), stat.get("runeCost"))) else ordinary
        }
        require(caps.size == STATS.size) { "Incomplete runic stats" }
        for (key in p.stringPropertyNames()) require(!key.startsWith("runeShield.") || effective.containsKey(key)) { "Unknown setting: $key" }
    }

    private fun value(p: Properties, key: String, rule: JsonNode?, fallback: JsonNode?): String {
        require(rule != null && fallback != null) { "Missing policy: $key" }
        var s = p.getProperty(key, fallback.asText()).trim()
        val type = rule.path("type").asText(if (rule.has("precision")) "decimal" else "integer")
        if (type == "boolean") {
            require(s == "true" || s == "false") { key }
        } else if (type == "enum") {
            var found = false
            for (n in rule.path("values")) found = found or (n.asText() == s)
            require(found) { key }
        } else {
            require(s.matches(Regex(if (type == "integer") "(?:0|[1-9][0-9]*)" else "(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?"))) { key }
            val n = BigDecimal(s)
            require(
                n >= BigDecimal(rule.path("min").asText()) && n <= BigDecimal(rule.path("max").asText()) &&
                    n.scale() <= rule.path("precision").asInt(0),
            ) { key }
            s = n.stripTrailingZeros().toPlainString()
        }
        effective[key] = s
        return s
    }

    private fun attest(policy: ByteArray) {
        var temp: Path? = null
        try {
            val report: MutableMap<String, Any> = LinkedHashMap()
            report["format"] = "demonis-rune-shield-loaded-1"
            report["date"] = java.time.Instant.now().toString()
            report["pid"] = ProcessHandle.current().pid()
            report["effective"] = effective
            val hash = StringBuilder()
            for (b in java.security.MessageDigest.getInstance("SHA-256").digest(policy)) hash.append(String.format(Locale.ROOT, "%02x", b.toInt() and 255))
            report["policyHash"] = hash.toString()
            val dir = Paths.get("runtime")
            Files.createDirectories(dir)
            temp = Files.createTempFile(dir, "runic-loaded-", ".tmp")
            ObjectMapper().writerWithDefaultPrettyPrinter().writeValue(temp.toFile(), report)
            Files.move(temp, dir.resolve("rune-shield-loaded.json"), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
        } catch (ignored: Exception) {
            // Como en Java: el fallo de la atestación solo se avisa, sin la traza.
            log.warn("Loaded settings attestation unavailable; saved settings must not be presented as active.")
        } finally {
            if (temp != null) {
                try {
                    Files.deleteIfExists(temp)
                } catch (ignored: IOException) {
                    // Limpieza del temporal sin consecuencias, como en Java.
                }
            }
        }
    }

    fun label(stat: Int): String = labels.getOrDefault(stat, "Desconocida")

    companion object {
        const val TEMPLATE_ID = 19000
        const val UNIT = 20

        @JvmField val STATS = intArrayOf(118, 126, 123, 119, 125, 124, 176, 174, 138, 112, 115, 178, 182, 117, 128, 111)

        @JvmStatic
        fun load(): RuneShieldConfig {
            val p = Properties()
            val policy = Paths.get("config", "rune-shield-policy.json")
            try {
                Files.newInputStream(Paths.get("config.properties")).use { input ->
                    p.load(input)
                    val before = Files.readAllBytes(policy)
                    val config = RuneShieldConfig(p, policy)
                    check(before.contentEquals(Files.readAllBytes(policy))) { "Runic policy changed while loading" }
                    config.attest(before)
                    return config
                }
            } catch (e: IOException) {
                throw IllegalStateException("Runic settings unavailable", e)
            }
        }

        @JvmStatic
        fun special(stat: Int): Boolean = stat == 111 || stat == 128 || stat == 117 || stat == 182
    }
}
