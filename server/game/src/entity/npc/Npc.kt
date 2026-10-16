package entity.npc

import client.Player
import quest.Quest
import client.getQuestPersoByQuest

open class Npc(var id: Int, var cellId: Int, var orientation: Byte, var template: NpcTemplate) {

    fun parse(alter: Boolean, p: Player): String {
        val sock = StringBuilder()
        sock.append(if (alter) "~" else "+")
        sock.append(this.cellId).append(";")
        sock.append(this.orientation).append(";")
        sock.append("0").append(";")
        sock.append(this.id).append(";")
        sock.append(this.template.id).append(";")
        sock.append("-4").append(";")//tipo = NPC
        sock.append(this.template.gfxId).append("^")

        if (this.template.scaleX == this.template.scaleY)
            sock.append(this.template.scaleY).append(";")
        else
            sock.append(this.template.scaleX).append("x").append(this.template.scaleY).append(";")

        sock.append(this.template.sex).append(";")
        sock.append(if (this.template.color1 != -1) Integer.toHexString(this.template.color1) else "-1").append(";")
        sock.append(if (this.template.color2 != -1) Integer.toHexString(this.template.color2) else "-1").append(";")
        sock.append(if (this.template.color3 != -1) Integer.toHexString(this.template.color3) else "-1").append(";")
        sock.append(this.template.accessories).append(";")

        val q = this.template.quest
        val questPlayer = if (q == null) null else p.getQuestPersoByQuest(q)

        if (q == null)
            sock.append(-1).append(";")
        else if (questPlayer == null)
            sock.append(4).append(";")
        else
            sock.append(-1).append(";")

        sock.append(this.template.customArtWork)
        return sock.toString()
    }
}
