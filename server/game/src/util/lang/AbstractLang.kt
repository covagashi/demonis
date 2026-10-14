package util.lang

import java.util.ArrayList

/**
 * Creado por Locos el 09/12/2015.
 */
open class AbstractLang : Lang {

    protected val sentences: MutableList<String> = ArrayList()

    constructor() {
        this.initialize()
    }

    override fun get(index: Int): String {
        return sentences[index]
    }

    override fun initialize() {
    }
}
