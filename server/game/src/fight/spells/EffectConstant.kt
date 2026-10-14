package fight.spells

import kernel.Constant
import feature.modernclass.ModernClassEffectRegistry
import org.apache.commons.lang3.ArrayUtils

class EffectConstant {

    companion object {

        const val EFFECTID_DEROBADE = 9
        const val EFFECTID_REVERSECHANCE = 79

        const val EFFECTID_REDUCEDAMAGE = 105
        const val EFFECTID_REDUCEDAMAGE_ELEM = 265
        const val EFFECTID_RETURNSPELL = 106
        const val EFFECTID_RETURNDAMAGE = 107
        const val EFFECTID_AP_POISON = 131
        const val EFFECTID_PASSTURN = 140
        const val EFFECTID_INVISIBLE = 150
        const val EFFECTID_REDUCEDAMAGE2 = 265
        const val EFFECTID_SACRIFICE = 765
        const val EFFECTID_EROSION = 776
        const val EFFECTID_MINIMUMDAMAGE = 781
        const val EFFECTID_MAXIMUMDAMAGE = 782
        const val EFFECTID_BOOST_CAP = 750
        const val EFFECTID_INVALID_MOUNT = 994

        @JvmField
        val IS_DIRECTDAMMAGE_EFFECT = intArrayOf(82, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 109, 275, 276, 277, 278, 279, 295, 296, 297, 298, 299, 670, 671, 672)
        @JvmField
        val NONEEDTARGET_EFFECT = intArrayOf(4, 180, 181, 185, 200, 400, 401, 402, 780, 50, 51, 120, 109, 783, 784,
                ModernClassEffectRegistry.ROUBLARD_BOMB_SPAWN,
                ModernClassEffectRegistry.ROUBLARD_BOMB_DETONATE,
                ModernClassEffectRegistry.ROUBLARD_BOMB_POWDER,
                ModernClassEffectRegistry.ROUBLARD_BOMB_SWAP,
                ModernClassEffectRegistry.ROUBLARD_RUNTIME_DISPATCH,
                ModernClassEffectRegistry.ZOBAL_SET_MASK)
        @JvmField
        val NEEDALLTARGET_EFFECT = intArrayOf(90)

        //Elements
        const val ELEMENT_NULL = -1
        const val ELEMENT_NEUTRE = 0
        const val ELEMENT_TERRE = 1
        const val ELEMENT_EAU = 2
        const val ELEMENT_FEU = 3
        const val ELEMENT_AIR = 4


        // Diferente triggers de déclanchement de OnHit Efecto
        @JvmField
        val EFFECTS_ATTAK_EAU = intArrayOf(85, 91, 96, 275)
        @JvmField
        val EFFECTS_ATTAK_TERRE = intArrayOf(86, 92, 97, 276)
        @JvmField
        val EFFECTS_ATTAK_AIR = intArrayOf(87, 93, 98, 277)
        @JvmField
        val EFFECTS_ATTAK_FEU = intArrayOf(88, 94, 99, 278)
        @JvmField
        val EFFECTS_ATTAK_NEUTRE = intArrayOf(89, 95, 100, 670, 671, 672, 279)
        @JvmField
        val EFFECTS_ATTAK_NOELEM = intArrayOf(82, 109)
        @JvmField
        val EFFECTS_ATTAK_PHYSICAL = ArrayUtils.addAll(EFFECTS_ATTAK_TERRE, *EFFECTS_ATTAK_NEUTRE)
        @JvmField
        val EFFECTS_ATTAK_TEMP0 = ArrayUtils.addAll(EFFECTS_ATTAK_AIR, *EFFECTS_ATTAK_EAU)
        @JvmField
        val EFFECTS_ATTAK_MAGICAL = ArrayUtils.addAll(EFFECTS_ATTAK_TEMP0, *EFFECTS_ATTAK_FEU)
        @JvmField
        val EFFECTS_ATTAK_DAMMAGE = ArrayUtils.addAll(EFFECTS_ATTAK_MAGICAL, *EFFECTS_ATTAK_PHYSICAL)
        @JvmField
        val EFFECTS_ATTAK_DAMMAGE_WITHNOELEM = ArrayUtils.addAll(EFFECTS_ATTAK_DAMMAGE, *EFFECTS_ATTAK_NOELEM)
        @JvmField
        val EFFECTS_RETPA = intArrayOf(84, 101, 168)
        @JvmField
        val EFFECTS_RETPM = intArrayOf(127, 169, 77)
        @JvmField
        val EFFECTS_RET_PO = intArrayOf(116, 320)
        @JvmField
        val EFFECTS_RET = ArrayUtils.addAll(EFFECTS_RETPM, *EFFECTS_RETPA)
        @JvmField
        val EFFECTS_HEAL = intArrayOf(81, 108, 143, 646)

        //Efectos
        const val STATS_ADD_PM2 = 78
        const val STATS_REM_PA = 101
        const val STATS_ADD_VIE = 110
        const val STATS_ADD_PA = 111
        const val STATS_ADD_DOMA = 112
        const val STATS_MULTIPLY_DOMMAGE = 114
        const val STATS_ADD_CC = 115
        const val STATS_REM_PO = 116
        const val STATS_ADD_PO = 117
        const val STATS_ADD_FORC = 118
        const val STATS_ADD_AGIL = 119
        const val STATS_ADD_PA2 = 120
        const val STATS_ADD_DOMA2 = 121
        const val STATS_ADD_EC = 122
        const val STATS_ADD_CHAN = 123
        const val STATS_ADD_SAGE = 124
        const val STATS_ADD_VITA = 125
        const val STATS_ADD_INTE = 126
        const val STATS_REM_PM = 127
        const val STATS_ADD_PM = 128
        const val STATS_ADD_PERDOM = 138
        const val STATS_ADD_ENERGIE = 139
        const val STATS_ADD_PDOM = 142
        const val STATS_REM_DOMA = 145
        const val STATS_REM_CHAN = 152
        const val STATS_REM_VITA = 153
        const val STATS_REM_AGIL = 154
        const val STATS_REM_INTE = 155
        const val STATS_REM_SAGE = 156
        const val STATS_REM_FORC = 157
        const val STATS_ADD_PODS = 158
        const val STATS_REM_PODS = 159
        const val STATS_ADD_AFLEE = 160
        const val STATS_ADD_MFLEE = 161
        const val STATS_REM_AFLEE = 162
        const val STATS_REM_MFLEE = 163
        const val STATS_REM_PERDOM = 164
        const val STATS_ADD_MAITRISE = 165
        const val STATS_REM_PA2 = 168
        const val STATS_REM_PM2 = 169
        const val STATS_REM_CC = 171
        const val STATS_REM_PHYDOM = 173
        const val STATS_ADD_INIT = 174
        const val STATS_REM_INIT = 175
        const val STATS_ADD_PROS = 176
        const val STATS_REM_PROS = 177
        const val STATS_ADD_SOIN = 178
        const val STATS_REM_SOIN = 179
        const val STATS_CREATURE = 182
        const val STATS_ADD_PRED = 184
        const val STATS_ADD_MRED = 183
        const val STATS_REM_PDOM = 186
        const val STATS_ADD_RP_TER = 210
        const val STATS_ADD_RP_EAU = 211
        const val STATS_ADD_RP_AIR = 212
        const val STATS_ADD_RP_FEU = 213
        const val STATS_ADD_RP_NEU = 214
        const val STATS_REM_RP_TER = 215
        const val STATS_REM_RP_EAU = 216
        const val STATS_REM_RP_AIR = 217
        const val STATS_REM_RP_FEU = 218
        const val STATS_REM_RP_NEU = 219
        const val STATS_RETDOM = 220
        const val STATS_TRAPDOM = 225
        const val STATS_TRAPPER = 226
        const val STATS_ADD_R_FEU = 240
        const val STATS_ADD_R_NEU = 241
        const val STATS_ADD_R_TER = 242
        const val STATS_ADD_R_EAU = 243
        const val STATS_ADD_R_AIR = 244
        const val STATS_REM_R_FEU = 245
        const val STATS_REM_R_NEU = 246
        const val STATS_REM_R_TER = 247
        const val STATS_REM_R_EAU = 248
        const val STATS_REM_R_AIR = 249
        const val STATS_ADD_RP_PVP_TER = 250
        const val STATS_ADD_RP_PVP_EAU = 251
        const val STATS_ADD_RP_PVP_AIR = 252
        const val STATS_ADD_RP_PVP_FEU = 253
        const val STATS_ADD_RP_PVP_NEU = 254
        const val STATS_REM_RP_PVP_TER = 255
        const val STATS_REM_RP_PVP_EAU = 256
        const val STATS_REM_RP_PVP_AIR = 257
        const val STATS_REM_RP_PVP_FEU = 258
        const val STATS_REM_RP_PVP_NEU = 259
        const val STATS_ADD_R_PVP_TER = 260
        const val STATS_ADD_R_PVP_EAU = 261
        const val STATS_ADD_R_PVP_AIR = 262
        const val STATS_ADD_R_PVP_FEU = 263
        const val STATS_ADD_R_PVP_NEU = 264

        const val STATS_ADD_FLEE = 410
        const val STATS_REM_FLEE = 411
        const val STATS_REM_TACKLE = 412
        const val STATS_ADD_TACKLE = 413
        const val STATS_ADD_PUSH_DAMAGE = 414

        const val STATS_ADD_XP = 605
        const val STATS_ADD_XPJOB = 614

        const val STATS_ADD_ERO = 1009
        const val STATS_REM_ERO = 1010
        const val STATS_ADD_R_ERO = 1011
        const val STATS_REM_R_ERO = 1012
        const val STATS_REM_PA3 = 2100
        const val STATS_REM_RENVOI = 2111
        const val STATS_REM_INVO = 2112
        const val STATS_REM_TRAPDOM = 2113
        const val STATS_REM_TRAPPER = 2114
        const val STATS_ADD_FINALDMG = 2008
        const val STATS_REM_FINALDMG = 2009

        //Lista de stats négatives
        @JvmField
        val STATS_NEGATIVE = intArrayOf(STATS_REM_DOMA, STATS_REM_CHAN, STATS_REM_VITA,
                STATS_REM_AGIL, STATS_REM_INTE, STATS_REM_SAGE, STATS_REM_FORC, STATS_REM_PODS, STATS_REM_AFLEE,
                STATS_REM_CC, STATS_REM_SOIN, STATS_REM_INIT, STATS_REM_PA, STATS_REM_PA2, STATS_REM_PM, STATS_REM_PM2,
                STATS_REM_MFLEE, STATS_REM_PO, STATS_REM_PROS,
                STATS_REM_R_AIR, STATS_REM_R_EAU, STATS_REM_R_FEU, STATS_REM_R_NEU, STATS_REM_R_TER,
                STATS_REM_RP_AIR, STATS_REM_RP_EAU, STATS_REM_RP_FEU, STATS_REM_RP_NEU, STATS_REM_RP_TER,
                STATS_REM_RP_PVP_AIR, STATS_REM_RP_PVP_EAU, STATS_REM_RP_PVP_FEU, STATS_REM_RP_PVP_NEU, STATS_REM_RP_PVP_TER,
                STATS_REM_FLEE, STATS_REM_TACKLE)

        // Buff de Hechizo Clase
        const val STATS_SPELL_ADD_PO = 281
        const val STATS_SPELL_PO_MODIF = 282
        const val STATS_SPELL_ADD_DOM = 283
        const val STATS_SPELL_ADD_HEAL = 284
        const val STATS_SPELL_REM_PA = 285
        const val STATS_SPELL_REM_DELAY = 286
        const val STATS_SPELL_ADD_CRIT = 287
        const val STATS_SPELL_LINE_LAUNCH = 288
        const val STATS_SPELL_LOS = 289
        const val STATS_SPELL_ADD_LAUNCH = 290
        const val STATS_SPELL_ADD_PER_TARGET = 291
        const val STATS_SPELL_FIXE_DURATION_DELAY = 292
        const val STATS_SPELL_ADD_BASE_DAMAGE = 293
        const val STATS_SPELL_REM_PO = 294


        @JvmStatic
        fun IS_SPELL_BOOST_EFFECT(effect: Int): Boolean {
            if (effect >= STATS_SPELL_ADD_PO && effect <= STATS_SPELL_REM_PO)
                return true

            return false
        }


        //ESTADO
        const val ETAT_NEUTRE = 0
        const val ETAT_SAOUL = 1
        const val ETAT_CAPT_AME = 2
        const val ETAT_PORTEUR = 3
        const val ETAT_PEUREUX = 4
        const val ETAT_DESORIENTE = 5
        const val ETAT_ENRACINE = 6
        const val ETAT_PESANTEUR = 7
        const val ETAT_PORTE = 8
        const val ETAT_MOTIV_SYLVESTRE = 9
        const val ETAT_APPRIVOISEMENT = 10
        const val ETAT_CHEVAUCHANT = 11
        const val ETAT_ENCRE_PRIMAIRE = 31
        const val ETAT_ENCRE_SECONDAIRE = 32
        const val ETAT_ENCRE_TERTIDIAIRE = 33
        const val ETAT_ENCRE_QUATENAIRE = 34
        const val ETAT_LOURD = 63

        //Elements
        const val EFFECT_TYPE_SPELL = 0
        const val EFFECT_TYPE_CAC = 1
        const val EFFECT_TYPE_CONSOMMABLE = 2

        @JvmStatic
        fun getElemSwitchEffect(EffectID: Int): Int {
            var elem = Constant.ELEMENT_NULL
            when (EffectID) {
                85, 91, 96, 275, 295 -> elem = Constant.ELEMENT_EAU
                86, 92, 97, 276, 296 -> elem = Constant.ELEMENT_TERRE
                87, 93, 98, 277, 297 -> elem = Constant.ELEMENT_AIR
                88, 94, 99, 278, 298 -> elem = Constant.ELEMENT_FEU
                89, 95, 100, 279, 299, 672 -> elem = Constant.ELEMENT_NEUTRE
                else -> {
                }
            }
            return elem
        }

        @JvmStatic
        fun getStatIDSwitchElem(elem: Int): Int {
            var stats = -1
            when (elem) {
                Constant.ELEMENT_EAU -> stats = EffectConstant.STATS_ADD_CHAN
                Constant.ELEMENT_NEUTRE, Constant.ELEMENT_TERRE -> stats = EffectConstant.STATS_ADD_FORC
                Constant.ELEMENT_AIR -> stats = EffectConstant.STATS_ADD_AGIL
                Constant.ELEMENT_FEU -> stats = EffectConstant.STATS_ADD_INTE
                else -> {
                }
            }
            return stats
        }
    }
}
