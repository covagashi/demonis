package util

import java.io.BufferedReader
import java.io.FileReader
import java.io.IOException
import java.util.ArrayList
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("util.NameGenerator")

/**
 * This class is released under GNU general público license
 *
 * Descripción: This class generates aleatorio números from syllables, and provides programar a
 * simple way to set a grupo of rules for generator to avoid unpronounceable and raro números.
 *
 * SYLLABLE ARCHIVO REQUIREMENTS/FORMATO:
 * 1) all syllables are separated by línea break.
 * 2) Syllable should not contain or arranque with whitespace, como this personaje is ignored and only first parte of the syllable is lee.
 * 3) + and - personajes are used to set rules, and using them in other way, may resultado in unpredictable resultados.
 * 4) Vacío líneas are ignored.
 *
 * SYLLABLE CLASIFICACIÓN:
 * Número is usually composed from 3 different class of syllables, which include prefix, middle parte and suffix.
 * To declare syllable como a prefix in the archivo, inserta "-" como a first personaje of the línea.
 * To declare syllable como a suffix in the archivo, inserta "+" como a first personaje of the línea.
 * everything else is lee como a middle parte.
 *
 * NUMBER OF SYLLABLES:
 * Números may have any positive number of syllables. In casilla of 2 syllables, nombre will be composed from prefix and suffix.
 * In casilla of 1 syllable, nombre will be chosen from amongst the prefixes.
 * In casilla of 3 and more syllables, nombre will inicio with prefix, is filled with middle parts and ended with suffix.
 *
 * ASSIGNING RULES:
 * I included a way to set 4 kind of rules for every syllable. To añade rules to the syllables, escribe them right after the
 * syllable and SEPARATE WITH WHITESPACE. (ejemplo: "aad +v -c"). The order of rules is not importante.
 *
 * RULES:
 * 1) +v means that next syllable must definitely arranque with a Vowel.
 * 2) +c means that next syllable must definitely arranque with a consonant.
 * 3) -v means that this syllable can only be added to another syllable, that ends with a Vowel.
 * 4) -c means that this syllable can only be added to another syllable, that ends with a consonant.
 * So, our ejemplo: "aad +v -c" means that "aad" can only be after consonant and next syllable must arranque with Vowel.
 * Beware of creating logical mistakes, like providing only syllables ending with consonants, pero expecting only Vowels, which will be detected
 * and RuntimeException will be thrown.
 *
 * TO ARRANQUE:
 * Create a new NameGenerator object, provide the syllable file, and create names using compose() method.
 *
 *
 */
class NameGenerator(private var fileName: String) {

    var pre = ArrayList<String>()
    var mid = ArrayList<String>()
    var sur = ArrayList<String>()

    /**
     * Create new random name generator object. refresh() is automatically called.
     * @parámetro fileName inserta archivo nombre, where syllables are located
     * @throws IOException
     */
    init {
        try {
            refresh()
        } catch (e: IOException) {
            log.error("Error", e)
        }
    }

    /**
     * Change the file. refresh() is automatically called during the process.
     * @parámetro fileName inserta the archivo nombre, where syllables are located.
     * @throws IOException
     */
    @Throws(IOException::class)
    fun changeFile(fileName: String?) {
        if (fileName == null) throw IOException("File name cannot be null")
        this.fileName = fileName
        refresh()
    }

    /**
     * Refresca números from archivo. No need to llamada that método, if you are not changing the archivo during the operation of program, como this método
     * is called every time archivo nombre is changed or new NameGenerator objeto created.
     * @throws IOException
     */
    @Throws(IOException::class)
    fun refresh() {
        val input: FileReader
        val bufRead: BufferedReader
        var line: String?

        input = FileReader(fileName)

        bufRead = BufferedReader(input)
        line = ""

        while (line != null) {
            line = bufRead.readLine()
            if (line != null && line != "") {
                if (line[0] == '-') {
                    pre.add(line.substring(1).lowercase())
                } else if (line[0] == '+') {
                    sur.add(line.substring(1).lowercase())
                } else {
                    mid.add(line.lowercase())
                }
            }
        }
        bufRead.close()
    }

    private fun upper(s: String): String {
        return s.substring(0, 1).uppercase() + s.substring(1)
    }

    private fun containsConsFirst(array: ArrayList<String>): Boolean {
        for (s in array) {
            if (consonantFirst(s)) return true
        }
        return false
    }

    private fun containsVocFirst(array: ArrayList<String>): Boolean {
        for (s in array) {
            if (VowelFirst(s)) return true
        }
        return false
    }

    private fun allowCons(array: ArrayList<String>): Boolean {
        for (s in array) {
            if (hatesPreviousVowels(s) || !hatesPreviousConsonants(s)) return true
        }
        return false
    }

    private fun allowVocs(array: ArrayList<String>): Boolean {
        for (s in array) {
            if (hatesPreviousConsonants(s) || !hatesPreviousVowels(s)) return true
        }
        return false
    }

