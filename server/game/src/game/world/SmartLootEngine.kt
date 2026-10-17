/*
Versión: 1.3.6.2
Author: Demonis contributor
Script/File: SmartLootEngine.java
Descripción: Aplica las reglas Smart Loot después del cálculo natif de drops, con compteur de pity configurable por personaje sin reemplazar el motor de origen.
Ejecutar como: Servidor Game
Contexto: Java 11 / Demonis Game 1.43.7 / Windows x64
*/
package game.world;

import fight.Fighter;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.attribute.FileTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Properties;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;

object SmartLootEngine {
    private val CONFIG_PATH: Path = Paths.get("config.properties")
    private val RUNTIME_PATH: Path = Paths.get("smart-loot-runtime.tsv")

    @Volatile
    private var configModified: FileTime = FileTime.fromMillis(0L)

    @Volatile
    private var runtimeModified: FileTime = FileTime.fromMillis(0L)

    @Volatile
    private var settings = Settings.disabled()

    @Volatile
    private var runtime = RuntimeData.empty()

    private val pityMisses = ConcurrentHashMap<String, Int>()

    @JvmStatic
    fun apply(objectsWon: MutableMap<Int, Int>?, winner: Fighter?, losers: List<Fighter?>?, groupProspecting: Int) {
        if (objectsWon == null || winner == null || losers == null) {
            return
        }

        try {
            refreshCaches()
            val currentSettings = settings
            val currentRuntime = runtime

            if (!currentSettings.enabled || !"provenance".equals(currentSettings.mode, ignoreCase = true)) {
                return
            }
            if (currentRuntime.rules.isEmpty()) {
                return
            }

            val prospecting = Math.max(0, winner.getPros())
            var eligibleCombat = false
            var smartLootDropped = false
            val eligibleRules = ArrayList<EligibleRule>()
            val pityKey = resolvePityKey(winner)

            for (loser in losers) {
                if (loser == null || loser.isInvocation() || loser.isDouble()
                        || loser.getMob() == null || loser.getMob()!!.template == null) {
                    continue
                }

                val monsterId = loser.getMob()!!.template.getId()
                if (currentRuntime.excludedMonsters.contains(monsterId)) {
                    continue
                }

                for (rule in currentRuntime.rules) {
                    if (rule.sourceMonsterId != monsterId
                            || feature.runeshield.RuneShieldSystem.isRuneShield(rule.itemTemplateId) // Upstream 1.8.102 (SmartLootEngine.java:79).
                            || currentRuntime.excludedItems.contains(rule.itemTemplateId)
                            || Math.max(0, groupProspecting) < rule.minProspecting
                            || World.world.getObjTemplate(rule.itemTemplateId) == null) {
                        continue
                    }

                    eligibleCombat = true
                    val chance = computeChance(rule, currentSettings, prospecting)
                    eligibleRules.add(EligibleRule(rule, chance))

                    if (ThreadLocalRandom.current().nextDouble(100.0) >= chance) {
                        continue
                    }

                    val quantity = resolveQuantity(rule, currentSettings)
                    objectsWon.merge(rule.itemTemplateId, quantity) { a, b -> a + b }
                    smartLootDropped = true
                }
            }

            if (smartLootDropped) {
                resetPityCounter(pityKey)
                return
            }

            if (!eligibleCombat || currentSettings.pityThreshold <= 1 || pityKey == null) {
                return
            }

            val misses = incrementPityCounter(pityKey)
            if (misses < currentSettings.pityThreshold) {
                return
            }

            val forcedRule = pickGuaranteedRule(eligibleRules)
            if (forcedRule == null) {
                return
            }

            val quantity = resolveQuantity(forcedRule.rule, currentSettings)
            objectsWon.merge(forcedRule.rule.itemTemplateId, quantity) { a, b -> a + b }
            resetPityCounter(pityKey)
        } catch (ignored: Exception) {
            /*
             * Una error Smart Loot nunca debe interrompre la fin de un
             * combate ni modificar el procesamiento de drops natifs.
             */
        }
    }

    @Synchronized
    @Throws(IOException::class)
    private fun refreshCaches() {
        val newConfigModified = getModifiedTime(CONFIG_PATH)
        if (newConfigModified != configModified) {
            settings = loadSettings()
            configModified = newConfigModified
        }

        if (!settings.enabled) {
            return
        }

        val newRuntimeModified = getModifiedTime(RUNTIME_PATH)
        if (newRuntimeModified != runtimeModified) {
            runtime = loadRuntime()
            runtimeModified = newRuntimeModified
        }
    }

