import java.util.Properties

// OGTV for TVs (Android TV, Fire TV) and phones: one WebView on the live site (https://ogtv.co.in/?app=tv on a TV,
// ?app=phone on a phone or tablet), chosen at start. One small library (androidx.webkit, no Google Play services), so the
// same APK runs on Fire OS, Android TV and phones.
//
// Two builds (flavours):
//   store  the one that is distributed (Play, Amazon, the site's APK): YouTube's player is never changed and never plays
//          unseen (the phone pauses when out of sight; leaving it while a picture plays opens a picture-in-picture window)
//   home   the owner's own devices only, never distributed: YouTube's touch overlay hidden on a TV (MainActivity.YT_STYLE),
//          and on a phone music plays on with the screen off (PlaybackService)
plugins {
    id("com.android.application")
}

// Release signing comes from environment variables (CI secrets) or android/keystore.properties (local, not committed).
val keyProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun signing(name: String): String? = System.getenv(name) ?: keyProps.getProperty(name)

android {
    namespace = "si.thebharat.ogtv"
    compileSdk = 36

    defaultConfig {
        applicationId = "si.thebharat.ogtv"
        minSdk = 22 // Fire OS 5 (Fire TV Stick 1st gen) and up
        targetSdk = 36
        versionCode = 20
        versionName = "2.0"
    }

    buildFeatures {
        buildConfig = true
    }

    flavorDimensions += "dist"
    productFlavors {
        create("store") {
            dimension = "dist"
            buildConfigField("boolean", "HOME", "false")
        }
        create("home") {
            dimension = "dist"
            buildConfigField("boolean", "HOME", "true")
            versionNameSuffix = "-home"
        }
    }

    signingConfigs {
        create("release") {
            val store = signing("OGTV_KEYSTORE")
            if (store != null) {
                storeFile = file(store)
                storePassword = signing("OGTV_KEYSTORE_PASS")
                keyAlias = signing("OGTV_KEY_ALIAS") ?: "ogtv"
                keyPassword = signing("OGTV_KEY_PASS") ?: signing("OGTV_KEYSTORE_PASS")
            }
        }
    }

    buildTypes {
        // A debug build is an app of its own ("OGTV debug", si.thebharat.ogtv.debug), so it sits beside the normal one on the
        // same phone (by request, 11 Dec 2026), each with its own data
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (signing("OGTV_KEYSTORE") != null) signingConfig = signingConfigs.getByName("release")
        }
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1") // document-start scripts and the page's bridge (addWebMessageListener)
}
