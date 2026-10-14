/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: ModernStateProtocol.java
Descripción: Guarda los estados oficio modernos lado servidor cuando el cliente Retro no puede los nombrar correctement.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / protocolo GA 950
*/
package feature.modernclass.combat

import common.SocketManager
import feature.modernclass.ModernSpellRegistry
import fight.Fight
import fight.Fighter

object ModernStateProtocol {
    /** Exacto extension catálogo, named by the additive cliente parche. No arbitrary Ids. */
    @JvmStatic
    fun isClientExtensionState(stateId: Int): Boolean {
        return when (stateId) {
            98, 99, 100,
            130, 131, 132, 157,
            290, 291, 292, 293, 295, 296,
            496, 513, 514, 515, 516, 517,
            601, 641, 665, 2136, 2230, 2511, 2512,
            3360, 3361, 3378, 3494, 3510, 3511, 3512,
            3589, 3645, 3681, 3735, 3743, 3795,
            3929, 3931, 4106, 4144, 4145, 5294,
            5305, 5306, 6023, 6032, 6094, 6095,
            6251, 6252, 6675, 6968, 6969, 6970,
            6971, 6980, 6990, 6993, 6994 -> true
            else -> false
        }
    }

    @JvmStatic
    fun isVisible(spellId: Int, stateId: Int): Boolean {
        // Passive spawn marker is server-only: native 95 means Sufrimiento I,
        // and the marker is applied before the invocación's GA 181 exists.
        if (stateId == 95 && ModernSpellRegistry.isModernSpell(spellId)) return false
        return SocketManager.isRetroClientStateId(stateId) || isClientExtensionState(stateId)
    }

    @JvmStatic
    fun send(fight: Fight, source: Fighter?, target: Fighter?,
             spellId: Int, stateId: Int, active: Boolean) {
        if (source == null || target == null || !isVisible(spellId, stateId)) return
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950,
                source.getId().toString(), target.getId().toString() + "," + stateId + "," + (if (active) 1 else 0))
    }

    @JvmStatic
    fun remove(fight: Fight, source: Fighter?, target: Fighter?, spellId: Int, stateId: Int) {
        if (target == null) return
        val active = target.haveState(stateId)
        target.setState(stateId, 0)
        target.debuffState(stateId)
        if (active) send(fight, source ?: target, target, spellId, stateId, false)
    }
}
