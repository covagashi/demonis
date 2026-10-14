package area.map.labyrinth

import area.map.GameCase
import area.map.GameMap
import client.Player
import common.Formulas
import common.SocketManager
import game.world.World
import util.TimerWaiter

import java.util.concurrent.TimeUnit

object Minotoror {

    private const val time: Long = 10
    private var demiId: Short = -1
    private var momiId: Short = -1

    @JvmStatic
    fun initialize(): Unit {
        closeAll();
        initializeBoss();
    }

    @JvmStatic
    fun demi(): Unit {
        //TimerWaiter.addNext(Minotoror::spawnDemi, 10, TimeUnit.MINUTES, TimerWaiter.DataType.MAP);
    }

    @JvmStatic
    fun momi(): Unit {
        //TimerWaiter.addNext(Minotoror::spawnMomi, 10, TimeUnit.MINUTES, TimerWaiter.DataType.MAP);
    }

    private fun initializeBoss(): Unit {
        spawnDemi();
        spawnMomi();
    }

    private fun spawnDemi(): Unit {
        demiId = chooseRandomMap();
        World.world.getMap(demiId)!!.spawnGroupWith(World.world.getMonstre(832)!!);
        World.world.logger.trace("   > El 'Deminoboule' añadido al mapa id " + demiId + ".");
    }

    private fun spawnMomi(): Unit {
        momiId = chooseRandomMap();
        World.world.getMap(momiId)!!.spawnGroupWith(World.world.getMonstre(831)!!);
        World.world.logger.trace("   > El 'Minotoror' añadido al mapa id " + momiId + ".");
    }

    private fun chooseRandomMap(): Short {
        var map: Short = 0
        when (Formulas.getRandomValue(0, 7)) {
            0 -> map = 9575.toShort()
            1 -> map = 9576.toShort()
            2 -> map = 9577.toShort()
            3 -> map = 9556.toShort()
            4 -> map = 9560.toShort()
            5 -> map = 9561.toShort()
            6 -> map = 9562.toShort()
            7 -> map = 9563.toShort()
        }
        if((demiId != (-1).toShort() && map == demiId) || (momiId != (-1).toShort() && map == momiId)) return chooseRandomMap();
        return map;
    }

    @JvmStatic
    fun ouvrirHaut(map: GameMap): Unit {
        closeAll();
        when (map!!.id.toInt()) {
            9555 -> { // 11º
                openTimer(World.world.getMap(9574.toShort())!!, 51); // 6º
                openTimer(World.world.getMap(9553.toShort())!!, 428); // 1ére
                
            }
            9556 -> { // 12º
                openTimer(World.world.getMap(9575.toShort())!!, 94); // 7º
                openTimer(World.world.getMap(9564.toShort())!!, 429); // 2º
                
            }
            9557 -> { // 13º
                openTimer(World.world.getMap(9576.toShort())!!, 67); // 8º
                openTimer(World.world.getMap(9571.toShort())!!, 428); // 3º
                
            }
            9558 -> { // 14º
                openTimer(World.world.getMap(9577.toShort())!!, 50); // 9º
                openTimer(World.world.getMap(9572.toShort())!!, 443); // 4º
                
            }
            9559 -> { // 15º
                openTimer(World.world.getMap(9554.toShort())!!, 138); // 10º
                openTimer(World.world.getMap(9573.toShort())!!, 440); // 5º
                
            }
            9560 -> { // 16º
                openTimer(World.world.getMap(9555.toShort())!!, 79); // 11º
                openTimer(World.world.getMap(9574.toShort())!!, 425); // 6º
                
            }
            9561 -> { // 17º
                openTimer(World.world.getMap(9556.toShort())!!, 64); // 12º
                openTimer(World.world.getMap(9575.toShort())!!, 427); // 7º
                
            }
            9562 -> { // 18º
                openTimer(World.world.getMap(9557.toShort())!!, 51); // 13º
                openTimer(World.world.getMap(9576.toShort())!!, 441); // 8º
                
            }
            9563 -> { // 19º
                openTimer(World.world.getMap(9558.toShort())!!, 77); // 14º
                openTimer(World.world.getMap(9577.toShort())!!, 426); // 9º
                
            }
            9565 -> { // 20º
                openTimer(World.world.getMap(9559.toShort())!!, 65); // 15º
                openTimer(World.world.getMap(9554.toShort())!!, 431); // 10º
                
            }
            9566 -> { // 21º
                openTimer(World.world.getMap(9560.toShort())!!, 52); // 16º
                openTimer(World.world.getMap(9555.toShort())!!, 440); // 11º
                
            }
            9567 -> { // 22º
                openTimer(World.world.getMap(9561.toShort())!!, 80); // 17º
                openTimer(World.world.getMap(9556.toShort())!!, 428); // 12º
                
            }
            9568 -> { // 23º
                openTimer(World.world.getMap(9562.toShort())!!, 52); // 18º
                openTimer(World.world.getMap(9557.toShort())!!, 413); // 13º
                
            }
            9569 -> { // 24º
                openTimer(World.world.getMap(9563.toShort())!!, 52); // 19º
                openTimer(World.world.getMap(9558.toShort())!!, 427); // 14º
                
            }
            9570 -> { // 25º
                openTimer(World.world.getMap(9565.toShort())!!, 51); // 20º
                openTimer(World.world.getMap(9559.toShort())!!, 427); // 15º
                
            }
        }
    }

