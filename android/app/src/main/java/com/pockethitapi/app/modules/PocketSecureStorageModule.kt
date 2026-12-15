package com.pockethitapi.app.modules

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.lynx.jsbridge.LynxMethod
import com.lynx.jsbridge.LynxModule
import com.lynx.react.bridge.Callback
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Secret storage: values are encrypted with an AES-256-GCM key that lives in
 * the Android Keystore (hardware-backed where available) and the ciphertext is
 * stored in private SharedPreferences.
 */
class PocketSecureStorageModule(context: Context) : LynxModule(context) {
    private val appContext: Context = context.applicationContext

    @LynxMethod
    fun setItem(key: String, value: String, callback: Callback) {
        NativeReplies.runAsync(callback) {
            SecretVault.prefs(appContext).edit().putString(key, SecretVault.encrypt(value)).commit()
            NativeReplies.value(callback, null)
        }
    }

    @LynxMethod
    fun getItem(key: String, callback: Callback) {
        NativeReplies.runAsync(callback) {
            val stored = SecretVault.prefs(appContext).getString(key, null)
            NativeReplies.value(callback, stored?.let { SecretVault.decrypt(it) })
        }
    }

    @LynxMethod
    fun removeItem(key: String, callback: Callback) {
        NativeReplies.runAsync(callback) {
            SecretVault.prefs(appContext).edit().remove(key).commit()
            NativeReplies.value(callback, null)
        }
    }

    @LynxMethod
    fun clear(callback: Callback) {
        NativeReplies.runAsync(callback) {
            SecretVault.prefs(appContext).edit().clear().commit()
            NativeReplies.value(callback, null)
        }
    }
}

internal object SecretVault {
    private const val KEY_ALIAS = "pockethitapi.secrets.v1"
    private const val PREFS = "pockethitapi_secure"
    private const val TRANSFORMATION = "AES/GCM/NoPadding"
    private const val IV_BYTES = 12

    fun prefs(context: Context): SharedPreferences =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun key(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (keyStore.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key())
        val encrypted = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(cipher.iv + encrypted, Base64.NO_WRAP)
    }

    fun decrypt(stored: String): String {
        val bytes = Base64.decode(stored, Base64.NO_WRAP)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, IV_BYTES))
        return String(cipher.doFinal(bytes, IV_BYTES, bytes.size - IV_BYTES), Charsets.UTF_8)
    }
}
