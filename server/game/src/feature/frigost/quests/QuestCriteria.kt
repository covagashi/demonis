package feature.frigost.quests

import java.util.*

/** Estricto parser: unsupported or malformed criteria never grant access. */
object QuestCriteria {
    fun interface Facts {
        fun test(token: String, comparison: Char, arguments: List<Long>): Boolean
    }

    fun interface Expression {
        fun evaluate(facts: Facts): Boolean
    }

    private val KNOWN = Collections.unmodifiableSet(HashSet(Arrays.asList(
        "PL", "PJ", "Qa", "Qf", "Qo", "PO", "PZ", "Sc", "DD", "DH", "BT", "Ps", "Pa")))

    private class Parser(private val input: String) {
        private var cursor = 0
        private var depth = 0

        fun parse(): Expression {
            val expression = or(); space()
            if (cursor != input.length) throw invalid()
            return expression
        }

        private fun or(): Expression {
            var result = and()
            while (take('|')) {
                val a = result; val b = and(); result = Expression { f -> a.evaluate(f) || b.evaluate(f) }
            }
            return result
        }

        private fun and(): Expression {
            var result = atom()
            while (take('&')) {
                val a = result; val b = atom(); result = Expression { f -> a.evaluate(f) && b.evaluate(f) }
            }
            return result
        }

        private fun atom(): Expression {
            if (++depth > 32) throw invalid()
            try {
                if (take('(')) {
                    val result = or(); if (!take(')')) throw invalid(); return result
                }
                space(); var start = cursor
                // Reference tokens are exactly two personajes. E/X after PO are
                // equipment operators, not parte of a token named POE/POX.
                if (cursor + 2 > input.length) throw invalid()
                cursor += 2
                val token = input.substring(start, cursor)
                if (!KNOWN.contains(token)) throw invalid()
                space(); if (cursor >= input.length) throw invalid()
                val comparison = input[cursor++]
                if ("!=<>".indexOf(comparison) < 0 && !("PO" == token && "EX".indexOf(comparison) >= 0)) throw invalid()
                val arguments = ArrayList<Long>()
                do {
                    space(); start = cursor
                    while (cursor < input.length && Character.isDigit(input[cursor])) cursor++
                    if (cursor == start) throw invalid()
                    try {
                        arguments.add(java.lang.Long.parseLong(input.substring(start, cursor)))
                    } catch (e: NumberFormatException) {
                        throw invalid()
                    }
                } while (take(','))
                val pair = "PJ" == token || "DD" == token || "DH" == token
                if (arguments.size != (if (pair) 2 else 1) && !("PO" == token && arguments.size == 2)) throw invalid()
                val frozen = Collections.unmodifiableList(arguments)
                return Expression { facts -> facts.test(token, comparison, frozen) }
            } finally {
                depth--
            }
        }

        private fun take(c: Char): Boolean {
            space(); if (cursor < input.length && input[cursor] == c) {
                cursor++; return true
            }
            return false
        }

        private fun space() {
            while (cursor < input.length && Character.isWhitespace(input[cursor])) cursor++
        }

        private fun invalid(): IllegalArgumentException = IllegalArgumentException("Invalid/unsupported quest criterion at position " + cursor)
    }

    @JvmStatic
    fun parse(input: String?): Expression {
        if (input == null || input.trim().isEmpty()) return Expression { true }
        if (input.length > 4096) throw IllegalArgumentException("Criterion too long")
        return Parser(input).parse()
    }

    @JvmStatic
    fun compare(actual: Long, comparison: Char, required: Long): Boolean = when (comparison) {
        '=' -> actual == required
        '!' -> actual != required
        '>' -> actual > required
        '<' -> actual < required
        else -> throw IllegalArgumentException("Unknown comparison")
    }
}
