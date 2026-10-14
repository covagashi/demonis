package entity.npc

import client.Player
import other.Action
import quest.Quest

import java.util.ArrayList

class NpcAnswer(var id: Int) {

    var actions: ArrayList<Action> = ArrayList()
    var quest: Quest? = null

    fun addAction(action0: Action) {
        val actions = ArrayList<Action>()
        actions.addAll(this.actions)

        for (action1 in actions)
            if (action1.id == action0.id)
                this.actions.remove(action1)

        this.actions.add(action0)
    }

    fun apply(player: Player): Boolean {
        var leave = true
        for (action in this.actions)
            leave = action.apply(player, null, -1L, -1)
        return leave
    }

    fun isAnotherDialog(): Boolean {
        for (action in actions)
            if (action.id == 1) //1 = Discurso NPC
                return true
        return false
    }
}
