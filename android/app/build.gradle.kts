plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val lynxVersion = "4.2.0"
val primjsVersion = "4.2.1"
val frescoVersion = "2.3.0"

android {
    namespace = "com.pockethitapi.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.pockethitapi.app"
        // Android Keystore AES-GCM keys need API 23+.
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/lynx-assets"))
}

// Copies the Lynx bundle produced by `pnpm build` into the APK assets.
val copyLynxBundle by tasks.registering(Copy::class) {
    val bundle = rootProject.file("../dist/main.lynx.bundle")
    doFirst {
        if (!bundle.exists()) {
            throw GradleException("Missing ${bundle.path}. Run `pnpm build` in the project root first.")
        }
    }
    from(bundle)
    into(layout.buildDirectory.dir("generated/lynx-assets"))
}
tasks.named("preBuild") { dependsOn(copyLynxBundle) }

dependencies {
    implementation("org.lynxsdk.lynx:lynx:$lynxVersion")
    implementation("org.lynxsdk.lynx:lynx-jssdk:$lynxVersion")
    implementation("org.lynxsdk.lynx:lynx-trace:$lynxVersion")
    implementation("org.lynxsdk.lynx:primjs:$primjsVersion")

    // Services: HTTP powers `fetch`; image and log are required by the engine.
    implementation("org.lynxsdk.lynx:lynx-service-http:$lynxVersion")
    implementation("com.squareup.okhttp3:okhttp:4.9.0")
    implementation("org.lynxsdk.lynx:lynx-service-log:$lynxVersion")
    implementation("org.lynxsdk.lynx:lynx-service-image:$lynxVersion")
    implementation("com.facebook.fresco:fresco:$frescoVersion")
    implementation("com.facebook.fresco:animated-gif:$frescoVersion")
    implementation("com.facebook.fresco:animated-webp:$frescoVersion")
    implementation("com.facebook.fresco:webpsupport:$frescoVersion")
    implementation("com.facebook.fresco:animated-base:$frescoVersion")

    // XElement provides <input> and <textarea>.
    implementation("org.lynxsdk.lynx:xelement:$lynxVersion")
    implementation("org.lynxsdk.lynx:xelement-input:$lynxVersion")
}
