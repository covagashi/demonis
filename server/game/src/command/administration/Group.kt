package command.administration;

import database.Database;

import java.util.ArrayList;

class Group(val id: Int, val name: String, isPlayerParam: Boolean, commands: String) {

    private val isPlayer: Boolean = isPlayerParam
    private var commands: MutableList<Command?> = ArrayList()

    init {
        if (commands.equals("all", ignoreCase = true)) {
            @Suppress("UNCHECKED_CAST")
            this.commands = Command.commands as MutableList<Command?>
        } else {
            if (commands.contains(",")) {
                for (str in commands.javaSplit(","))
                    this.commands.add(Command.getCommandById(str.toInt()))
            } else {
                this.commands.add(Command.getCommandById(commands.toInt()))
            }
        }

        groups.add(this)
    }

    fun isPlayer(): Boolean {
        return isPlayer
    }

    fun getCommands(): List<Command?> {
        return commands
    }

    fun haveCommand(name: String): Boolean {
        for (command in this.commands)
            if (command!!.getArguments()[0].equals(name, ignoreCase = true))
                return true
        return false
    }

    companion object {
        private val groups: MutableList<Group> = ArrayList()

        @JvmStatic
        fun reload() {
            groups.clear()
            Database.getStatics().groupData!!.load(null)
        }

        @JvmStatic
        fun getGroupeById(id: Int): Group? {
            for (group in groups)
                if (group.id == id)
                    return group
            return null
        }

        @JvmStatic
        fun getGroups(): List<Group> {
            return groups
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

