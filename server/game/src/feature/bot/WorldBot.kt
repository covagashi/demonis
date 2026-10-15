/*
Versión: 1.0.5
Author: Demonis contributor
Script/File: WorldBot.kt
Descripción: Represente un personaje servidor leger usa para animer visuellement los mapas sin crear de cuenta ni de personaje persistant.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.bot

class WorldBot(val id: Int, val name: String, private val classId: Int, private val sex: Int, private val level: Int,
               private val color1: Int, private val color2: Int, private val color3: Int, var mapId: Short, var cellId: Int) {

    private val gfxId: Int = classId * 10 + sex
    private val orientation = 1
    var nextActionAt: Long = 0
    var moving: Boolean = false
    var movementEndsAt: Long = 0
    var pendingCell = -1
    var pendingMap: Short = -1

    fun parseToGM(): String {
        val str = StringBuilder()
        str.append(cellId).append(";").append(orientation).append(";0;")
        str.append(id).append(";").append(name).append(";").append(classId).append(";")
        str.append(gfxId).append("^100;").append(sex).append(";")
        str.append("0,0,0,").append(level + Math.abs(id)).append(";")
        str.append(Integer.toHexString(color1)).append(";")
        str.append(Integer.toHexString(color2)).append(";")
        str.append(Integer.toHexString(color3)).append(";")
        str.append(",,,,;")
        str.append(if (level > 99) (if (level > 199) 2 else 1) else 0).append(";")
        str.append(";;;;0;;0;")
        return str.toString()
    }
}
