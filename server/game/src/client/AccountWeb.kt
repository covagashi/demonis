package client;

import database.Database;
import game.world.World;

import java.sql.Timestamp;
import java.util.HashMap;
import java.util.concurrent.CopyOnWriteArrayList;

class AccountWeb(var id: Int, mail: String, var name: String, is_banned: Int,
                 lastIp: String, val lastConnectionDate: Timestamp?, money: Int, role: Int) {

    private val gameAccounts: MutableMap<Int, Account> = HashMap()
    var lastIP: String = ""
    private var mail: String = mail
    private var is_banned: Int = is_banned
    private var money: Int = 0
    private var role: Int = role

    fun setRole(i: Int) {
        role = i
    }

    fun getRole(): Int {
        role = Database.getSites().accountWebData!!.loadRole(id)
        return role
    }

    fun getPoints(): Int {
        money = Database.getSites().accountWebData!!.loadPoints(id)
        return money
    }

    fun setPoints(i: Int) {
        money = i
        Database.getSites().accountWebData!!.updatePoints(id, money)
    }

    fun addPoints(i: Int) {
        this.getPoints()
        money += i
        Database.getSites().accountWebData!!.updatePoints(id, money)
    }

    fun addAccount(account: Account) {
        if (gameAccounts[account.id] == null)
            gameAccounts[account.id] = account
    }

    fun getAccountsId(): Map<Int, Account> {
        return this.gameAccounts
    }


    fun getAccounts(): Map<Int, Account> {
        val accounts: MutableMap<Int, Account> = HashMap()
        CopyOnWriteArrayList(World.world.getAccounts()).stream().filter { account -> account != null }.filter { account -> account.webAccount != null }
                .filter { account -> account.webAccount!!.id == this.id }.forEach { account ->
            if (account.gameClient == null)
                account.setWebaccount(this)
            accounts[account.id] = account

        }
        return accounts
    }

    /* public Map<Integer, Account> getAccounts() {
        Map<Integer, Account> accounts = new HashMap<>();
        new CopyOnWriteArrayList<>(World.world.getWebAccounts()).stream().filter(account -> account != null).filter(account -> account.webAccount != null)
                .filter(account -> account.getId() == this.getId()).forEach(account -> {
            if (account.getWebAccount() == null)
                account.getWebAccount(this);
            accounts.put(account.getId(), account);
        });
        return accounts;
    }*/

    fun isBanned(): Int {
        return this.is_banned
    }

    fun setBanned(banned: Int) {
        this.is_banned = banned
    }
}