    @JvmStatic
    fun ouvrirBas(map: GameMap): Unit {
        closeAll();
        when (map.id.toInt()) {
            9553 -> { // 1ére
                openTimer(World.world.getMap(9574.toShort())!!, 425); // 6º
                openTimer(World.world.getMap(9555.toShort())!!, 79); // 11º
                
            }
            9564 -> { // 2º
                openTimer(World.world.getMap(9575.toShort())!!, 427); // 7º
                openTimer(World.world.getMap(9556.toShort())!!, 64); // 12º
                
            }
            9571 -> { // 3º
                openTimer(World.world.getMap(9576.toShort())!!, 441); // 8º
                openTimer(World.world.getMap(9557.toShort())!!, 51); // 13º
                
            }
            9572 -> { // 4º
                openTimer(World.world.getMap(9577.toShort())!!, 426); // 9º
                openTimer(World.world.getMap(9558.toShort())!!, 77); // 14º
                
            }
            9573 -> { // 5º
                openTimer(World.world.getMap(9554.toShort())!!, 431); // 10º
                openTimer(World.world.getMap(9559.toShort())!!, 65); // 15º
                
            }
            9574 -> { // 6º
                openTimer(World.world.getMap(9555.toShort())!!, 440); // 11º
                openTimer(World.world.getMap(9560.toShort())!!, 52); // 16º
                
            }
            9575 -> { // 7º
                openTimer(World.world.getMap(9556.toShort())!!, 428); // 12º
                openTimer(World.world.getMap(9561.toShort())!!, 80); // 17º
                
            }
            9576 -> { // 8º
                openTimer(World.world.getMap(9557.toShort())!!, 413); // 13º
                openTimer(World.world.getMap(9562.toShort())!!, 52); // 18º
                
            }
            9577 -> { // 9º
                openTimer(World.world.getMap(9558.toShort())!!, 427); // 14º
                openTimer(World.world.getMap(9563.toShort())!!, 52); // 19º
                
            }
            9554 -> { // 10º
                openTimer(World.world.getMap(9559.toShort())!!, 427); // 15º
                openTimer(World.world.getMap(9565.toShort())!!, 51); // 20º
                
            }
            9555 -> { // 11º
                openTimer(World.world.getMap(9560.toShort())!!, 428); // 16º
                openTimer(World.world.getMap(9566.toShort())!!, 51); // 21º
                
            }
            9556 -> { // 12º
                openTimer(World.world.getMap(9561.toShort())!!, 441); // 17º
                openTimer(World.world.getMap(9567.toShort())!!, 37); // 22º
                
            }
            9557 -> { // 13º
                openTimer(World.world.getMap(9562.toShort())!!, 429); // 18º
                openTimer(World.world.getMap(9568.toShort())!!, 51); // 23º
                
            }
            9558 -> { // 14º
                openTimer(World.world.getMap(9563.toShort())!!, 429); // 19º
                openTimer(World.world.getMap(9569.toShort())!!, 64); // 24º
                
            }
            9559 -> { // 15º
                openTimer(World.world.getMap(9565.toShort())!!, 414); // 20º
                openTimer(World.world.getMap(9570.toShort())!!, 51); // 25º
                
            }
        }
    }

