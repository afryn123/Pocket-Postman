package com.pockethitapi.app

import android.app.Application
import com.facebook.drawee.backends.pipeline.Fresco
import com.facebook.imagepipeline.core.ImagePipelineConfig
import com.facebook.imagepipeline.memory.PoolConfig
import com.facebook.imagepipeline.memory.PoolFactory
import com.lynx.service.http.LynxHttpService
import com.lynx.service.image.LynxImageService
import com.lynx.service.log.LynxLogService
import com.lynx.tasm.LynxEnv
import com.lynx.tasm.service.LynxServiceCenter
import com.pockethitapi.app.modules.PocketClipboardModule
import com.pockethitapi.app.modules.PocketDatabaseModule
import com.pockethitapi.app.modules.PocketSecureStorageModule

class PocketHitApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        initLynxServices()
        LynxEnv.inst().init(this, null, null, null)
        // Names must match the TypeScript declarations in src/lib/native-modules.ts.
        LynxEnv.inst().registerModule("PocketDatabase", PocketDatabaseModule::class.java)
        LynxEnv.inst().registerModule("PocketSecureStorage", PocketSecureStorageModule::class.java)
        LynxEnv.inst().registerModule("PocketClipboard", PocketClipboardModule::class.java)
    }

    private fun initLynxServices() {
        val factory = PoolFactory(PoolConfig.newBuilder().build())
        val builder = ImagePipelineConfig.newBuilder(applicationContext).setPoolFactory(factory)
        Fresco.initialize(applicationContext, builder.build())

        LynxServiceCenter.inst().registerService(LynxImageService.getInstance())
        LynxServiceCenter.inst().registerService(LynxLogService)
        LynxServiceCenter.inst().registerService(LynxHttpService)
    }
}
