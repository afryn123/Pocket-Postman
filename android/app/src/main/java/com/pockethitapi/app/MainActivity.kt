package com.pockethitapi.app

import android.app.Activity
import android.content.Context
import android.os.Bundle
import com.lynx.tasm.LynxView
import com.lynx.tasm.LynxViewBuilder
import com.lynx.tasm.provider.AbsTemplateProvider
import com.lynx.xelement.XElementBehaviors
import java.io.IOException

class MainActivity : Activity() {
    private var lynxView: LynxView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val view = LynxViewBuilder()
            .apply {
                addBehaviors(XElementBehaviors().create())
                setTemplateProvider(AssetTemplateProvider(applicationContext))
            }
            .build(this)
        lynxView = view
        setContentView(view)
        view.renderTemplateUrl(BUNDLE_NAME, "")
    }

    override fun onDestroy() {
        lynxView?.destroy()
        lynxView = null
        super.onDestroy()
    }

    companion object {
        const val BUNDLE_NAME = "main.lynx.bundle"
    }
}

/** Loads Lynx bundles from APK assets. */
class AssetTemplateProvider(private val context: Context) : AbsTemplateProvider() {
    override fun loadTemplate(uri: String, callback: Callback) {
        Thread {
            try {
                val bytes = context.assets.open(uri).use { it.readBytes() }
                callback.onSuccess(bytes)
            } catch (e: IOException) {
                callback.onFailed(e.message ?: "Unable to load $uri")
            }
        }.start()
    }
}
