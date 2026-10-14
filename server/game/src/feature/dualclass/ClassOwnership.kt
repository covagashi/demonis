/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: ClassOwnership.java
Descripción: Resuelve el appartenance de un combatiente a su clase principal o secondaire.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / doble clase
*/
package feature.dualclass

import client.Player
import fight.Fighter

object ClassOwnership {
    @JvmStatic
    fun matches(primaryClass: Int, secondaryClass: Int, expectedClass: Int): Boolean {
        return expectedClass > 0 && (primaryClass == expectedClass || secondaryClass == expectedClass)
    }

    @JvmStatic
    fun matches(player: Player?, expectedClass: Int): Boolean {
        return player != null && matches(player.getClasse(), player.getSecondaryClass(), expectedClass)
    }

    @JvmStatic
    fun matches(fighter: Fighter?, expectedClass: Int): Boolean {
        return fighter != null && matches(fighter.getPlayer(), expectedClass)
    }
}
