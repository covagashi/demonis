/*
Versión: 1.0.121-r155
Author: Demonis contributor
Script/File: NpcDialogueProtocol.java
Descripción: Válido los identificadores y las respuestas de cargas utiles de diálogo Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7
*/
package entity.npc

object NpcDialogueProtocol {

    @JvmStatic
    fun getQuestionId(payload: String?): Int {
        if (payload == null || payload.isEmpty()) {
            return -1
        }

        val header = java.util.regex.Pattern.compile("\\|").split(payload, -1)[0]
        val id = java.util.regex.Pattern.compile(";").split(header, -1)[0]
        try {
            return Integer.parseInt(id)
        } catch (ignored: NumberFormatException) {
            return -1
        }
    }

    @JvmStatic
    fun hasResponse(payload: String?, responseId: Int): Boolean {
        if (payload == null || payload.isEmpty()) {
            return false
        }

        val sections = java.util.regex.Pattern.compile("\\|").split(payload, -1)
        if (sections.size < 2 || sections[1].isEmpty()) {
            return false
        }

        for (response in java.util.regex.Pattern.compile(";").split(sections[1])) {
            try {
                if (Integer.parseInt(response) == responseId) {
                    return true
                }
            } catch (ignored: NumberFormatException) {
                // Una entrada mal formée nunca autoriza una acción servidor.
            }
        }
        return false
    }

    @JvmStatic
    fun getFallbackQuestionId(specification: String?): Int {
        if (specification == null || specification.isEmpty()) {
            return -1
        }

        val id = java.util.regex.Pattern.compile("\\|").split(specification, 2)[0]
        try {
            return Integer.parseInt(id)
        } catch (ignored: NumberFormatException) {
            return -1
        }
    }
}
