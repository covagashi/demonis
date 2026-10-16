package job

import java.util.ArrayList
import java.util.HashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("job.Job")

class Job(val id: Int, tools: String, crafts: String, skills: String) {

    private val tools = ArrayList<Int>()
    val skills = HashMap<Int, ArrayList<Int>>()
    private val crafts = HashMap<Int, ArrayList<Int>>()

    init {
        if (tools != "") {
            for (str in tools.javaSplit(",")) {
                try {
                    this.tools.add(Integer.parseInt(str))
                } catch (e: Exception) {
                    log.error("Error", e)
                }
            }
        }
        if (crafts != "") {
            for (str in crafts.javaSplit("|")) {
                try {
                    val skID = Integer.parseInt(str.javaSplit(";")[0])
                    val list = ArrayList<Int>()
                    for (str2 in str.javaSplit(";")[1].javaSplit(","))
                        list.add(Integer.parseInt(str2))
                    this.crafts[skID] = list
                } catch (e: Exception) {
                    log.error("Error", e)
                }
            }
        }
        if (skills.isNotEmpty() || skills != "") {
            for (arg0 in skills.javaSplit("|")) {
                val io = arg0.javaSplit(";")[0]
                val skill = arg0.javaSplit(";")[1]
                val list = ArrayList<Int>()

                for (arg1 in skill.javaSplit(","))
                    list.add(Integer.parseInt(arg1))

                for (arg1 in io.javaSplit(","))
                    this.skills[Integer.parseInt(arg1)] = list
            }
        }
    }

    fun isValidTool(id1: Int): Boolean {
        for (id in this.tools)
            if (id == id1)
                return true
        return false
    }

    fun getListBySkill(skill: Int): ArrayList<Int>? {
        return this.crafts[skill]
    }

    fun canCraft(skill: Int, template: Int): Boolean {
        if (this.crafts[skill] != null)
            for (id in this.crafts[skill]!!)
                if (id == template)
                    return true
        return false
    }

    fun isMaging(): Boolean {
        return (this.id > 42 && this.id < 51) || (this.id > 61 && this.id < 65)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