    private fun expectsVowel(s: String): Boolean {
        return s.substring(1).contains("+v")
    }

    private fun expectsConsonant(s: String): Boolean {
        return s.substring(1).contains("+c")
    }

    private fun hatesPreviousVowels(s: String): Boolean {
        return s.substring(1).contains("-c")
    }

    private fun hatesPreviousConsonants(s: String): Boolean {
        return s.substring(1).contains("-v")
    }

    private fun pureSyl(s: String): String {
        var s = s
        s = s.trim()
        if (s[0] == '+' || s[0] == '-') s = s.substring(1)
        return s.javaSplit(" ")[0]
    }

    private fun VowelFirst(s: String): Boolean {
        return String(Vowels).contains(s[0].toString().lowercase())
    }

    private fun consonantFirst(s: String): Boolean {
        return String(consonants).contains(s[0].toString().lowercase())
    }

    private fun VowelLast(s: String): Boolean {
        return String(Vowels).contains(s[s.length - 1].toString().lowercase())
    }

    private fun consonantLast(s: String): Boolean {
        return String(consonants).contains(s[s.length - 1].toString().lowercase())
    }


    /**
     * Compose a new nombre.
     * @parámetro syls The number of syllables used in nombre.
     * @return Returns composed nombre como a String
     * @throws RuntimeException when logical mistakes are detected inside chosen archivo, and program is unable to complete the nombre.
     */
    fun compose(syls: Int): String {
        if (syls > 2 && mid.size == 0) throw RuntimeException(
            "Intentas crear un nombre de más de 3 partes, lo que requiere partes intermedias, " +
                    "de las que no tienes ninguna en el archivo " + fileName + ". Debes añadir algunas. Toda palabra sin prefijo + o - se cuenta como parte intermedia."
        )
        if (pre.size == 0) throw RuntimeException("No tienes prefijos para empezar a crear un nombre. Añade algunos y usa el prefijo \"-\" para identificarlo como prefijo de un nombre. (ejemplo: -asd)")
        if (sur.size == 0) throw RuntimeException("No tienes sufijos para terminar un nombre. Añade algunos y usa el prefijo \"+\" para identificarlo como sufijo de un nombre. (ejemplo: +asd)")
        if (syls < 1) throw RuntimeException("compose(int syls) no puede tener menos de 1 sílaba")
        var expecting = 0 // 1 for Vowel, 2 for consonant
        var last: Int // 1 for Vowel, 2 for consonant
        var name: String
        val a = (Math.random() * pre.size).toInt()

        if (VowelLast(pureSyl(pre[a]))) last = 1
        else last = 2

        if (syls > 2) {
            if (expectsVowel(pre[a])) {
                expecting = 1
                if (!containsVocFirst(mid)) throw RuntimeException(
                    "Se esperaba parte \"middle\" empezando por vocal, " +
                            "pero no hay ninguna. Debes añadir una, o quitar el requisito de una.. "
                )
            }
            if (expectsConsonant(pre[a])) {
                expecting = 2
                if (!containsConsFirst(mid)) throw RuntimeException(
                    "Se esperaba parte \"middle\" empezando por consonante, " +
                            "pero no hay ninguna. Debes añadir una, o quitar el requisito de una.. "
                )
            }
        } else {
            if (expectsVowel(pre[a])) {
                expecting = 1
                if (!containsVocFirst(sur)) throw RuntimeException(
                    "Se esperaba parte \"suffix\" empezando por vocal, " +
                            "pero no hay ninguna. Debes añadir una, o quitar el requisito de una.. "
                )
            }
            if (expectsConsonant(pre[a])) {
                expecting = 2
                if (!containsConsFirst(sur)) throw RuntimeException(
                    "Se esperaba parte \"suffix\" empezando por consonante, " +
                            "pero no hay ninguna. Debes añadir una, o quitar el requisito de una.. "
                )
            }
        }
        if (VowelLast(pureSyl(pre[a])) && !allowVocs(mid)) throw RuntimeException(
            "Se esperaba parte \"middle\" que permita que el último carácter del prefijo sea vocal, " +
                    "pero no hay ninguna. Debes añadir una, o quitar requisitos incumplibles.. el prefijo usado era : \"" + pre[a] + "\", que" +
                    "significa que debería haber una parte disponible con requisito \"-v\" o sin requisitos de sílabas anteriores."
        )

        if (consonantLast(pureSyl(pre[a])) && !allowCons(mid)) throw RuntimeException(
            "Se esperaba parte \"middle\" que permita que el último carácter del prefijo sea consonante, " +
                    "pero no hay ninguna. Debes añadir una, o quitar requisitos incumplibles.. el prefijo usado era : \"" + pre[a] + "\", que" +
                    "significa que debería haber una parte disponible con requisito \"-c\" o sin requisitos de sílabas anteriores."
        )

        val b = IntArray(syls)
        for (i in 0 until b.size - 2) {

            do {
                b[i] = (Math.random() * mid.size).toInt()
                //System.out.println("exp " +expecting+" VowelF:"+VowelFirst(mid.getWaitingAccount(b[i]))+" syl: "+mid.getWaitingAccount(b[i]));
            } while (expecting == 1 && !VowelFirst(pureSyl(mid[b[i]])) || expecting == 2 && !consonantFirst(pureSyl(mid[b[i]]))
                    || last == 1 && hatesPreviousVowels(mid[b[i]]) || last == 2 && hatesPreviousConsonants(mid[b[i]]))

            expecting = 0
            if (expectsVowel(mid[b[i]])) {
                expecting = 1
                if (i < b.size - 3 && !containsVocFirst(mid)) throw RuntimeException(
                    "Se esperaba parte \"middle\" empezando por vocal, " +
                            "pero no hay ninguna. Debes añadir una, o quitar el requisito de una.. "
                )
                if (i == b.size - 3 && !containsVocFirst(sur)) throw RuntimeException(
                    "Se esperaba parte \"suffix\" empezando por vocal, " +
                            "pero no hay ninguna. Debes añadir una, o quitar el requisito de una.. "
                )
            }
            if (expectsConsonant(mid[b[i]])) {
                expecting = 2
                if (i < b.size - 3 && !containsConsFirst(mid)) throw RuntimeException(
                    "Se esperaba parte \"middle\" empezando por consonante, " +
                            "pero no hay ninguna. Debes añadir una, o quitar el requisito de una.. "
                )
                if (i == b.size - 3 && !containsConsFirst(sur)) throw RuntimeException(
                    "Se esperaba parte \"suffix\" empezando por consonante, " +
                            "pero no hay ninguna. Debes añadir una, o quitar el requisito de una.. "
                )
            }
            if (VowelLast(pureSyl(mid[b[i]])) && !allowVocs(mid) && syls > 3) throw RuntimeException(
                "Se esperaba parte \"middle\" que permita que el último carácter de la última sílaba sea vocal, " +
                        "pero no hay ninguna. Debes añadir una, o quitar requisitos incumplibles.. la parte usada era : \"" + mid[b[i]] + "\", que " +
                        "significa que debería haber una parte disponible con requisito \"-v\" o sin requisitos de sílabas anteriores."
            )

            if (consonantLast(pureSyl(mid[b[i]])) && !allowCons(mid) && syls > 3) throw RuntimeException(
                "Se esperaba parte \"middle\" que permita que el último carácter de la última sílaba sea consonante, " +
                        "pero no hay ninguna. Debes añadir una, o quitar requisitos incumplibles.. la parte usada era : \"" + mid[b[i]] + "\", que " +
                        "significa que debería haber una parte disponible con requisito \"-c\" o sin requisitos de sílabas anteriores."
            )
            if (i == b.size - 3) {
                if (VowelLast(pureSyl(mid[b[i]])) && !allowVocs(sur)) throw RuntimeException(
                    "Se esperaba parte \"suffix\" que permita que el último carácter de la última sílaba sea vocal, " +
                            "pero no hay ninguna. Debes añadir una, o quitar requisitos incumplibles.. la parte usada era : \"" + mid[b[i]] + "\", que " +
                            "significa que debería haber un sufijo disponible con requisito \"-v\" o sin requisitos de sílabas anteriores."
                )

                if (consonantLast(pureSyl(mid[b[i]])) && !allowCons(sur)) throw RuntimeException(
                    "Se esperaba parte \"suffix\" que permita que el último carácter de la última sílaba sea consonante, " +
                            "pero no hay ninguna. Debes añadir una, o quitar requisitos incumplibles.. la parte usada era : \"" + mid[b[i]] + "\", que " +
                            "significa que debería haber un sufijo disponible con requisito \"-c\" o sin requisitos de sílabas anteriores."
                )
            }
            if (VowelLast(pureSyl(mid[b[i]]))) last = 1
            else last = 2
        }

        var c: Int
        do {
            c = (Math.random() * sur.size).toInt()
        } while (expecting == 1 && !VowelFirst(pureSyl(sur[c])) || expecting == 2 && !consonantFirst(pureSyl(sur[c]))
                || last == 1 && hatesPreviousVowels(sur[c]) || last == 2 && hatesPreviousConsonants(sur[c]))

        name = upper(pureSyl(pre[a].lowercase()))
        for (i in 0 until b.size - 2) {
            name = name + pureSyl(mid[b[i]].lowercase())
        }
        if (syls > 1)
            name = name + pureSyl(sur[c].lowercase())
        return name
    }

    companion object {
        @JvmField
        var nameGenerator = NameGenerator("names.txt")

        private val Vowels = charArrayOf('a', 'e', 'i', 'o', 'u') //'é', 'è', 'a', 'ù', 'y'
        private val consonants =
            charArrayOf('b', 'c', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'q', 'r', 's', 't', 'v', 'w', 'x', 'y')
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

