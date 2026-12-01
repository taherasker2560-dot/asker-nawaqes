import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Google's push service (Firebase Cloud Messaging) for this app: the file google-services.json that the Firebase console gives for the package
// com.askerpharmacy.work, kept as work-android/google-services.json. Its four values are not secrets (every APK of an app carries them); the secret
// half (the server key that SENDS) lives only on the server. No file = the app is built without push and its screen says so.
@Suppress("UNCHECKED_CAST")
val fb: Map<String, String> = run {
    val f = rootProject.file("google-services.json")
    if (!f.exists()) return@run emptyMap<String, String>()
    val j = JsonSlurper().parse(f) as Map<String, Any?>
    val info = j["project_info"] as Map<String, Any?>
    val clients = j["client"] as List<Map<String, Any?>>
    val pkgOf = { c: Map<String, Any?> -> ((c["client_info"] as Map<String, Any?>)["android_client_info"] as Map<String, Any?>)["package_name"] }
    val c = clients.firstOrNull { pkgOf(it) == "com.askerpharmacy.work" } ?: error("google-services.json has no app com.askerpharmacy.work")
    val keys = c["api_key"] as List<Map<String, Any?>>
    mapOf(
        "project" to info["project_id"].toString(),
        "sender" to info["project_number"].toString(),
        "app" to (c["client_info"] as Map<String, Any?>)["mobilesdk_app_id"].toString(),
        "key" to keys.first()["current_key"].toString(),
    )
}
fun quoted(s: String?) = "\"" + (s ?: "").replace("\"", "") + "\""

android {
    namespace = "com.askerpharmacy.work"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.askerpharmacy.work"
        minSdk = 26
        // 34, not 35: from 35 the system draws the screen under the status and navigation bars
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "FB_PROJECT", quoted(fb["project"]))
        buildConfigField("String", "FB_SENDER", quoted(fb["sender"]))
        buildConfigField("String", "FB_APP", quoted(fb["app"]))
        buildConfigField("String", "FB_KEY", quoted(fb["key"]))
    }
    buildFeatures {
        buildConfig = true
    }

    // one signing key for every build (made once and kept in the build's cache), so a new build updates the old one in place
    val ks = System.getenv("WORK_KEYSTORE")
    if (ks != null) {
        signingConfigs {
            create("work") {
                storeFile = file(ks)
                storePassword = System.getenv("WORK_KS_PASS")
                keyAlias = "work"
                keyPassword = System.getenv("WORK_KS_PASS")
            }
        }
    }
    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            isDebuggable = false
            if (ks != null) signingConfig = signingConfigs.getByName("work")
        }
        getByName("debug") {
            if (ks != null) signingConfig = signingConfigs.getByName("work")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    testOptions {
        unitTests.isReturnDefaultValues = true
    }
    lint {
        abortOnError = false
    }
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:33.5.1"))
    implementation("com.google.firebase:firebase-messaging")
    testImplementation("junit:junit:4.13.2")
}