    @Throws(IOException::class)
    private fun getModifiedTime(path: Path): FileTime {
        return if (Files.isRegularFile(path)) Files.getLastModifiedTime(path) else FileTime.fromMillis(0L)
    }

    @Throws(IOException::class)
    private fun loadSettings(): Settings {
        if (!Files.isRegularFile(CONFIG_PATH)) {
            return Settings.disabled()
        }

        val properties = Properties()
        Files.newInputStream(CONFIG_PATH).use { input ->
            properties.load(InputStreamReader(input, StandardCharsets.UTF_8))
        }

        return Settings(
                properties.getProperty("loot.global.enabled", "false").trim().toBoolean(),
                properties.getProperty("loot.global.mode", "provenance").trim(),
                parseDouble(properties.getProperty("loot.global.rate"), 1.0),
                parseDouble(properties.getProperty("loot.global.minRate"), 0.0),
                properties.getProperty("loot.global.respectProspecting", "true").trim().toBoolean(),
                parseInt(properties.getProperty("loot.global.maxQuantity"), 1),
                parseInt(properties.getProperty("loot.global.pity.threshold"), 0)
        )
    }

    @Throws(IOException::class)
    private fun loadRuntime(): RuntimeData {
        if (!Files.isRegularFile(RUNTIME_PATH)) {
            return RuntimeData.empty()
        }

        val rules = ArrayList<Rule>()
        val excludedMonsters = HashSet<Int>()
        val excludedItems = HashSet<Int>()

        for (line in Files.readAllLines(RUNTIME_PATH, StandardCharsets.UTF_8)) {
            if (line == null || line.trim().isEmpty() || line.startsWith("#")) {
                continue
            }

            val parts = line.split('\t').dropLastWhile { it.isEmpty() } // SmartLootEngine.java:186: split de Java, sin vacíos finales
            if (parts.size >= 7 && "R" == parts[0]) {
                rules.add(Rule(
                        parseInt(parts[1], 0),
                        parseInt(parts[2], 0),
                        parseDouble(parts[3], 0.0),
                        parseInt(parts[4], 0),
                        parseInt(parts[5], 1),
                        parseInt(parts[6], 1)
                ))
                continue
            }

            if (parts.size >= 3 && "X" == parts[0]) {
                val id = parseInt(parts[2], 0)
                if (id < 1) {
                    continue
                }
                if ("monster" == parts[1]) {
                    excludedMonsters.add(id)
                } else if ("item" == parts[1]) {
                    excludedItems.add(id)
                }
            }
        }

        return RuntimeData(
                Collections.unmodifiableList(rules),
                Collections.unmodifiableSet(excludedMonsters),
                Collections.unmodifiableSet(excludedItems)
        )
    }

    private fun computeChance(rule: Rule, currentSettings: Settings, prospecting: Int): Double {
        var chance = rule.chancePercent * currentSettings.rate
        if (currentSettings.respectProspecting) {
            chance *= Math.max(1.0, prospecting / 100.0)
        }
        if (currentSettings.minRate > 0.0) {
            chance = Math.max(chance, currentSettings.minRate)
        }
        return Math.max(0.0, Math.min(100.0, chance))
    }

    private fun resolveQuantity(rule: Rule, currentSettings: Settings): Int {
        var minQuantity = Math.max(1, rule.minQuantity)
        var maxQuantity = Math.max(minQuantity, rule.maxQuantity)
        if (currentSettings.maxQuantity > 0) {
            maxQuantity = Math.min(maxQuantity, currentSettings.maxQuantity)
            minQuantity = Math.min(minQuantity, maxQuantity)
        }

        return if (minQuantity == maxQuantity)
            minQuantity
        else
            ThreadLocalRandom.current().nextInt(minQuantity, maxQuantity + 1)
    }

