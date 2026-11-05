package org.starloco.locos.login.register

import org.starloco.locos.kernel.Main
import java.sql.SQLException
import java.sql.SQLIntegrityConstraintViolationException
import java.time.LocalDate

/**
 * `demonis_login.accounts` para el registro web. Las columnas que no se nombran toman su valor por
 * defecto; pregunta y respuesta secretas son las de las cuentas de prueba
 * (`docker/db-init/30-test-accounts.sql`).
 */
class SqlAccountStore : AccountStore {

    override fun accountExists(account: String): Boolean = exists("SELECT 1 FROM accounts WHERE account = ?", account)

    override fun pseudoExists(pseudo: String): Boolean = exists("SELECT 1 FROM accounts WHERE pseudo = ?", pseudo)

    override fun insert(account: String, passwordHash: String, pseudo: String, email: String?) {
        try {
            Main.database.connection().use { c ->
                c.prepareStatement(INSERT).use { p ->
                    p.setString(1, account)
                    p.setString(2, passwordHash)
                    p.setString(3, pseudo)
                    p.setString(4, email)
                    p.setString(5, LocalDate.now().toString())
                    p.executeUpdate()
                }
            }
        } catch (e: SQLIntegrityConstraintViolationException) {
            throw DuplicateAccountException().apply { initCause(e) }
        } catch (e: SQLException) {
            // La clave única también puede llegar como código 1062 de MariaDB.
            if (e.errorCode == DUP_ENTRY) throw DuplicateAccountException().apply { initCause(e) }
            throw e
        }
    }

    private fun exists(sql: String, value: String): Boolean =
        Main.database.connection().use { c ->
            c.prepareStatement(sql).use { p ->
                p.setString(1, value)
                p.executeQuery().use { it.next() }
            }
        }

    private companion object {
        const val DUP_ENTRY = 1062
        const val INSERT =
            "INSERT INTO accounts (account, pass, pseudo, question, reponse, banned, bannedTime, logged, subscribe, email, dateRegister) " +
                "VALUES (?, ?, ?, 'DELETE?', 'DELETE', 0, 0, 0, 0, ?, ?)"
    }
}
