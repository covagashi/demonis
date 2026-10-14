/*
Versión: 1.0.121-r155
Author: Demonis contributor
Script/File: MagingIngredientPolicy.java
Descripción: Válido los ingredientes de una intento de forjamagia antes toda mutation de inventario.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7
*/
package job.maging

object MagingIngredientPolicy {

    const val SIGNATURE_RUNE_ID = 7508

    @JvmStatic
    fun validate(candidates: List<Candidate>?): Selection {
        return validate(candidates, -1)
    }

    @JvmStatic
    fun validate(candidates: List<Candidate>?, expectedObjectType: Int): Selection {
        if (candidates == null || candidates.isEmpty())
            return Selection.invalid("No se ha proporcionado ningún ingrediente de forjamagia.")

        var objectId: Long = -1
        var componentId: Long = -1
        var signatureId: Long = -1

        for (candidate in candidates) {
            if (candidate == null)
                return Selection.invalid("Un ingrediente de forjamagia es inencontrable.")
            if (candidate.requestedQuantity <= 0 || candidate.requestedQuantity > candidate.availableQuantity)
                return Selection.invalid("La cantidad pedida ya no está disponible en el inventario.")

            if (candidate.templateId == SIGNATURE_RUNE_ID) {
                if (signatureId != -1L || candidate.requestedQuantity != 1)
                    return Selection.invalid("Solo una runa de firma puede ser usada.")
                signatureId = candidate.guid
                continue
            }

            if (candidate.type == 26 || candidate.type == 78) {
                if (componentId != -1L)
                    return Selection.invalid("Solo una runa o poción puede ser usada por intento.")
                if (isDurabilityPotion(candidate.templateId))
                    return Selection.invalid("Las pociones de durabilidad no están soportadas por este taller.")
                if (!isSupportedComponent(candidate.templateId, candidate.type, candidate.registeredRune))
                    return Selection.invalid("Esta runa o poción no está referenciada para la forjamagia.")
                componentId = candidate.guid
                continue
            }

            if (!candidate.modifiableObject)
                return Selection.invalid("Este objeto no puede modificarse en este taller.")
            if (expectedObjectType > 0 && candidate.type != expectedObjectType)
                return Selection.invalid("El tipo de este objeto no corresponde a la especialidad del taller.")
            if (objectId != -1L || candidate.requestedQuantity != 1)
                return Selection.invalid("Solo un objeto puede ser modificado por intento.")
            objectId = candidate.guid
        }

        if (objectId == -1L || componentId == -1L)
            return Selection.invalid("Se requiere un objeto modificable y una runa válida.")

        return Selection.valid(objectId, componentId, signatureId)
    }

    @JvmStatic
    fun getExpectedItemTypeForSkill(skillId: Int): Int {
        return when (skillId) {
            1 -> 5
            113 -> 6
            115 -> 19
            116 -> 7
            117 -> 8
            118 -> 2
            119 -> 3
            120 -> 4
            163 -> 11
            164 -> 10
            165 -> 17
            166 -> 16
            167 -> 81
            168 -> 9
            169 -> 1
            else -> -1
        }
    }

    @JvmStatic
    fun isSupportedComponent(templateId: Int, type: Int, registeredRune: Boolean): Boolean {
        if (type == 26)
            return isElementPotion(templateId)
        if (type == 78)
            return registeredRune || isResetOrRarityRune(templateId)
        return false
    }

    @JvmStatic
    fun isModifiableObject(type: Int, paCost: Int, position: Int, obvijevanPosition: Int,
                           mimibioteId: Int, attached: Boolean): Boolean {
        val equipment = (type in 1..11)
                || (type in 16..22)
                || type == 81 || type == 102 || type == 114
                || paCost > 0
        return equipment && type != 18 && type != 82 && position == -1 &&
                obvijevanPosition == 0 && mimibioteId == -1 && !attached
    }

    @JvmStatic
    fun isElementPotion(templateId: Int): Boolean {
        return when (templateId) {
            1333, 1335, 1337, 1338, 1340, 1341, 1342, 1343, 1345, 1346, 1347, 1348 -> true
            else -> false
        }
    }

    @JvmStatic
    fun isDurabilityPotion(templateId: Int): Boolean {
        return templateId == 2529 || templateId == 2538 || templateId == 2539 ||
                templateId == 2540 || templateId == 2541 || templateId == 2543
    }

    @JvmStatic
    fun isResetOrRarityRune(templateId: Int): Boolean {
        return (templateId in 17197..17200) || (templateId in 17202..17205)
    }

    class Candidate(@JvmField val guid: Long, @JvmField val templateId: Int, @JvmField val type: Int,
                    @JvmField val requestedQuantity: Int, @JvmField val availableQuantity: Int,
                    @JvmField val registeredRune: Boolean, @JvmField val modifiableObject: Boolean)

    class Selection private constructor(@JvmField val valid: Boolean, @JvmField val error: String,
                                        @JvmField val objectId: Long, @JvmField val componentId: Long,
                                        @JvmField val signatureId: Long) {
        companion object {
            fun valid(objectId: Long, componentId: Long, signatureId: Long): Selection {
                return Selection(true, "", objectId, componentId, signatureId)
            }

            fun invalid(error: String): Selection {
                return Selection(false, error, -1, -1, -1)
            }
        }
    }
}
