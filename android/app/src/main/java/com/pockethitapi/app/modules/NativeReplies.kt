package com.pockethitapi.app.modules

import com.lynx.react.bridge.Callback
import org.json.JSONObject
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * All PocketHitAPI native modules reply with one JSON string, matching
 * `JsonCallback` in src/lib/native-modules.ts.
 */
internal object NativeReplies {
    /** Single worker thread: serializes database access and keeps it off the JS thread. */
    val worker: ExecutorService = Executors.newSingleThreadExecutor()

    fun ok(callback: Callback, payload: JSONObject = JSONObject()) {
        callback.invoke(payload.toString())
    }

    fun value(callback: Callback, value: Any?) {
        ok(callback, JSONObject().put("value", value ?: JSONObject.NULL))
    }

    fun error(callback: Callback, error: Throwable) {
        // Messages describe the failure only; SQL parameters and secrets are never included.
        val message = error.message ?: error.javaClass.simpleName
        callback.invoke(JSONObject().put("error", message).toString())
    }

    /** Runs [block] on the worker thread and converts exceptions to error replies. */
    fun runAsync(callback: Callback, block: () -> Unit) {
        worker.execute {
            try {
                block()
            } catch (e: Throwable) {
                error(callback, e)
            }
        }
    }
}
