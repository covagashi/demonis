package area.map.entity

import kernel.Main
import other.Action

import java.util.ArrayList
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("area.map.entity.Tutorial")

class Tutorial(val id: Int, reward: String, start: String, end: String) {

    private val reward: ArrayList<Action?> = ArrayList(4)
    private var start: Action? = null
    private var end: Action? = null

    init {
        try {
            for (str in java.util.regex.Pattern.compile("\\$").split(reward)) {
                if (str.isEmpty()) {
                    this.reward.add(null)
                } else {
                    val split = java.util.regex.Pattern.compile("@").split(str)
                    if (split.size >= 2) {
                        this.reward.add(Action(Integer.parseInt(split[0]), split[1], "", null))
                    } else {
                        this.reward.add(Action(Integer.parseInt(split[0]), "", "", null))
                    }
                }
            }

            if (start.isEmpty()) {
                this.start = null
            } else {
                val split = java.util.regex.Pattern.compile("@").split(start)
                if (split.size >= 2)
                    this.start = Action(Integer.parseInt(split[0]), split[1], "", null)
                else
                    this.start = Action(Integer.parseInt(split[0]), "", "", null)
            }

            if (end.isEmpty()) {
                this.end = null
            } else {
                val split = java.util.regex.Pattern.compile("@").split(end)
                if (split.size >= 2)
                    this.end = Action(Integer.parseInt(split[0]), split[1], "", null)
                else
                    this.end = Action(Integer.parseInt(split[0]), "", "", null)
            }
        } catch (e: Exception) {
            log.error("Error", e)
            Main.INSTANCE.stop("Tutorial")
        }
    }

    fun getStart(): Action? {
        return start
    }

    fun getEnd(): Action? {
        return end
    }

    fun getReward(): ArrayList<Action?> {
        return reward
    }
}