    @JvmStatic
    fun ouvrirGauche(map: GameMap): Unit {
        closeAll();
        when (map.id.toInt()) {
            9571 -> { // 3º
                openTimer(World.world.getMap(9564.toShort())!!, 335); // 2º
                openTimer(World.world.getMap(9553.toShort())!!, 288); // 1ére
                
            }
            9572 -> { // 4º
                openTimer(World.world.getMap(9571.toShort())!!, 277); // 3º
                openTimer(World.world.getMap(9564.toShort())!!, 259); // 2º
                
            }
            9573 -> { // 5º
                openTimer(World.world.getMap(9572.toShort())!!, 263); // 4º
                openTimer(World.world.getMap(9571.toShort())!!, 331); // 3º
                
            }
            9576 -> { // 8º
                openTimer(World.world.getMap(9575.toShort())!!, 335); // 7º
                openTimer(World.world.getMap(9574.toShort())!!, 273); // 6º
                
            }
            9577 -> { // 9º
                openTimer(World.world.getMap(9576.toShort())!!, 306); // 8º
                openTimer(World.world.getMap(9575.toShort())!!, 331); // 7º
                
            }
            9554 -> { // 10º
                openTimer(World.world.getMap(9577.toShort())!!, 364); // 9º
                openTimer(World.world.getMap(9576.toShort())!!, 317); // 8º
                
            }
            9557 -> { // 13º
                openTimer(World.world.getMap(9556.toShort())!!, 306); // 12º
                openTimer(World.world.getMap(9555.toShort())!!, 332); // 11º
                
            }
            9558 -> { // 14º
                openTimer(World.world.getMap(9557.toShort())!!, 306); // 13º
                openTimer(World.world.getMap(9556.toShort())!!, 332); // 12º
                
            }
            9559 -> { // 15º
                openTimer(World.world.getMap(9558.toShort())!!, 277); // 14º
                openTimer(World.world.getMap(9557.toShort())!!, 230); // 13º
                
            }
            9562 -> { // 18º
                openTimer(World.world.getMap(9561.toShort())!!, 306); // 17º
                openTimer(World.world.getMap(9560.toShort())!!, 302); // 16º
                
            }
            9563 -> { // 19º
                openTimer(World.world.getMap(9562.toShort())!!, 320); // 18º
                openTimer(World.world.getMap(9561.toShort())!!, 317); // 17º
                
            }
            9565 -> { // 20º
                openTimer(World.world.getMap(9563.toShort())!!, 292); // 19º
                openTimer(World.world.getMap(9562.toShort())!!, 303); // 18º
                
            }
            9568 -> { // 23º
                openTimer(World.world.getMap(9567.toShort())!!, 277); // 22º
                openTimer(World.world.getMap(9566.toShort())!!, 332); // 21º
                
            }
            9569 -> { // 24º
                openTimer(World.world.getMap(9568.toShort())!!, 277); // 23º
                openTimer(World.world.getMap(9567.toShort())!!, 346); // 22º
                
            }
            9570 -> { // 25º
                openTimer(World.world.getMap(9569.toShort())!!, 291); // 24º
                openTimer(World.world.getMap(9568.toShort())!!, 346); // 23º
                
            }
        }
    }

