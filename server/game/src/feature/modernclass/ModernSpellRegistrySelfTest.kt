/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellRegistrySelfTest.kt
Descripción: Verifica el registre de 154 hechizos modernos, préserve los 22 Roublard y aligne los 132 hechizos reconstruits sobria los primeros grados physiques Dofus Portal.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import feature.modernclass.combat.PortalRuntimeData

import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernSpellRegistrySelfTest")

object ModernSpellRegistrySelfTest {

    @JvmStatic
    fun main(args: Array<String>) {
        require(ModernSpellRegistry.getDefinitions().size == 154, "154 hechizos esperados.")
        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            require(ModernSpellRegistry.getClassSpellIds(classId).size == 22,
                    "22 hechizos esperados para la clase " + classId + ".")
        }

        verifyRoublardBaseline()
        verifyPortalScope()

        val aliases = HashSet<Int>()
        for (id in ModernSpellRegistry.getAllModernSpellIds()) {
            require(aliases.add(id), "Alias duplicado : " + id + ".")
        }

        log.info("R133_PORTAL_REGISTRY_OK spells=154 portal=132 roublard=22 grades=366 classes=7 perClass=22")
    }

    private fun verifyRoublardBaseline() {
        checkRoublard(21001, 13444, "Explobombe", 1)
        checkRoublard(21003, 13435, "Tornabombe", 1)
        checkRoublard(21005, 13436, "Bombe à Eau", 1)
        checkRoublard(21007, 13491, "Sismobombe", 1)
        checkRoublard(21009, 13432, "Détonateur", 5)
        checkRoublard(21011, 13442, "Pulsar", 10)
        checkRoublard(21013, 13440, "Espingole", 15)
        checkRoublard(21015, 13434, "Botte", 20)
        checkRoublard(21017, 13477, "Recel", 25)
        checkRoublard(21019, 14415, "Bombarde", 30)
        checkRoublard(21021, 13437, "Aimantation", 35)
        checkRoublard(21023, 13439, "Entourloupe", 40)
        checkRoublard(21025, 13429, "Roublabot", 45)
        checkRoublard(21027, 13438, "Dagues Boomerang", 50)
        checkRoublard(21029, 13431, "Roublardise", 55)
        checkRoublard(21031, 13433, "Extraction", 60)
        checkRoublard(21033, 13445, "Rémission", 65)
        checkRoublard(21035, 13473, "Mousquet", 70)
        checkRoublard(21037, 13441, "Poudre", 75)
        checkRoublard(21039, 13443, "Resquille", 80)
        checkRoublard(21041, 13446, "Dernier Souffle", 85)
        checkRoublard(21043, 13450, "Kaboom", 90)
    }

    private fun verifyPortalScope() {
        require(PortalRuntimeData.spellCount() == 132, "132 hechizos Portal esperados.")
        require(PortalRuntimeData.gradeCount() == 366, "366 grados Portal esperados.")

        for (alias in PortalRuntimeData.aliases()) {
            val definition = ModernSpellRegistry.getDefinition(alias)
            val firstRank = PortalRuntimeData.rank(alias, 1)

            require(definition != null, "Alias Portal ausente del registro : " + alias + ".")
            require(firstRank != null, "Premier grade Portal absent : " + alias + ".")
            require(PortalRuntimeData.classId(alias) == findClassId(alias),
                    "Classe Portal incohérente : " + alias + ".")
            require(firstRank!!.spellName == definition!!.name,
                    "Nom Portal incohérent : " + alias + " -> " + definition.name + ".")
            require(firstRank.unlockLevel == definition.acquisitionLevel,
                    "Nivel Portal incoherente : " + alias + " -> " + definition.acquisitionLevel
                            + " en lugar de " + firstRank.unlockLevel + ".")
        }
    }

    private fun findClassId(alias: Int): Int {
        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            if (ModernSpellRegistry.getClassSpellIds(classId).contains(alias)) return classId
        }
        return -1
    }

    private fun checkRoublard(alias: Int, source: Int, name: String, level: Int) {
        val definition = ModernSpellRegistry.getDefinition(alias)
        require(definition != null, "Alias Roublard absent : " + alias + ".")
        require(definition!!.sourceSpellId == source, "Source Roublard incorrecte : " + alias + ".")
        require(name == definition.name, "Nom Roublard incorrect : " + alias + " -> " + definition.name + ".")
        require(definition.acquisitionLevel == level, "Nivel Roublard incorrecto : " + alias + ".")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
