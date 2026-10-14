package database

interface DAO<T> {
    fun load(obj: Any?)

    fun update(obj: T): Boolean
}