    @JvmStatic
    fun ouvrirDroite(map: GameMap): Unit {
        closeAll();
        when (map.id.toInt()) {
            9553 -> { // 1ére
                openTimer(World.world.getMap(9564.toShort())!!, 259); // 2º
                openTimer(World.world.getMap(9571.toShort())!!, 277); // 3º
                
            }
            9564 -> { // 2º
                openTimer(World.world.getMap(9571.toShort())!!, 331); // 3º
                openTimer(World.world.getMap(9572.toShort())!!, 263); // 4º
                
            }
            9571 -> { // 3º
                openTimer(World.world.getMap(9572.toShort())!!, 346); // 4º
                openTimer(World.world.getMap(9573.toShort())!!, 219); // 5º
                
            }
            9574 -> { // 6º
                openTimer(World.world.getMap(9575.toShort())!!, 331); // 7º
                openTimer(World.world.getMap(9576.toShort())!!, 306); // 8º
                
            }
            9575 -> { // 7º
                openTimer(World.world.getMap(9576.toShort())!!, 317); // 8º
                openTimer(World.world.getMap(9577.toShort())!!, 364); // 9º
                
            }
            9576 -> { // 8º
                openTimer(World.world.getMap(9577.toShort())!!, 390); // 9º
                openTimer(World.world.getMap(9554.toShort())!!, 306); // 10º
                
            }
            9555 -> { // 11º
                openTimer(World.world.getMap(9556.toShort())!!, 332); // 12º
                openTimer(World.world.getMap(9557.toShort())!!, 306); // 13º
                
            }
            9556 -> { // 12º
                openTimer(World.world.getMap(9557.toShort())!!, 230); // 13º
                openTimer(World.world.getMap(9558.toShort())!!, 277); // 14º
                
            }
            9557 -> { // 13º
                openTimer(World.world.getMap(9558.toShort())!!, 361); // 14º
                openTimer(World.world.getMap(9559.toShort())!!, 277); // 15º
                
            }
            9560 -> { // 16º
                openTimer(World.world.getMap(9561.toShort())!!, 317); // 17º
                openTimer(World.world.getMap(9562.toShort())!!, 320); // 18º
                
            }
            9561 -> { // 17º
                openTimer(World.world.getMap(9562.toShort())!!, 303); // 18º
                openTimer(World.world.getMap(9563.toShort())!!, 292); // 19º
                
            }
            9562 -> { // 18º
                openTimer(World.world.getMap(9563.toShort())!!, 288); // 19º
                openTimer(World.world.getMap(9565.toShort())!!, 262); // 20º
                
            }
            9566 -> { // 21º
                openTimer(World.world.getMap(9567.toShort())!!, 346); // 22º
                openTimer(World.world.getMap(9568.toShort())!!, 277); // 23º
                
            }
            9567 -> { // 22º
                openTimer(World.world.getMap(9568.toShort())!!, 346); // 23º
                openTimer(World.world.getMap(9569.toShort())!!, 291); // 24º
                
            }
            9568 -> { // 23º
                openTimer(World.world.getMap(9569.toShort())!!, 317); // 24º
                openTimer(World.world.getMap(9570.toShort())!!, 306); // 25º
                
            }
        }
    }


