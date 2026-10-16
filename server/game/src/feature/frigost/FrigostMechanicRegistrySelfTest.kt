package feature.frigost

import java.util.Arrays
import java.util.List
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.frigost.FrigostMechanicRegistrySelfTest")

/** No-regression verificación for the Frigost final-boss runtime registry. */
object FrigostMechanicRegistrySelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val expected = Arrays.asList(
                FrigostBossCatalog.ROYALMOUTH,
                FrigostBossCatalog.MANSOT_ROYAL,
                FrigostBossCatalog.BEN_LE_RIPATE,
                FrigostBossCatalog.OBSIDIANTRE,
                FrigostBossCatalog.TENGU_GIVREFOUX,
                FrigostBossCatalog.KORRIANDRE,
                FrigostBossCatalog.KOLOSSO,
                FrigostBossCatalog.GLOURSELESTE,
                FrigostBossCatalog.GROLLOUM,
                FrigostBossCatalog.NILEZA,
                FrigostBossCatalog.KLIME,
                FrigostBossCatalog.SYLARGH,
                FrigostBossCatalog.MISSIZ_FRIZZ,
                FrigostBossCatalog.COMTE_HAREBOURG)

        val registry = FrigostMechanicRegistry
        for (bossId in expected) {
            if (!registry.isImplemented(bossId)) {
                throw AssertionError("Missing Frigost mechanic for boss " + bossId)
            }
        }
        if (registry.getImplementedMechanics().size != expected.size) {
            throw AssertionError("Unexpected Frigost registry size: "
                    + registry.getImplementedMechanics().size)
        }
        log.info("FRIGOST_R12_MECHANICS_OK mechanics=" + expected.size)
    }
}
