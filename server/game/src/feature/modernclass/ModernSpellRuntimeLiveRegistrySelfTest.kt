/*
Versión: 1.0.121-r84
Author: Demonis contributor
Script/File: ModernSpellRuntimeLiveRegistrySelfTest.java
Descripción: Verifica el registre live reduce a 154 hechizos y los alias runtime Roublard/Zobal conservés.
Ejecutar como: self-test servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernSpellRuntimeLiveRegistrySelfTest")

object ModernSpellRuntimeLiveRegistrySelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        if (ModernSpellRegistry.getDefinitions().size != 154) throw IllegalStateException("154 hechizos esperados.")
        for (c in ModernClassRegistry.getExpectedModernClassIds()) if (ModernSpellRegistry.getClassSpellIds(c).size != 22) throw IllegalStateException("22 hechizos esperados para " + c)
        assertAlias("ROUBLARD_EXPLOBOMBE", ModernSpellRegistry.ROUBLARD_EXPLOBOMBE, 21001)
        assertAlias("ROUBLARD_DETONATEUR", ModernSpellRegistry.ROUBLARD_DETONATEUR, 21009)
        assertAlias("ROUBLARD_PULSAR", ModernSpellRegistry.ROUBLARD_PULSAR, 21011)
        assertAlias("ROUBLARD_ENTOURLOUPE", ModernSpellRegistry.ROUBLARD_ENTOURLOUPE, 21023)
        assertAlias("ROUBLARD_POUDRE", ModernSpellRegistry.ROUBLARD_POUDRE, 21037)
        assertAlias("ZOBAL_BRINCADEIRA", ModernSpellRegistry.ZOBAL_BRINCADEIRA, 22001)
        assertAlias("ZOBAL_MASQUE_INTREPIDE", ModernSpellRegistry.ZOBAL_MASQUE_INTREPIDE, 22009)
        assertAlias("ZOBAL_PLASTRON", ModernSpellRegistry.ZOBAL_PLASTRON, 22011)
        assertAlias("ZOBAL_MASQUE_PLEUTRE", ModernSpellRegistry.ZOBAL_MASQUE_PLEUTRE, 22015)
        assertAlias("ZOBAL_MASQUE_PSYCHOPATHE", ModernSpellRegistry.ZOBAL_MASQUE_PSYCHOPATHE, 22019)
        assertAlias("ZOBAL_FURIA", ModernSpellRegistry.ZOBAL_FURIA, 22021)
        log.info("R84_RUNTIME_LIVE_REGISTRY_OK spells=154 roublard=22 zobal=22")
    }

    private fun assertAlias(n: String, a: Int, e: Int) {
        if (a != e) throw IllegalStateException(n + " : " + a + " attendu=" + e)
    }
}
