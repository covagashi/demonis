/*
Versión: 1.0.121-r155
Author: Demonis contributor
Script/File: NpcDialogueProtocolSelfTest.java
Descripción: No-regresión local del protocolo de preguntas y respuestas PNJ.
Run as: java entity.npc.NpcDialogueProtocolSelfTest
Contexto: Java 11 / Dofus Retro 1.43.7
*/
package entity.npc

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("entity.npc.NpcDialogueProtocolSelfTest")

object NpcDialogueProtocolSelfTest {

    private var cases: Int = 0

    @JvmStatic
    fun main(args: Array<String>) {
        assertEquals(25, NpcDialogueProtocol.getQuestionId("25|144;365;357"))
        assertEquals(30, NpcDialogueProtocol.getQuestionId("30;paramètre|272;270"))
        assertEquals(30001, NpcDialogueProtocol.getQuestionId("30001|2963"))
        assertEquals(-1, NpcDialogueProtocol.getQuestionId(""))
        assertEquals(-1, NpcDialogueProtocol.getQuestionId("invalide|1"))

        assertTrue(NpcDialogueProtocol.hasResponse("25|144;365;357", 365))
        assertTrue(NpcDialogueProtocol.hasResponse("30;paramètre|272;270", 270))
        assertFalse(NpcDialogueProtocol.hasResponse("25|144;365;357", 9999))
        assertFalse(NpcDialogueProtocol.hasResponse("25", 144))
        assertFalse(NpcDialogueProtocol.hasResponse("25|", 144))

        assertEquals(4256, NpcDialogueProtocol.getFallbackQuestionId("4256|paramètres"))
        assertEquals(4256, NpcDialogueProtocol.getFallbackQuestionId("4256"))
        assertEquals(-1, NpcDialogueProtocol.getFallbackQuestionId(""))
        assertEquals(-1, NpcDialogueProtocol.getFallbackQuestionId("invalide|paramètres"))

        log.info("NPC_DIALOGUE_PROTOCOL_OK cases=" + cases + " optionalFields=1 guardedResponses=1")
    }

    private fun assertEquals(expected: Int, actual: Int) {
        cases++
        if (expected != actual) {
            throw AssertionError("Esperado " + expected + ", obtenido " + actual)
        }
    }

    private fun assertTrue(value: Boolean) {
        cases++
        if (!value) {
            throw AssertionError("El valor debía ser verdadero.")
        }
    }

    private fun assertFalse(value: Boolean) {
        cases++
        if (value) {
            throw AssertionError("El valor debía ser falso.")
        }
    }
}
