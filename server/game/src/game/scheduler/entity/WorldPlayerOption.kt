package game.scheduler.entity;

import game.scheduler.Updatable;

class WorldPlayerOption(wait: Int) : Updatable(wait) {

    override fun update() {
        if (this.verify()) {
            //Database.getStatics().getAccountData().updateVoteAll();
            // World.world.getOnlinePlayers().stream().filter(player -> player != null && player.isOnline()).forEach(client.Player::checkVote);
        }
    }

    override fun get(): Any? {
        return null
    }

    companion object {
        @JvmField
        val updatable: Updatable = WorldPub(300000)
    }
}
