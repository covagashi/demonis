package org.starloco.locos.database

interface DAO<T> {

    fun load(obj: Any?): T?

    fun update(obj: T): Boolean
}
