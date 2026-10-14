package util.lang.type

import kernel.Config
import util.lang.AbstractLang

/**
 * Creado por Locos el 09/12/2015.
 */
object French : AbstractLang() {

    @JvmStatic
    fun getInstance(): French {
        return this
    }

    override fun initialize() {
        var index = 0
        //0
        this.sentences.add(index, "Tu canal general está desactivado."); index++
        //1
        this.sentences.add(index, "Los caracteres punto y coma, chevrones y tilde están desactivados."); index++
        //2
        this.sentences.add(index, "Tu dois attendre encore #1 seconde(s)."); index++
        //3
        this.sentences.add(index, "Has activado el canal general."); index++
        //4
        this.sentences.add(index, "Has desactivado el canal general."); index++
        //5
        this.sentences.add(index, "Lista de miembros del staff conectados :"); index++
        //6
        this.sentences.add(index, "No hay ningún miembro del staff conectado."); index++
        //7
        this.sentences.add(index, "No estás bloqueado.."); index++
        //8
        this.sentences.add(index, "<b>" + Config.INSTANCE.SERVER_NAME + " - <a href='" + Config.INSTANCE.url + "'>Site</a></b>\nEn ligne depuis : #1j #2h #3m #4s."); index++
        //9
        this.sentences.add(index, "\nJoueurs en ligne : #1"); index++
        //10
        this.sentences.add(index, "\nJoueurs uniques en ligne : #1"); index++
        //11
        this.sentences.add(index, "\nRecord de connexion : #1"); index++
        //12
        this.sentences.add(index, "Los comandos disponibles son :\n"
                + "<b>.infos</b> - Permite obtener información sobre el servidor.\n"
                + "<b>.deblo</b> - Permite desbloquearte teletransportándote a una celda libre.\n"
                + "<b>.staff</b> - Permite ver los miembros del staff conectados.\n"
                + "<b>.all</b> - Permite enviar un mensaje a todos los jugadores.\n"
                + "<b>.noall</b> - Permite dejar de recibir los mensajes del canal general.\n" +
                "<b>.maitre</b> - Activa el modo maestro en el personaje indicado, requiere ser el jefe del grupo.\n" +
                (if (Config.INSTANCE.TEAM_MATCH) "<b>.kolizeum</b> - Te inscribe/da de baja de la lista de espera del Koliseo.\n" else "") +
                (if (Config.INSTANCE.DEATH_MATCH) "<b>.deathmatch</b> - Te inscribe/da de baja de la lista de espera de DeathMatch.\n" else "") +


                "<b>.transfert</b> - Requiere estar en tu banco y permite transferir todos tus recursos.\n" +
                "<b>.groupe</b> - Agrupa tus mulas.\n" +
                "<b>.demorph</b> - Remet votre apparence normal.\n"); index++
        //13
        this.sentences.add(index, "Puedes votar desde ya, <b><a href='" + Config.INSTANCE.url + "'>clique ici</a></b> !"); index++
        //14
        this.sentences.add(index, "Ya no puedes combatir hasta nueva orden."); index++
        //15
        this.sentences.add(index, "Ahora puedes combatir."); index++
        //16
        this.sentences.add(index, "Para mostrar los comandos disponibles haz :\n"
                + "<b>.commande</b> - Permite mostrar los comandos estándar.\n"
                + "<b>.commandemulti</b> - Permite mostrar los comandos multicuenta.\n"
                + "<b>.commandevip</b> - Permite mostrar los comandos VIP.\n"
                + "<b>.commandebuy</b> - Permite mostrar los comandos de pago."); index++
        //17
        this.sentences.add(index, "<b>***COMMANDES STANDARD***</b> disponibles sont :\n"
                + "<b>.infos</b> - Permite obtener información sobre el servidor.\n"
                + "<b>.deblo</b> - Permite desbloquearte de una casilla no transitable.\n"
                + "<b>.fightdeblo</b> - Permite desbloquearte en combate (pasa el turno).\n"
                + "<b>.astrub</b> - Permite teletransportarte a Astrub.\n"
                + "<b>.incarnam</b> - Permite teletransportarte a Incarnam.\n"
                + "<b>.controlinvo</b> - Permite controlar o dejar de controlar tus invocaciones.\n"
                + "<b>.mapXP</b> - Permite teletransportarte al mapa Xp Kani.\n"
                + "<b>.staff</b> - Permite ver los miembros del staff conectados.\n"
                + "<b>.save</b> - Permite guardar tu personaje.\n"
                + "<b>.all</b> - Permite enviar un mensaje a todos los jugadores.\n"
                + "<b>.noall</b> - Permite dejar de recibir los mensajes globales.\n"
                + "<b>.banque</b> - Ouvre votre banque.(payant si non VIP)\n"
                + "<b>.noitems</b> - Permite impedir el drop de objetos.\n"
                + "<b>.noblackitems</b> - Permite impedir el drop de objetos aleatorios.\n"
                + "<b>.boutique</b> - Permite mostrar los objetos de la tienda.\n"
                + "<b>.points</b> - Permite mostrar tus puntos de tienda.\n"); index++
        //18
        this.sentences.add(index, "<b>***COMMANDES MAITRE***</b> disponibles sont :\n"
                + "<b>.multi</b> - Permite agrupar/Maestro/Tp/OneWindows a todos tus personajes.\n"
                + "<b>.groupe</b> - Permite agrupar a todos tus personajes.\n"
                + "<b>.tp</b> - Permite teletransportar a tus personajes a tu mapa.\n"
                + "<b>.maitre</b> - Permite hacer seguir a tus esclavos (combate,mapa,listo).\n"
                + "<b>.onewindows</b> - Permite jugar todos tus personajes desde el maestro en combate.\n"
                + "<b>.ipdrop</b> - Permite recoger los drops de tus esclavos.\n"
                + "<b>.getmaster</b> - Permite mostrar quién es tu maestro.\n"
                + "<b>.getslave</b> - Permet d'afficher tes esclaves.\n"
                + "<b>.resetmaitre</b> - Si tu es maitre, libères tes esclaves.\n"
                + "<b>.pass</b> - Permet de passer ton tour automatiquement.\n"
                + "<b>.slavepass</b> - Permite poner en estado pasa-turno a todos sus esclavos."); index++
        //19
        this.sentences.add(index, "<b>***COMMANDES VIP***</b> disponibles sont :\n"
                + "<b>.banque</b> - Permet d'ouvrir la banque gratuitement.\n"
                + "<b>.refreshMobs</b> - Permite refrescar los monstruos del mapa.\n"
                + "<b>.zaap</b> - Permite abrir la lista de zaaps."); index++
        // + "<b>.zaap</b> - permite abrir la banco."
        //20
        this.sentences.add(index, "<b>***COMMANDES PAYANTES***</b> disponibles sont :\n"
                + "<b>.parcho</b> - (100PB) Permet de te parcho 101 partout.\n"
                + "<b>.spellboost</b> - (50PB) Da 15 puntos de hechizo.\n"
                + "<b>.vip</b> - (400PB) Permet de passer VIP.\n"); index++
        //+ "<b>.objivants</b> - (100PB) Da capa y cofia objivants."
        //21
        this.sentences.add(index, "Tienes que esperar 1 minuto antes de poder retransformarte."); index++
        //22
        this.sentences.add(index, "Tienes que esperar 10 minutos antes de poder relanzar un gladiatrool."); index++
        //23
        this.sentences.add(index, "¡Primero hay que elegir un arma posicionándose sobre una losa antes de unirse al Gladiatrool!"); index++


    }
}
