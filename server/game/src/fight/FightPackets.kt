package fight

import java.util.*
import kernel.Constant

// Trasladado de `Fight` en el sprint S05c: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Fight.getGTL(): String {
    var packet = "GTL"
    if (this.orderPlaying != null)
        for (f in this.orderPlaying!!)
            if(!f.isDead())
                packet += "|" + f.getId()
    return packet + (0x00).toChar()
}

fun Fight.parseFightInfos(): String {
    val infos = StringBuilder()
    infos.append(getId()).append(";")
    val time = startTime + TimeZone.getDefault().getRawOffset()
    infos.append((if (getStartTime() == 0L) "-1" else time)).append(";")
    // Team1
    infos.append("0,") // 0 porque siempre jugador :)
    when (getType()) {
        Constant.FIGHT_TYPE_CHALLENGE -> {
            infos.append("0,")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam0().values)).append(";")
            // Team2
            infos.append("0,")
            infos.append("0,")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
        }
        Constant.FIGHT_TYPE_AGRESSION -> {
            infos.append(getInit0().getPlayer()!!.get_align().toInt()).append(",")
            infos.append(getTeam0().size).append(";")
            // Team2
            infos.append("0,")
            infos.append(getInit1().getPlayer()!!.get_align().toInt()).append(",")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
        }
        Constant.FIGHT_TYPE_CONQUETE -> {
            infos.append(getInit0().getPlayer()!!.get_align().toInt()).append(",")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam0().values)).append(";")
            // Team2
            infos.append("0,")
            infos.append(getPrism()!!.alignement).append(",")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
        }
        // En el Java `case FIGHT_TYPE_PVM:` no tiene cuerpo y cae en el de `DOPEUL`
        // (`fight/Fight.java:7073-7085`); la conversión dejó la rama vacía y `fL` salía cortado.
        Constant.FIGHT_TYPE_PVM, Constant.FIGHT_TYPE_DOPEUL -> {
            infos.append("0,")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam0().values)).append(";")
            // Team2
            infos.append("1,")
            if (getTeam0().isEmpty())
                infos.append("0,")
            else
                infos.append(getTeam1()[getTeam1().keys.toTypedArray()[0]]!!.getMob()!!.template.getAlign()).append(",")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
        }
        // Team2

        Constant.FIGHT_TYPE_PVT -> {
            infos.append("0,")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam0().values)).append(";")
            // Team2
            infos.append("3,")
            infos.append("0,")
            infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
        }
    }
    return infos.toString()
}