    private fun pickGuaranteedRule(eligibleRules: List<EligibleRule>?): EligibleRule? {
        if (eligibleRules == null || eligibleRules.isEmpty()) {
            return null
        }

        var totalWeight = 0.0
        for (rule in eligibleRules) {
            totalWeight += Math.max(0.0001, rule.effectiveChance)
        }

        if (totalWeight <= 0.0) {
            return eligibleRules[0]
        }

        val cursor = ThreadLocalRandom.current().nextDouble(totalWeight)
        var running = 0.0
        for (rule in eligibleRules) {
            running += Math.max(0.0001, rule.effectiveChance)
            if (cursor <= running) {
                return rule
            }
        }

        return eligibleRules[eligibleRules.size - 1]
    }

    private fun resolvePityKey(winner: Fighter): String? {
        var character = invokeNoArg(winner, "getPersonnage")
        if (character == null) {
            character = invokeNoArg(winner, "getPlayer")
        }
        if (character == null) {
            return null
        }

        var numericId = invokeInteger(character, "getGuid")
        if (numericId == null) {
            numericId = invokeInteger(character, "getId")
        }
        if (numericId != null && numericId > 0) {
            return "char#$numericId"
        }

        var name = invokeString(character, "getName")
        if (name == null || name.trim().isEmpty()) {
            name = invokeString(character, "getPseudo")
        }
        if (name != null && name.trim().isNotEmpty()) {
            return "name#" + name.trim().lowercase()
        }

        return null
    }

    private fun invokeNoArg(target: Any, methodName: String): Any? {
        try {
            val method = target.javaClass.getMethod(methodName)
            return method.invoke(target)
        } catch (ignored: Exception) {
            return null
        }
    }

    private fun invokeInteger(target: Any, methodName: String): Int? {
        val value = invokeNoArg(target, methodName)
        if (value is Number) {
            return value.toInt()
        }
        if (value != null) {
            try {
                return value.toString().trim().toInt()
            } catch (ignored: NumberFormatException) {
                return null
            }
        }
        return null
    }

    private fun invokeString(target: Any, methodName: String): String? {
        val value = invokeNoArg(target, methodName)
        return value?.toString()
    }

    private fun incrementPityCounter(pityKey: String?): Int {
        if (pityKey == null) {
            return 0
        }
        return pityMisses.merge(pityKey, 1) { a, b -> a + b }!!
    }

    private fun resetPityCounter(pityKey: String?) {
        if (pityKey == null) {
            return
        }
        pityMisses.remove(pityKey)
    }

    private fun parseInt(value: String?, fallback: Int): Int {
        try {
            return (value?.trim() ?: "").toInt()
        } catch (ignored: NumberFormatException) {
            return fallback
        }
    }

    private fun parseDouble(value: String?, fallback: Double): Double {
        try {
            return (value?.trim()?.replace(',', '.') ?: "").toDouble()
        } catch (ignored: NumberFormatException) {
            return fallback
        }
    }

    private class Settings(
            val enabled: Boolean,
            val mode: String,
            rate: Double,
            minRate: Double,
            val respectProspecting: Boolean,
            maxQuantity: Int,
            pityThreshold: Int) {
        val rate: Double = Math.max(0.0, rate)
        val minRate: Double = Math.max(0.0, minRate)
        val maxQuantity: Int = Math.max(0, maxQuantity)
        val pityThreshold: Int = Math.max(0, pityThreshold)

        companion object {
            fun disabled(): Settings {
                return Settings(false, "provenance", 1.0, 0.0, true, 1, 0)
            }
        }
    }

    private class Rule(sourceMonsterId: Int, itemTemplateId: Int, chancePercent: Double,
                       minProspecting: Int, minQuantity: Int, maxQuantity: Int) {
        val sourceMonsterId: Int = Math.max(0, sourceMonsterId)
        val itemTemplateId: Int = Math.max(0, itemTemplateId)
        val chancePercent: Double = Math.max(0.0, chancePercent)
        val minProspecting: Int = Math.max(0, minProspecting)
        val minQuantity: Int = Math.max(1, minQuantity)
        val maxQuantity: Int = Math.max(this.minQuantity, maxQuantity)
    }

    private class EligibleRule(val rule: Rule, effectiveChance: Double) {
        val effectiveChance: Double = Math.max(0.0, effectiveChance)
    }

    private class RuntimeData(val rules: List<Rule>, val excludedMonsters: Set<Int>, val excludedItems: Set<Int>) {
        companion object {
            fun empty(): RuntimeData {
                return RuntimeData(
                        Collections.emptyList(),
                        Collections.emptySet(),
                        Collections.emptySet()
                )
            }
        }
    }
}
