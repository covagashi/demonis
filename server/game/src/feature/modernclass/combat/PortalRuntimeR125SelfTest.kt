/*
Versión: 1.0.121-r125
Author: Demonis contributor
Script/File: PortalRuntimeR125SelfTest.java
Descripción: Verifica los 44 hechizos Zobal y Steamer reconstruits según los mecánicas Dofus Portal y las formas de zona compatibles con el cliente Retro.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.Arrays
import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.PortalRuntimeR125SelfTest")

object PortalRuntimeR125SelfTest {
    private val ZOBAL_ALIASES = intArrayOf(
            22001, 22003, 22005, 22007, 22009, 22011, 22013, 22015, 22017, 22019, 22021,
            22023, 22025, 22027, 22029, 22031, 22033, 22035, 22037, 22039, 22041, 22043
    )
    private val STEAMER_ALIASES = intArrayOf(
            23026, 23002, 23042, 23033, 23025, 23018, 23022, 23004, 23027, 23043, 23041,
            23035, 23020, 23032, 23037, 23014, 23036, 23003, 23030, 23012, 23005, 23009
    )
    private val SUPPORTED_SHAPES = HashSet(Arrays.asList("C", "L", "O", "P", "T", "X"))

    @JvmStatic
    fun main(args: Array<String>) {
        require(ZobalRuntimeData.knownSpellCount() == 22, "22 hechizos Zobal esperados.")
        require(SteamerRuntimeData.knownSpellCount() == 22, "22 hechizos Steamer esperados.")
        require(ZobalRuntimeData.knownRankCount() == 66, "66 rangos Zobal esperados.")
        require(SteamerRuntimeData.knownRankCount() == 66, "66 rangos Steamer esperados.")

        verifyZobal()
        verifySteamer()
        verifyPortalSentinels()

        log.info("R125_PORTAL_RUNTIME_OK aliases=44 zobal=22 steamer=22 ranks=132 shapes=C,L,O,P,T,X")
    }

    private fun verifyZobal() {
        for (alias in ZOBAL_ALIASES) {
            require(ZobalRuntimeData.sourceSpellId(alias) > 0, "Fuente Portal Zobal ausente : " + alias)
            for (grade in 1..3) {
                val rank = ZobalRuntimeData.rank(alias, grade)
                require(rank != null && rank.grade == grade, "Rang Zobal absent : " + alias + "/" + grade)
                for (effect in rank!!.effects(false)) verifyShape(effect.shape, alias, grade)
                for (effect in rank.effects(true)) verifyShape(effect.shape, alias, grade)
            }
        }
    }

    private fun verifySteamer() {
        for (alias in STEAMER_ALIASES) {
            require(SteamerRuntimeData.sourceSpellId(alias) > 0, "Fuente Portal Steamer ausente : " + alias)
            for (grade in 1..3) {
                val rank = SteamerRuntimeData.rank(alias, grade)
                require(rank != null && rank.grade == grade, "Rang Steamer absent : " + alias + "/" + grade)
                for (effect in rank!!.effects(false)) verifyShape(effect.shape, alias, grade)
                for (effect in rank.effects(true)) verifyShape(effect.shape, alias, grade)
            }
        }
    }

    private fun verifyPortalSentinels() {
        val brincadeira = ZobalRuntimeData.rank(22001, 3)
        require(ZobalRuntimeData.sourceSpellId(22001) == 13425, "Source Portal Brincadeira incorrecte.")
        require(brincadeira!!.apCost == 2 && brincadeira.minRange == 1 && brincadeira.maxRange == 8, "Contraintes Brincadeira incorrectes.")
        require(brincadeira.firstEffect(99, false) != null, "Dommages Feu Brincadeira absents.")
        require(brincadeira.firstEffect(116, false) != null, "Reducción de alcance Brincadeira ausente.")

        val longueVue = SteamerRuntimeData.rank(23026, 3)
        require(SteamerRuntimeData.sourceSpellId(23026) == 13875, "Source Portal Longue-vue incorrecte.")
        require(longueVue!!.apCost == 3 && longueVue.maxRange == 6, "Contraintes Longue-vue incorrectes.")
        require(longueVue.firstEffect(97, false) != null, "Dommages Terre Longue-vue absents.")
        require(longueVue.firstEffect(6, false) != null, "Atracción Longue-vue ausente.")

        require(SteamerRuntimeData.sourceSpellId(23025) == 13824, "Source Portal Harponneuse incorrecte.")
        require(SteamerRuntimeData.rank(23025, 3)!!.firstEffect(98, false) != null, "Dommages Air Harponneuse absents.")
        require(SteamerRuntimeData.rank(23025, 3)!!.firstEffect(5, false) != null, "Empuje Harponneuse ausente.")

        require(SteamerRuntimeData.sourceSpellId(23018) == 13826, "Source Portal Évolution incorrecte.")
        require(SteamerRuntimeData.rank(23018, 3)!!.firstEffect(99, false) != null, "Dommages Feu Évolution absents.")
        require(SteamerRuntimeData.rank(23018, 3)!!.firstEffect(5, false) != null, "Empuje Evolución ausente.")

        require(SteamerRuntimeData.sourceSpellId(23022) == 13869, "Source Portal Gardienne incorrecte.")
        require(SteamerRuntimeData.sourceSpellId(23009) == 13829, "Fuente Portal Brise l'Âme incorrecta.")
        require(SteamerRuntimeData.sourceSpellId(23004) == 13867, "Source Portal Aspiration incorrecte.")
    }

    private fun verifyShape(shape: String, alias: Int, grade: Int) {
        require(SUPPORTED_SHAPES.contains(shape), "Forma de zona no soportada : " + shape + " en " + alias + "/" + grade)
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