    private fun closeAll(): Unit {
        close(World.world.getMap(9553.toShort())!!, 428.toShort());
        close(World.world.getMap(9553.toShort())!!, 288.toShort());

        close(World.world.getMap(9554.toShort())!!, 431.toShort());
        close(World.world.getMap(9554.toShort())!!, 306.toShort());
        close(World.world.getMap(9554.toShort())!!, 138.toShort());

        close(World.world.getMap(9555.toShort())!!, 440.toShort());
        close(World.world.getMap(9555.toShort())!!, 332.toShort());
        close(World.world.getMap(9555.toShort())!!, 79.toShort());

        close(World.world.getMap(9556.toShort())!!, 428.toShort());
        close(World.world.getMap(9556.toShort())!!, 306.toShort());
        close(World.world.getMap(9556.toShort())!!, 332.toShort());
        close(World.world.getMap(9556.toShort())!!, 64.toShort());

        close(World.world.getMap(9557.toShort())!!, 413.toShort());
        close(World.world.getMap(9557.toShort())!!, 306.toShort());
        close(World.world.getMap(9557.toShort())!!, 230.toShort());
        close(World.world.getMap(9557.toShort())!!, 51.toShort());

        close(World.world.getMap(9558.toShort())!!, 427.toShort());
        close(World.world.getMap(9558.toShort())!!, 277.toShort());
        close(World.world.getMap(9558.toShort())!!, 361.toShort());
        close(World.world.getMap(9558.toShort())!!, 77.toShort());

        close(World.world.getMap(9559.toShort())!!, 427.toShort());
        close(World.world.getMap(9559.toShort())!!, 277.toShort());
        close(World.world.getMap(9559.toShort())!!, 65.toShort());

        close(World.world.getMap(9560.toShort())!!, 428.toShort());
        close(World.world.getMap(9560.toShort())!!, 302.toShort());
        close(World.world.getMap(9560.toShort())!!, 52.toShort());

        close(World.world.getMap(9561.toShort())!!, 441.toShort());
        close(World.world.getMap(9561.toShort())!!, 306.toShort());
        close(World.world.getMap(9561.toShort())!!, 317.toShort());
        close(World.world.getMap(9561.toShort())!!, 80.toShort());

        close(World.world.getMap(9562.toShort())!!, 429.toShort());
        close(World.world.getMap(9562.toShort())!!, 320.toShort());
        close(World.world.getMap(9562.toShort())!!, 303.toShort());
        close(World.world.getMap(9562.toShort())!!, 52.toShort());

        close(World.world.getMap(9563.toShort())!!, 429.toShort());
        close(World.world.getMap(9563.toShort())!!, 292.toShort());
        close(World.world.getMap(9563.toShort())!!, 288.toShort());
        close(World.world.getMap(9563.toShort())!!, 52.toShort());

        close(World.world.getMap(9564.toShort())!!, 429.toShort());
        close(World.world.getMap(9564.toShort())!!, 335.toShort());
        close(World.world.getMap(9564.toShort())!!, 259.toShort());

        close(World.world.getMap(9565.toShort())!!, 414.toShort());
        close(World.world.getMap(9565.toShort())!!, 262.toShort());
        close(World.world.getMap(9565.toShort())!!, 51.toShort());

        close(World.world.getMap(9566.toShort())!!, 332.toShort());
        close(World.world.getMap(9566.toShort())!!, 51.toShort());

        close(World.world.getMap(9567.toShort())!!, 277.toShort());
        close(World.world.getMap(9567.toShort())!!, 346.toShort());
        close(World.world.getMap(9567.toShort())!!, 37.toShort());

        close(World.world.getMap(9568.toShort())!!, 277.toShort());
        close(World.world.getMap(9568.toShort())!!, 346.toShort());
        close(World.world.getMap(9568.toShort())!!, 51.toShort());

        close(World.world.getMap(9569.toShort())!!, 291.toShort());
        close(World.world.getMap(9569.toShort())!!, 317.toShort());
        close(World.world.getMap(9569.toShort())!!, 64.toShort());

        close(World.world.getMap(9570.toShort())!!, 306.toShort());
        close(World.world.getMap(9570.toShort())!!, 51.toShort());

        close(World.world.getMap(9571.toShort())!!, 428.toShort());
        close(World.world.getMap(9571.toShort())!!, 277.toShort());
        close(World.world.getMap(9571.toShort())!!, 331.toShort());

        close(World.world.getMap(9572.toShort())!!, 443.toShort());
        close(World.world.getMap(9572.toShort())!!, 263.toShort());
        close(World.world.getMap(9572.toShort())!!, 346.toShort());

        close(World.world.getMap(9573.toShort())!!, 440.toShort());
        close(World.world.getMap(9573.toShort())!!, 219.toShort());

        close(World.world.getMap(9574.toShort())!!, 425.toShort());
        close(World.world.getMap(9574.toShort())!!, 273.toShort());
        close(World.world.getMap(9574.toShort())!!, 51.toShort());

        close(World.world.getMap(9575.toShort())!!, 427.toShort());
        close(World.world.getMap(9575.toShort())!!, 335.toShort());
        close(World.world.getMap(9575.toShort())!!, 331.toShort());
        close(World.world.getMap(9575.toShort())!!, 94.toShort());

        close(World.world.getMap(9576.toShort())!!, 441.toShort());
        close(World.world.getMap(9576.toShort())!!, 306.toShort());
        close(World.world.getMap(9576.toShort())!!, 317.toShort());
        close(World.world.getMap(9576.toShort())!!, 67.toShort());

        close(World.world.getMap(9577.toShort())!!, 426.toShort());
        close(World.world.getMap(9577.toShort())!!, 364.toShort());
        close(World.world.getMap(9577.toShort())!!, 390.toShort());
        close(World.world.getMap(9577.toShort())!!, 50.toShort());
    }

