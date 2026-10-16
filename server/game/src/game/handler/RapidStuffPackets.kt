package game.handler

import `object`.GameObject
import client.Player
import common.SocketManager
import database.Database
import game.GameClient
import game.world.World
import java.util.*
import other.QuickSets
import client.refreshObjectsClass
import client.getEquippedObjects

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class RapidStuffPackets(private val client: GameClient) {
    private var action: Long get() = client.action; set(v) { client.action = v }
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Native movement may announce class hechizo bonuses before a condición refuses the objeto.
     * Reconcile this new QuickSet ruta from actual equipment, including partial applications. */
    fun refreshHeroQuickSetSpellBonuses() {
        for (spell in player!!.getObjectsClassSpell().entries)
            for (effect in spell.value.keys) SocketManager.SEND_SB_SPELL_BOOST(player!!, effect.toString() + ";" + spell.key + ";0")
        player!!.getObjectsClassSpell().clear()
        player!!.refreshObjectsClass()
    }

    /** Retro 1.43.7 native QuickSets: oculto replies only follow a successful escribe. */
    @Synchronized
        fun parseNativeRapidStuff(packet: String) {
        val player = this.player ?: return
        if(player==null||packet.length<3||packet.length>200)return
        try{
            val problem =feature.heroes.HeroTeamActions.unavailable(player)
            if(problem!=null){player.sendMessage("Equipamiento rápido : "+problem);return;}
            val action =packet[1];
    val parts =java.util.regex.Pattern.compile("\\|").split(packet.substring(2), -1)
            val number =(parts[0]).toInt()
            if (number < 0 || number >= 10 || "ESLD".indexOf(action) < 0 || parts.size != (if (action == 'E') 3 else 1)) throw IllegalArgumentException()
            synchronized(QuickSets::class.java){
                val old =World.world.getSetByPersoIDandNB(player.getId(),number)
                if(action=='L'){if(old==null){player.sendMessage("Este conjunto está vacío.");return;}
    try{client.setSets(java.lang.String.valueOf(number));}finally{refreshHeroQuickSetSpellBonuses();}
    return;}
                if(action=='D'){
                    if(old!=null){if(!Database.getStatics().getSetsData()!!.delete(old)){player.sendMessage("Fallo de eliminación : conjunto conservado.");return;}
    (World.world.getQuickSets() as java.util.Map<Int, *>).remove(old.id);}
                    val shortcutsToRemove = java.util.ArrayList<Int>()
                    for (entry in player.getInventoryShortcuts().entries)
                        if (entry.value == -(number + 1).toLong()) shortcutsToRemove.add(entry.key)
                    for (pos in shortcutsToRemove) { player.getInventoryShortcuts().remove(pos); client.send("OrR" + pos); }
                    if (!shortcutsToRemove.isEmpty()) Database.getStatics().playerData.updateInventoryShortcuts(player)
                    SocketManager.send(player,"xC"+number+"|0|");return
                }
                if(action=='S'&&old==null){player.sendMessage("Nombra primero este conjunto.");return;}
                val icon = if (action=='E') (parts[1]).toInt() else old!!.icon;
    val name = if (action=='E') parts[2].trim() else old!!.name
                if(icon<1||icon>30||name!!.length<3||name.length>20||name.matches(Regex(".*[\\r\\n\\x00*<>].*")))throw IllegalArgumentException()
                // xE renames an existing ensemble; xS explicitly replaces its equipment.
                val objects = if (old!=null&&action=='E') old.objects else player.getEquippedObjects().stream().filter { o -> o.getPosition()>=0&&o.getPosition()<=16 }.sorted(Comparator.comparingInt(GameObject::getPosition)).map { o -> o.getGuid().toString()+","+o.getPosition() }.collect(java.util.stream.Collectors.joining(";"))
                val saved = QuickSets(if (old == null) Database.getStatics().getSetsData()!!.getNextId() else old.id, player.getId(), number, name, (objects)!!, icon)
                val written = if (old==null) Database.getStatics().getSetsData()!!.add(saved) else Database.getStatics().getSetsData()!!.updateInfos(saved)
                if(!written){player.sendMessage("Fallo de registro : conjunto anterior conservado.");return;}
                World.world.addSets(saved);SocketManager.send(player,"xC"+number+"|"+icon+"|"+name)
                player.sendMessage("Ensemble « "+name+" » registrado por el servidor.")
            }
        }catch (error: IllegalArgumentException){player.sendMessage("Conjunto inválido : emplazamiento, icono o nombre incorrecto.");}
    }
}
