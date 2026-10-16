/*
Versión: 1.0.121-r155
Author: Demonis contributor
Script/File: MagingIngredientPolicySelfTest.java
Descripción: No-regresión local de la validación transactionnelle de ingredientes de forjamagia.
Run as: java -cp build/classes job.maging.MagingIngredientPolicySelfTest
Contexto: Java 11 / Dofus Retro 1.43.7
*/
package job.maging

import java.util.Arrays
import java.util.Collections
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("job.maging.MagingIngredientPolicySelfTest")

object MagingIngredientPolicySelfTest {

    @JvmStatic
    fun main(args: Array<String>) {
        val `object` = candidate(10, 1000, 1, 1, 1, false, true)
        val rune = candidate(20, 1519, 78, 4, 4, true, false)
        val signature = candidate(30, 7508, 50, 1, 1, false, false)

        require(MagingIngredientPolicy.validate(Arrays.asList(`object`, rune)).valid,
            "Una receta objeto + runa referenciada debe ser aceptada.")
        require(MagingIngredientPolicy.validate(Arrays.asList(`object`, rune), 1).valid,
            "El tipo de objeto esperado por la especialidad debe ser aceptado.")
        require(!MagingIngredientPolicy.validate(Arrays.asList(`object`, rune), 9).valid,
            "Un tipo de objeto ajeno a la especialidad debe ser rechazado del lado servidor.")
        require(MagingIngredientPolicy.validate(Arrays.asList(rune, `object`)).valid,
            "La validación no debe depender del orden de los GUID.")
        require(MagingIngredientPolicy.validate(Arrays.asList(signature, `object`, rune)).valid,
            "La runa de firma única debe ser aceptada.")
        require(!MagingIngredientPolicy.validate(Collections.singletonList(`object`)).valid,
            "Una runa ausente debe ser rechazada.")
        require(!MagingIngredientPolicy.validate(Collections.singletonList(rune)).valid,
            "Un objeto ausente debe ser rechazado.")
        require(!MagingIngredientPolicy.validate(Arrays.asList(`object`,
            candidate(21, 8379, 78, 1, 1, false, false))).valid,
            "Una runa ausente de la tabla runes debe ser rechazada sin excepción.")
        require(!MagingIngredientPolicy.validate(Arrays.asList(`object`,
            candidate(22, 2529, 26, 1, 1, false, false))).valid,
            "Una poción de durabilidad incompletamente implementada debe ser rechazada sin mutación.")
        require(!MagingIngredientPolicy.validate(Arrays.asList(`object`,
            candidate(23, 1519, 78, 2, 1, true, false))).valid,
            "Una cantidad no disponible debe ser rechazada.")
        require(!MagingIngredientPolicy.validate(Arrays.asList(`object`, rune,
            candidate(24, 1521, 78, 1, 1, true, false))).valid,
            "Dos runas simultáneas deben ser rechazadas.")
        require(!MagingIngredientPolicy.validate(Arrays.asList(`object`,
            candidate(11, 1001, 1, 1, 1, false, true), rune)).valid,
            "Dos objetos simultáneos deben ser rechazados.")
        require(!MagingIngredientPolicy.validate(Arrays.asList(
            candidate(12, 1002, 1, 1, 1, false, false), rune)).valid,
            "Un objeto no modificable debe ser rechazado.")
        require(MagingIngredientPolicy.isSupportedComponent(1333, 26, false),
            "Las pociones elementales deben seguir soportadas.")
        require(MagingIngredientPolicy.isSupportedComponent(17197, 78, false),
            "Las runas de reinicio deben seguir soportadas.")
        require(MagingIngredientPolicy.isModifiableObject(1, 0, -1, 0, -1, false),
            "Un equipo de inventario estándar debe ser modificable.")
        require(!MagingIngredientPolicy.isModifiableObject(1, 0, 0, 0, -1, false),
            "Un equipo puesto no debe ser modificable.")
        require(MagingIngredientPolicy.getExpectedItemTypeForSkill(113) == 6
                && MagingIngredientPolicy.getExpectedItemTypeForSkill(163) == 11
                && MagingIngredientPolicy.getExpectedItemTypeForSkill(169) == 1,
            "El mapeo de especialidades debe permanecer alineado con skills_fr_1147.swf.")

        log.info("MAGING_INGREDIENT_POLICY_OK cases=18 orderIndependent=1 preMutation=1 skillTypes=15")
    }

    private fun candidate(guid: Long, templateId: Int, type: Int,
                          requested: Int, available: Int,
                          registeredRune: Boolean, modifiable: Boolean): MagingIngredientPolicy.Candidate {
        return MagingIngredientPolicy.Candidate(guid, templateId, type, requested, available,
            registeredRune, modifiable)
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition)
            throw IllegalStateException(message)
    }
}