    @Suppress("unused")
    private fun openAll(): Unit {
        open(World.world.getMap(9553.toShort())!!, 428.toShort());
        open(World.world.getMap(9553.toShort())!!, 288.toShort());

        open(World.world.getMap(9554.toShort())!!, 431.toShort());
        open(World.world.getMap(9554.toShort())!!, 306.toShort());
        open(World.world.getMap(9554.toShort())!!, 138.toShort());

        open(World.world.getMap(9555.toShort())!!, 440.toShort());
        open(World.world.getMap(9555.toShort())!!, 332.toShort());
        open(World.world.getMap(9555.toShort())!!, 79.toShort());

        open(World.world.getMap(9556.toShort())!!, 428.toShort());
        open(World.world.getMap(9556.toShort())!!, 306.toShort());
        open(World.world.getMap(9556.toShort())!!, 332.toShort());
        open(World.world.getMap(9556.toShort())!!, 64.toShort());

        open(World.world.getMap(9557.toShort())!!, 413.toShort());
        open(World.world.getMap(9557.toShort())!!, 306.toShort());
        open(World.world.getMap(9557.toShort())!!, 230.toShort());
        open(World.world.getMap(9557.toShort())!!, 51.toShort());

        open(World.world.getMap(9558.toShort())!!, 427.toShort());
        open(World.world.getMap(9558.toShort())!!, 277.toShort());
        open(World.world.getMap(9558.toShort())!!, 361.toShort());
        open(World.world.getMap(9558.toShort())!!, 77.toShort());

        open(World.world.getMap(9559.toShort())!!, 427.toShort());
        open(World.world.getMap(9559.toShort())!!, 277.toShort());
        open(World.world.getMap(9559.toShort())!!, 65.toShort());

        open(World.world.getMap(9560.toShort())!!, 428.toShort());
        open(World.world.getMap(9560.toShort())!!, 302.toShort());
        open(World.world.getMap(9560.toShort())!!, 52.toShort());

        open(World.world.getMap(9561.toShort())!!, 441.toShort());
        open(World.world.getMap(9561.toShort())!!, 306.toShort());
        open(World.world.getMap(9561.toShort())!!, 317.toShort());
        open(World.world.getMap(9561.toShort())!!, 80.toShort());

        open(World.world.getMap(9562.toShort())!!, 429.toShort());
        open(World.world.getMap(9562.toShort())!!, 320.toShort());
        open(World.world.getMap(9562.toShort())!!, 303.toShort());
        open(World.world.getMap(9562.toShort())!!, 52.toShort());

        open(World.world.getMap(9563.toShort())!!, 429.toShort());
        open(World.world.getMap(9563.toShort())!!, 292.toShort());
        open(World.world.getMap(9563.toShort())!!, 288.toShort());
        open(World.world.getMap(9563.toShort())!!, 52.toShort());

        open(World.world.getMap(9564.toShort())!!, 429.toShort());
        open(World.world.getMap(9564.toShort())!!, 335.toShort());
        open(World.world.getMap(9564.toShort())!!, 259.toShort());

        open(World.world.getMap(9565.toShort())!!, 414.toShort());
        open(World.world.getMap(9565.toShort())!!, 262.toShort());
        open(World.world.getMap(9565.toShort())!!, 51.toShort());

        open(World.world.getMap(9566.toShort())!!, 332.toShort());
        open(World.world.getMap(9566.toShort())!!, 51.toShort());

        open(World.world.getMap(9567.toShort())!!, 277.toShort());
        open(World.world.getMap(9567.toShort())!!, 346.toShort());
        open(World.world.getMap(9567.toShort())!!, 37.toShort());

        open(World.world.getMap(9568.toShort())!!, 277.toShort());
        open(World.world.getMap(9568.toShort())!!, 346.toShort());
        open(World.world.getMap(9568.toShort())!!, 51.toShort());

        open(World.world.getMap(9569.toShort())!!, 291.toShort());
        open(World.world.getMap(9569.toShort())!!, 317.toShort());
        open(World.world.getMap(9569.toShort())!!, 64.toShort());

        open(World.world.getMap(9570.toShort())!!, 306.toShort());
        open(World.world.getMap(9570.toShort())!!, 51.toShort());

        open(World.world.getMap(9571.toShort())!!, 428.toShort());
        open(World.world.getMap(9571.toShort())!!, 277.toShort());
        open(World.world.getMap(9571.toShort())!!, 331.toShort());

        open(World.world.getMap(9572.toShort())!!, 443.toShort());
        open(World.world.getMap(9572.toShort())!!, 263.toShort());
        open(World.world.getMap(9572.toShort())!!, 346.toShort());

        open(World.world.getMap(9573.toShort())!!, 440.toShort());
        open(World.world.getMap(9573.toShort())!!, 219.toShort());

        open(World.world.getMap(9574.toShort())!!, 425.toShort());
        open(World.world.getMap(9574.toShort())!!, 273.toShort());
        open(World.world.getMap(9574.toShort())!!, 51.toShort());

        open(World.world.getMap(9575.toShort())!!, 427.toShort());
        open(World.world.getMap(9575.toShort())!!, 335.toShort());
        open(World.world.getMap(9575.toShort())!!, 331.toShort());
        open(World.world.getMap(9575.toShort())!!, 94.toShort());

        open(World.world.getMap(9576.toShort())!!, 441.toShort());
        open(World.world.getMap(9576.toShort())!!, 306.toShort());
        open(World.world.getMap(9576.toShort())!!, 317.toShort());
        open(World.world.getMap(9576.toShort())!!, 67.toShort());

        open(World.world.getMap(9577.toShort())!!, 426.toShort());
        open(World.world.getMap(9577.toShort())!!, 364.toShort());
        open(World.world.getMap(9577.toShort())!!, 390.toShort());
        open(World.world.getMap(9577.toShort())!!, 50.toShort());
    }

