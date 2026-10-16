package game.handler

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }
