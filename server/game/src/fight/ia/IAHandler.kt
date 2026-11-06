package fight.ia

import entity.monster.Monster.MobGrade
import fight.Fight
import fight.Fighter
import fight.ia.type.*

import java.util.concurrent.locks.ReentrantLock
import fight.endTurn

/**
 * Creado por Locos el 18/09/2015.
 */
object IAHandler {

    private val locker = ReentrantLock()
    // TODO : Cambiar el switch en mapa, pasar el IAHandler en singleton

    @JvmStatic
    fun select(fight: Fight, fighter: Fighter) {
        try {
            locker.lock()
            var ia: IA = Blank(fight, fighter)
            val mobGrade = fighter.mob

            if (mobGrade == null) {
                if (fighter.isDouble && fighter.invocator == null && feature.league.ghost.GhostFights.isGhost(fight, fighter))
                    ia = IAGhost(fight, fighter, IAGhost.MAX_ACTIONS) // fantasma del Kolizeum puntuado (sprint 44)
                else if (fighter.isDouble)
                    ia = IA5(fight, fighter, 5)
                else if (fighter.isCollector)
                    ia = IA76(fight, fighter, 5)

                val finalIA = ia
                ia.addNext({ finalIA.endTurn() }, 2000)
            } else if (mobGrade.template == null) {
                ia.isStop = true
                ia.endTurn()
            } else {
                //region select ia
                when (mobGrade.template.ia) {
                    1 -> //IA BÁSICO ataque,pm,ataque,pm
                        ia = IA27(fight, fighter, 6)
                    2 -> //IA Dragonnet rojo
                        ia = IA2(fight, fighter, 6)
                    5 -> //IA Bloqueuse : Avanzar hacia enemigos
                        ia = IA5(fight, fighter, 5)
                    6 -> //IA tipo invocaciones (Cofre animé)
                        ia = IA6(fight, fighter, 5)
                    8 -> //IA Surpuissante : Invocación, Buff, Huida
                        ia = IA8(fight, fighter, 4)
                    9 -> //IA La Fourbe : Ataque[], Huida
                        ia = IA9(fight, fighter, 4)
                    10 -> //IA Tonneau : Ataque[], Curación si Estado alcance
                        ia = IA10(fight, fighter, 8)
                    12 -> //IA Tofus
                        ia = IA12(fight, fighter, 4)
                    14 -> //IA Tonneau : Ataque[], Curación si Estado alcance
                        ia = IA14(fight, fighter, 8)
                    15 -> //IA BÁSICO buff sois mismo,ataque,pm,ataque,pm
                        ia = IA30(fight, fighter, 4)
                    16 -> // IA Tanu : Tape, va hacia el enemigos, invocación
                        ia = IA16(fight, fighter, 8)
                    17 -> //IA KIMBO
                        ia = IA17(fight, fighter, 4)
                    18 -> //Discípulo Kimbo
                        ia = IA18(fight, fighter, 4)
                    19 -> // IA De Tynril
                        ia = IA19(fight, fighter, 4)
                    20 -> // IA Kaskargo
                        ia = IA20(fight, fighter, 4)
                    21 -> // IA Krala
                        ia = IA21(fight, fighter, 4)
                    22 -> // IA Rasboul
                        ia = IA22(fight, fighter, 4)
                    23 -> // IA Rasboul minero
                        ia = IA23(fight, fighter, 3)
                    24 -> // IA Mochila animée
                        ia = IA24(fight, fighter, 3)
                    25 -> // IA Sacrifier
                        ia = IA25(fight, fighter, 4)
                    26 -> //IA Kitsou
                        ia = IA26(fight, fighter, 4)
                    27 -> //IA BÁSICO ataque,pm,ataque,pm
                        ia = IA27(fight, fighter, 4)
                    28 -> //IA sphincter celda
                        ia = IA28(fight, fighter, 5)
                    29 -> //IA Tortu
                        ia = IA29(fight, fighter, 4)
                    30 -> //IA BÁSICO buff sois mismo,ataque,pm,ataque,pm
                        ia = IA30(fight, fighter, 4)
                    31 -> // ratas degoutant
                        ia = IA31(fight, fighter, 3)
                    32 -> //IA ARQUERO ataque,pm loin de enemie,ataque,pmvers enemie
                        ia = IA32(fight, fighter, 4)
                    33 -> //IA BÁSICO buff allier,ataque,pm,ataque,pm
                        ia = IA33(fight, fighter, 4)
                    34 -> //IA GLOUTO ataque todo el mundo ,pm,ataque ataque todo el mundo,pm
                        ia = IA34(fight, fighter, 4)
                    35 -> //IA BÁSICO ABraknyde cura sois mismo,ataque,pm,ataque,pm
                        ia = IA35(fight, fighter, 4)
                    36 -> //IA BÁSICO ataque,Bond,pm,ataque,pm
                        ia = IA36(fight, fighter, 4)
                    37 -> //IA BÁSICO Rama soignante cura amigos,ataque,pm,ataque,pm
                        ia = IA37(fight, fighter, 4)
                    38 -> //IA BÁSICO buffallier si no denemie a llevar,ataque,pm,ataque,pm
                        ia = IA38(fight, fighter, 4)
                    39 -> //IA Corbac aprivoiser ataque,pm en línea de vista derecha,ataque,pm huida
                        ia = IA39(fight, fighter, 8)
                    40 -> //IA Buveur y momie koalak buff,ataque,pm,ataque,pm
                        ia = IA40(fight, fighter, 4)
                    41 -> //IA Wobot
                        ia = IA41(fight, fighter, 4)
                    42 -> //IA Gonflable
                        ia = IA42(fight, fighter, 6)
                    43 -> //IA Bloqueuse
                        ia = IA43(fight, fighter, 4)
                    44 -> //IA Gatito ecaflip
                        ia = IA44(fight, fighter, 4)
                    45 -> //IA
                        ia = IA45(fight, fighter, 6)
                    46 -> //IA lapino
                        ia = IA46(fight, fighter, 6)
                    47 -> //IA cofre animer
                        ia = IA47(fight, fighter, 4)
                    48 -> //IA Jabalí
                        ia = IA48(fight, fighter, 4)
                    49 -> //IA Chaferfu lancier
                        ia = IA49(fight, fighter, 6)
                    50 -> //IA Gourlo el terrible
                        ia = IA50(fight, fighter, 6)
                    51 -> //IA Workette
                        ia = IA51(fight, fighter, 6)
                    52 -> //IA avanza Cura y buff allier más huida
                        ia = IA52(fight, fighter, 6)
                    53 -> //IA Peki Peki invisible después 3 ataque y huida
                        ia = IA53(fight, fighter, 8)
                    54 -> //IA Bworkmage
                        ia = IA54(fight, fighter, 8)
                    55 -> //IA dopeul feca
                        ia = IA55(fight, fighter, 8)
                    56 -> //IA Chene blando
                        ia = IA56(fight, fighter, 8)
                    57 -> //IA dopeul Osamodas
                        ia = IA57(fight, fighter, 8)
                    58 -> //IA rn
                        ia = IA58(fight, fighter, 8)
                    59 -> //IA dopeul enutrof
                        ia = IA59(fight, fighter, 8)
                    60 -> //IA dopeul sram
                        ia = IA60(fight, fighter, 8)
                    61 -> //IA dopeul xelor
                        ia = IA61(fight, fighter, 8)
                    62 -> //IA dopeul ecflip
                        ia = IA62(fight, fighter, 8)
                    63 -> //IA dopeul eniripsa
                        ia = IA63(fight, fighter, 8)
                    64 -> //IA dopeul iop
                        ia = IA64(fight, fighter, 8)
                    65 -> //IA dopeul cra
                        ia = IA65(fight, fighter, 8)
                    66 -> //IA dopeul sadida
                        ia = IA66(fight, fighter, 8)
                    67 -> //IA dopeul Sacrieur
                        ia = IA67(fight, fighter, 8)
                    68 -> //IA dopeul pandawa
                        ia = IA68(fight, fighter, 8)
                    69 -> //IA Trooll
                        ia = IA69(fight, fighter, 8)
                    70 -> //IA Maestro corbac
                        ia = IA70(fight, fighter, 6)
                    71 -> //IA Ougah
                        ia = IA71(fight, fighter, 4)
                    72 -> //IA Corbac aprivoiser ataque,pm en línea de vista derecha,ataque,pm huida
                        ia = IA72(fight, fighter, 8)
                    73 -> //IA Prespic
                        ia = IA73(fight, fighter, 4)
                    74 -> //IA Bouftou
                        ia = IA74(fight, fighter, 4)
                    75 -> //IA Minotot
                        ia = IA75(fight, fighter, 4)
                    76 -> //IA Recaudador
                        ia = IA76(fight, fighter, 5)
                    77 -> //Tentacul Primaire
                        ia = IA77(fight, fighter, 5)
                    78 -> //Padre FWETAR
                        ia = IA78(fight, fighter, 5)
                    79 -> //IA boostinvocator stay cierre to him
                        ia = IA79(fight, fighter, 6)
                    80 -> //IA ataque then boost
                        ia = IA80(fight, fighter, 6)
                    81 -> //IA Soutient Cura aliado, Cura Personaje, Boost Aliado, Boost Personaje, Tape y queda proche de aliado o ennemie si más de aliado
                        ia = IA81(fight, fighter, 6)
                    82 -> //IA Invocación + boost Invocación + se posición para taper y Tape
                        ia = IA82(fight, fighter, 6)
                }
                //endregion
            }

            val finalIA = ia
            ia.addNext({
                // Upstream 1.8.102 (IAHandler.java:274-278).
                if (finalIA is AbstractIA) finalIA.runDecision()
                else finalIA.apply()
                // The watcher observes completion, not a client animation.
                finalIA.addNext(finalIA::endTurn, if (fighter.getMob() != null) 50 else 1000)
            }, 0)
        } finally {
            locker.unlock()
        }
    }
}
