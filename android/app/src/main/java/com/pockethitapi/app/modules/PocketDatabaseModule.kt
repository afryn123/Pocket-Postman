package com.pockethitapi.app.modules

import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteCursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteProgram
import android.util.Base64
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback
import org.json.JSONArray
import org.json.JSONObject

/**
 * SQLite access for the Lynx app. Every statement uses bound parameters;
 * SQL text never contains user values.
 */
class PocketDatabaseModule(context: Context) : LynxModule(context) {
    private val appContext: Context = context.applicationContext

    @LynxMethod
    fun execute(sql: String, paramsJson: String, callback: Callback) {
        NativeReplies.runAsync(callback) {
            val db = PocketDatabase.open(appContext)
            NativeReplies.ok(callback, PocketDatabase.run(db, sql, JSONArray(paramsJson)))
        }
    }

    @LynxMethod
    fun executeBatch(statementsJson: String, callback: Callback) {
        NativeReplies.runAsync(callback) {
            val db = PocketDatabase.open(appContext)
            val statements = JSONArray(statementsJson)
            db.beginTransaction()
            try {
                for (i in 0 until statements.length()) {
                    val statement = statements.getJSONObject(i)
                    PocketDatabase.run(db, statement.getString("sql"), statement.optJSONArray("params") ?: JSONArray())
                }
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
            NativeReplies.ok(callback)
        }
    }

    @LynxMethod
    fun deleteDatabase(callback: Callback) {
        NativeReplies.runAsync(callback) {
            PocketDatabase.delete(appContext)
            NativeReplies.ok(callback)
        }
    }
}

internal object PocketDatabase {
    private const val NAME = "pockethitapi.db"
    private var database: SQLiteDatabase? = null

    /** Called only from the single worker thread. */
    fun open(context: Context): SQLiteDatabase {
        database?.let { if (it.isOpen) return it }
        val db = context.openOrCreateDatabase(NAME, Context.MODE_PRIVATE, null)
        db.setForeignKeyConstraintsEnabled(true)
        database = db
        return db
    }

    fun delete(context: Context) {
        database?.close()
        database = null
        context.deleteDatabase(NAME)
    }

    private val QUERY_PREFIX = Regex("^\\s*(SELECT|WITH|EXPLAIN|VALUES)\\b", RegexOption.IGNORE_CASE)
    private val PRAGMA_READ = Regex("^\\s*PRAGMA\\s+[\\w.]+\\s*;?\\s*$", RegexOption.IGNORE_CASE)

    private fun returnsRows(sql: String) = QUERY_PREFIX.containsMatchIn(sql) || PRAGMA_READ.matches(sql)

    fun run(db: SQLiteDatabase, sql: String, params: JSONArray): JSONObject {
        if (returnsRows(sql)) {
            return JSONObject().put("rows", query(db, sql, params))
        }
        db.compileStatement(sql).use { statement ->
            bind(statement, params)
            val changes = statement.executeUpdateDelete()
            return JSONObject().put("changes", changes)
        }
    }

    private fun query(db: SQLiteDatabase, sql: String, params: JSONArray): JSONArray {
        val factory = SQLiteDatabase.CursorFactory { _, driver, editTable, query ->
            bind(query, params)
            SQLiteCursor(driver, editTable, query)
        }
        val rows = JSONArray()
        // This cursor only reads rows; no editable table is needed.
        db.rawQueryWithFactory(factory, sql, null, "").use { cursor ->
            while (cursor.moveToNext()) {
                val row = JSONObject()
                for (column in 0 until cursor.columnCount) {
                    row.put(cursor.getColumnName(column), readValue(cursor, column))
                }
                rows.put(row)
            }
        }
        return rows
    }

    private fun readValue(cursor: Cursor, column: Int): Any = when (cursor.getType(column)) {
        Cursor.FIELD_TYPE_NULL -> JSONObject.NULL
        Cursor.FIELD_TYPE_INTEGER -> cursor.getLong(column)
        Cursor.FIELD_TYPE_FLOAT -> cursor.getDouble(column)
        Cursor.FIELD_TYPE_BLOB -> Base64.encodeToString(cursor.getBlob(column), Base64.NO_WRAP)
        else -> cursor.getString(column)
    }

    private fun bind(program: SQLiteProgram, params: JSONArray) {
        for (i in 0 until params.length()) {
            val index = i + 1
            when (val value = params.get(i)) {
                JSONObject.NULL -> program.bindNull(index)
                is Int -> program.bindLong(index, value.toLong())
                is Long -> program.bindLong(index, value)
                is Double -> {
                    if (value % 1.0 == 0.0 && value >= Long.MIN_VALUE && value <= Long.MAX_VALUE) {
                        program.bindLong(index, value.toLong())
                    } else {
                        program.bindDouble(index, value)
                    }
                }
                is Number -> program.bindDouble(index, value.toDouble())
                is Boolean -> program.bindLong(index, if (value) 1 else 0)
                else -> program.bindString(index, value.toString())
            }
        }
    }
}
