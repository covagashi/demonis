package fight.spells

import java.util.ArrayList

class EffectTrigger(private val triggerID: Int, effectsTriggering: String, private var target: Int, isunbuffable: Int, private var description: String) {

    private val effectsTriggering = ArrayList<Int>() //El conjuntos de efectos que pueden trigger el efecto OnHit
    // Sea su touche aquel que a el efecto, sea aquel que a déclanché el efecto (1: es el déclancheur de el efecto)
    private var isunbuffable = false // Eso es justo para gestionar si el efecto es débuffable

    // Un constructeur para los Efectos de Hechizo al carga de la BDD
    init {
        if (effectsTriggering.contains(",")) {
            for (effetString in effectsTriggering.javaSplit(",")) {
                try {
                    val effetID = Integer.parseInt(effetString)
                    this.effectsTriggering.add(effetID)
                } catch (e: Exception) {

                }
            }
        } else {
            try {
                val effetID = Integer.parseInt(effectsTriggering)
                this.effectsTriggering.add(effetID)
            } catch (e: Exception) {

            }
        }
        if (isunbuffable == 1) {
            this.isunbuffable = true
        }
    }

    fun getTriggerID(): Int {
        return this.triggerID
    }

    fun getTarget(): Int {
        return this.target
    }

    fun getUnbuffable(): Boolean {
        return this.isunbuffable
    }

    fun getTriggerDesc(): String {
        return this.description
    }

    fun getEffectsTriggering(): ArrayList<Int> {
        return this.effectsTriggering
    }

    fun setInfos(effectsTriggering: String, target: Int, isunbuffable: Int, description: String) {
        this.effectsTriggering.clear()
        if (effectsTriggering.contains(",")) {
            for (effetString in effectsTriggering.javaSplit(",")) {
                try {
                    val effetID = Integer.parseInt(effetString)
                    this.effectsTriggering.add(effetID)
                } catch (e: Exception) {

                }
            }
        } else {
            try {
                val effetID = Integer.parseInt(effectsTriggering)
                this.effectsTriggering.add(effetID)
            } catch (e: Exception) {

            }
        }
        this.target = target
        if (isunbuffable == 1) {
            this.isunbuffable = true
        }
        this.description = description
    }

}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