    private fun openTimer(map: GameMap, cellId: Int): Unit {
        if (map.getCase(cellId.toInt())!!.isWalkable(false)) // Ella es déjé abierta
            return;
        open(map, cellId.toShort());
        TimerWaiter.addNext(Runnable { close(map, cellId.toShort()) }, time, TimeUnit.MINUTES);
    }

    private fun open(map: GameMap, cellId: Short): Unit {
        sendOpen(map, cellId.toInt());
        map.removeCase(cellId.toInt());
        map.cases.add(GameCase(map, cellId.toInt(), true, true,1.toByte(), 0.toByte(), true, -1));
    }

    private fun close(map: GameMap, cellId: Short): Unit {
        if (!map.getCase(cellId.toInt())!!.isWalkable(false)) // Ella es déjé cerrado.
            return;
        sendClose(map, cellId.toInt());
        map.removeCase(cellId.toInt());
        map.cases.add(GameCase(map, cellId.toInt(), false, false,1.toByte(), 0.toByte(), true, -1));
    }

    private fun sendOpen(map: GameMap, cellId: Int): Unit {
        SocketManager.GAME_UPDATE_CELL(map, "" + cellId + ";aaGaaaaaaa801;1");
        SocketManager.GAME_SEND_ACTION_TO_DOOR(map, cellId, true);
    }

    private fun sendOpen(p: Player, cellId: Int): Unit {
        SocketManager.GAME_UPDATE_CELL(p, "" + cellId + ";aaGaaaaaaa801;1");
        SocketManager.GAME_SEND_ACTION_TO_DOOR(p, cellId, true);
    }

    private fun sendClose(map: GameMap, cellId: Int): Unit {
        SocketManager.GAME_UPDATE_CELL(map, "" + cellId + ";aaaaaaaaaa801;1");
        SocketManager.GAME_SEND_ACTION_TO_DOOR(map, cellId, false);
    }

    private fun sendClose(p: Player, cellId: Int): Unit {
        SocketManager.GAME_UPDATE_CELL(p, "" + cellId + ";aaaaaaaaaa801;1");
        SocketManager.GAME_SEND_ACTION_TO_DOOR(p, cellId, false);
    }

