/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaDialogs.java
Descripción: Extensions additives acotadas de accueils actuales, sin reemplazar su texto.
Ejecutar como: Servidor Game Demonis
Contexto: Respuestas reservadas, associées al verdadero PNJ y a su mapa servidor.
*/
package feature.gladiatrool

object GladiaDialogs {
    const val VIEW = 53000
    const val ACCEPT_MARATHON = 53001
    const val CLAIM_MARATHON = 53002
    const val ACCEPT_TWELVE = 53003
    const val CLAIM_TWELVE = 53004
    const val CLAIM_KARNAGE = 53005
    const val ACCEPT_SACHEUR = 53006
    const val CLAIM_SACHEUR = 53007

    @JvmStatic
    fun context(npc: Int, map: Int, question: Int): Boolean {
        return npc == 1455 && map == 12277 && question == 9041 || npc == 405 && (map == 12277 && (question == 7904 || question == 7905) || map >= 15000 && map <= 15080 && (map - 15000) % 8 == 0 && question >= 9601 && question <= 9611) || npc == 1453 && map == 3451 && question == 9612
    }

    @JvmStatic
    fun reserved(answer: Int): Boolean = answer in VIEW..CLAIM_SACHEUR

    @JvmStatic
    fun extend(original: String, npc: Int, map: Int, question: Int, level: Int, marathon: Boolean): String {
        return extend(original, npc, map, question, level, marathon, false)
    }

    @JvmStatic
    fun extend(original: String, npc: Int, map: Int, question: Int, level: Int, marathon: Boolean, sacheur: Boolean): String {
        if (level < 50 || !context(npc, map, question)) return original
        var result = append(original, VIEW)
        if (npc == 1455 && marathon) {
            result = append(result, ACCEPT_MARATHON); result = append(result, CLAIM_MARATHON)
        }
        if (npc == 405 && map == 12277) {
            result = append(result, ACCEPT_TWELVE); result = append(result, CLAIM_TWELVE)
        }
        if (npc == 405 && map == 12277 && sacheur) {
            result = append(result, ACCEPT_SACHEUR); result = append(result, CLAIM_SACHEUR)
        }
        if (npc == 1453 && map == 3451) result = append(result, CLAIM_KARNAGE)
        return result
    }

    private fun append(original: String, id: Int): String {
        val at = original.indexOf('|')
        if (at >= 0) for (answer in original.substring(at + 1).javaSplit(";")) if (answer == Integer.toString(id)) return original
        return original + (if (at < 0) "|" else if (original.endsWith("|")) "" else ";") + id
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

