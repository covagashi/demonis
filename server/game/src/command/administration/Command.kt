package command.administration;

import database.Database;

import java.util.ArrayList;

class Command(val id: Int, command: String, args: String?, description: String?) {

    private val namesString: ArrayList<String> = ArrayList()
    private val arguments: Array<String> = arrayOf("", "", "")

    init {
        if (command.contains("|")) {
            for (name in command.javaSplit("|")) {
                namesString.add(name)
            }
            this.arguments[0] = command.javaSplit("|")[0]
        } else {
            namesString.add(command)
            this.arguments[0] = command
        }

        this.arguments[1] = args ?: ""
        this.arguments[2] = description ?: ""

        commands.add(this)
    }

    fun getnamesString(): ArrayList<String> {
        return namesString
    }

    fun getArguments(): Array<String> {
        return arguments
    }

    companion object {
        @JvmField
        var commands: MutableList<Command> = ArrayList()

        @JvmStatic
        fun getCommandById(id: Int): Command? {
            for (command in commands)
                if (command.id == id)
                    return command
            return null
        }

        @JvmStatic
        fun reload() {
            commands.clear()
            Database.getStatics().commandData!!.load(null)
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