    @JvmStatic
    fun sendPacketMap(perso: Player): Unit {
        val map = perso.curMap
        var c1: GameCase? = null // bajo
        var c2: GameCase? = null // izquierda
        var c3: GameCase? = null // derecha
        var c4: GameCase? = null // alto
        when (map!!.id.toInt()) {
            9553 -> {
                c1 = map!!.getCase(428);
                c3 = map!!.getCase(288);
                
            }
            9554 -> {
                c1 = map!!.getCase(431);
                c2 = map!!.getCase(306);
                c4 = map!!.getCase(138);
                
            }
            9555 -> {
                c1 = map!!.getCase(440);
                c3 = map!!.getCase(332);
                c4 = map!!.getCase(79);
                
            }
            9556 -> {
                c1 = map!!.getCase(428);
                c2 = map!!.getCase(306);
                c3 = map!!.getCase(332);
                c4 = map!!.getCase(64);
                
            }
            9557 -> {
                c1 = map!!.getCase(413);
                c2 = map!!.getCase(306);
                c3 = map!!.getCase(230);
                c4 = map!!.getCase(51);
                
            }
            9558 -> {
                c1 = map!!.getCase(427);
                c2 = map!!.getCase(277);
                c3 = map!!.getCase(361);
                c4 = map!!.getCase(77);
                
            }
            9559 -> {
                c1 = map!!.getCase(427);
                c2 = map!!.getCase(277);
                c4 = map!!.getCase(65);
                
            }
            9560 -> {
                c1 = map!!.getCase(428);
                c3 = map!!.getCase(302);
                c4 = map!!.getCase(52);
                
            }
            9561 -> {
                c1 = map!!.getCase(441);
                c2 = map!!.getCase(306);
                c3 = map!!.getCase(317);
                c4 = map!!.getCase(80);
                
            }
            9562 -> {
                c1 = map!!.getCase(429);
                c2 = map!!.getCase(320);
                c3 = map!!.getCase(303);
                c4 = map!!.getCase(52);
                
            }
            9563 -> {
                c1 = map!!.getCase(429);
                c2 = map!!.getCase(292);
                c3 = map!!.getCase(288);
                c4 = map!!.getCase(52);
                
            }
            9564 -> {
                c1 = map!!.getCase(429);
                c2 = map!!.getCase(335);
                c3 = map!!.getCase(259);
                
            }
            9565 -> {
                c1 = map!!.getCase(414);
                c2 = map!!.getCase(262);
                c4 = map!!.getCase(51);
                
            }
            9566 -> {
                c3 = map!!.getCase(332);
                c4 = map!!.getCase(51);
                
            }
            9567 -> {
                c2 = map!!.getCase(277);
                c3 = map!!.getCase(346);
                c4 = map!!.getCase(37);
                
            }
            9568 -> {
                c2 = map!!.getCase(277);
                c3 = map!!.getCase(346);
                c4 = map!!.getCase(51);
                
            }
            9569 -> {
                c2 = map!!.getCase(291);
                c3 = map!!.getCase(317);
                c4 = map!!.getCase(64);
                
            }
            9570 -> {
                c2 = map!!.getCase(306);
                c4 = map!!.getCase(51);
                
            }
            9571 -> {
                c1 = map!!.getCase(428);
                c2 = map!!.getCase(277);
                c3 = map!!.getCase(331);
                
            }
            9572 -> {
                c1 = map!!.getCase(443);
                c2 = map!!.getCase(263);
                c3 = map!!.getCase(346);
                
            }
            9573 -> {
                c1 = map!!.getCase(440);
                c2 = map!!.getCase(219);
                
            }
            9574 -> {
                c1 = map!!.getCase(425);
                c3 = map!!.getCase(273);
                c4 = map!!.getCase(51);
                
            }
            9575 -> {
                c1 = map!!.getCase(427);
                c2 = map!!.getCase(335);
                c3 = map!!.getCase(331);
                c4 = map!!.getCase(94);
                
            }
            9576 -> {
                c1 = map!!.getCase(441);
                c2 = map!!.getCase(306);
                c3 = map!!.getCase(317);
                c4 = map!!.getCase(67);
                
            }
            9577 -> {
                c1 = map!!.getCase(426);
                c2 = map!!.getCase(364);
                c3 = map!!.getCase(390);
                c4 = map!!.getCase(50);
                
            }
        }

        if (c1 != null) {
            if (c1!!.isWalkable(false))
                sendOpen(perso, c1!!.id);
            else
                sendClose(perso, c1!!.id);
        }

        if (c2 != null) {
            if (c2!!.isWalkable(false))
                sendOpen(perso, c2!!.id);
            else
                sendClose(perso, c2!!.id);
        }

        if (c3 != null) {
            if (c3!!.isWalkable(false))
                sendOpen(perso, c3!!.id);
            else
                sendClose(perso, c3!!.id);
        }

        if (c4 != null) {
            if (c4!!.isWalkable(false))
                sendOpen(perso, c4!!.id);
            else
                sendClose(perso, c4!!.id);
        }
    }

    @JvmStatic
    fun isValidMap(map: GameMap?): Boolean {
        if(map == null) return false
        when(map.id.toInt()) {
            9553, 9564, 9571, 9572, 9573, 9574, 9575, 9576, 9577, 9554, 9555, 9556, 9557, 9558, 9559, 9560, 9561, 9562, 9563, 9565, 9566, 9567, 9568, 9569, 9570 ->
                return true
        }
        return false
    }
}
