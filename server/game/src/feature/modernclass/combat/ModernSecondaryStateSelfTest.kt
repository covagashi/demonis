/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: ModernSecondaryStateSelfTest.java
Descripción: Verifica el autorisation principal/secondaire y el filtrage de estados inconnus del cliente Retro.
Run as: java feature.modernclass.combat.ModernSecondaryStateSelfTest
Contexto: Java 11 / Dofus Retro 1.43.7
*/
package feature.modernclass.combat

import common.SocketManager
import feature.dualclass.ClassOwnership
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.ModernSecondaryStateSelfTest")

object ModernSecondaryStateSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        require(ClassOwnership.matches(25, 23, 25), "Classe principale moderne refusée.")
        require(ClassOwnership.matches(25, 23, 23), "Classe secondaire moderne refusée.")
        require(!ClassOwnership.matches(25, 23, 24), "Clase extraña autorizada.")
        require(ClassOwnership.matches(9, 21, 21), "Roublard secondaire refusé.")

        for (known in intArrayOf(0, 3, 7, 8, 42, 76, 96, 101, 104)) {
            require(SocketManager.isRetroClientStateId(known), "Estado Retro conocido filtrado : " + known + ".")
        }
        for (unknown in intArrayOf(20, 25, 45, 59, 62, 94, 98, 99, 100, 290, 293, 516, 6252)) {
            require(!SocketManager.isRetroClientStateId(unknown), "Estado cliente desconocido expuesto : " + unknown + ".")
        }
        require(ModernStateProtocol.isVisible(22009, 96), "Estado Intaclable no sincronizado.")
        for (state in intArrayOf(98, 99, 100, 290, 293, 513, 514, 515, 516, 517, 3361, 6252))
            require(ModernStateProtocol.isVisible(22009, state), "Estado moderno necesario al cliente ausente : " + state)
        require(!ModernStateProtocol.isVisible(21001, 95), "Marcador pasivo enviado antes de la entidad.")
        require(!ModernStateProtocol.isVisible(22009, 987654), "Estado arbitrario expuesto.")
        require(ModernStateProtocol.isVisible(26037, 42), "Estado Debilitado Retro filtrado.")
        val packetFilter = SocketManager::class.java.getDeclaredMethod("isUnsupportedStatePacket", Integer.TYPE, String::class.java)
        packetFilter.isAccessible = true
        for (state in intArrayOf(98, 99, 100, 290, 293, 513, 514, 515, 516, 517, 3361, 6252))
            for (active in intArrayOf(0, 1))
                require(!(packetFilter.invoke(null, 950, "42," + state + "," + active) as Boolean), "Paquete de estado necesario filtrado : " + state)
        require(packetFilter.invoke(null, 950, "42,987654,1") as Boolean, "Paquet arbitraire exposé.")

        log.info("R146_MODERN_SECONDARY_STATE_OK ownership=primary_or_secondary"
                + " retroStates=0..104 exact nativeUnknown=13 modernStatesSynchronized=true passive95Hidden=true")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
