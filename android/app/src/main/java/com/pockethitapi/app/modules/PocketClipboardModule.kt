package com.pockethitapi.app.modules

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback

class PocketClipboardModule(context: Context) : LynxModule(context) {
    private val appContext: Context = context.applicationContext

    @LynxMethod
    fun setString(text: String, callback: Callback) {
        Handler(Looper.getMainLooper()).post {
            try {
                val clipboard = appContext.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                clipboard.setPrimaryClip(ClipData.newPlainText("Pocket Postman response", text))
                NativeReplies.value(callback, null)
            } catch (e: Throwable) {
                NativeReplies.error(callback, e)
            }
        }
    }
}
