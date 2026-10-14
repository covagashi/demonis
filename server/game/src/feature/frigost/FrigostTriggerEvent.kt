/*
Versión: 1.0.0
Author: Demonis contributor
Script/File: FrigostTriggerEvent.java
Descripción: Define los eventos de combate utilisables por los hechizos disparados Frigost sin depender de un boss particular.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.frigost

enum class FrigostTriggerEvent {
    TURN_START,
    TURN_END,
    WEAPON_HIT,
    SPELL_HIT,
    DEATH,
    AP_REMOVED,
    MP_REMOVED,
    PUSHED,
    MELEE_DAMAGE,
    DISTANCE_DAMAGE,
    PUSH_COLLISION_PRIMARY,
    PUSH_COLLISION_ADJACENT,
    HEAL_EVENT,
    TACKLE,
    DAMAGE_ANY,
    DAMAGE_BY_LAUNCHER,
    SUMMON_DAMAGE
}
