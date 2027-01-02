plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.askerpharmacy.adam"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.askerpharmacy.adam"
        minSdk = 26
        targetSdk = 35
        versionCode = 4
        versionName = "1.1"
        // the owner's phone (Galaxy A56) is 64-bit ARM: the smaller APK
        ndk { abiFilters += listOf("arm64-v8a") }
    }

    // a stable signing key (made once and kept in the build's cache) so a new build updates the old one in place;
    // without it (a local build) the normal debug key is used
    val ks = System.getenv("ADAM_KEYSTORE")
    if (ks != null) {
        signingConfigs {
            create("adam") {
                storeFile = file(ks)
                storePassword = System.getenv("ADAM_KS_PASS")
                keyAlias = "adam"
                keyPassword = System.getenv("ADAM_KS_PASS")
            }
        }
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        // the one he has on his phone
        getByName("debug") {
            if (ks != null) signingConfig = signingConfigs.getByName("adam")
            manifestPlaceholders["cleartext"] = "false"
            manifestPlaceholders["test"] = "false"
            buildConfigField("boolean", "TEST", "false")
        }
        getByName("release") {
            manifestPlaceholders["cleartext"] = "false"
            manifestPlaceholders["test"] = "false"
            buildConfigField("boolean", "TEST", "false")
        }
        // only for the emulator on GitHub's machine (ci/smoke.cjs): it talks to a made-up server there. Never attached to a release
        create("ci") {
            initWith(getByName("debug"))
            signingConfig = signingConfigs.getByName("debug")
            manifestPlaceholders["cleartext"] = "true"
            manifestPlaceholders["test"] = "true"
            buildConfigField("boolean", "TEST", "true")
            ndk { abiFilters += "x86_64" }
            matchingFallbacks += listOf("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    // the speech model is a zip kept as it is in the assets (the app unpacks it once)
    androidResources {
        noCompress += listOf("zip")
    }
    packaging {
        jniLibs {
            useLegacyPackaging = true
        }
    }
    lint {
        abortOnError = false
    }
}

dependencies {
    implementation("com.alphacephei:vosk-android:0.3.47")
    implementation("net.java.dev.jna:jna:5.13.0@aar")
    testImplementation("junit:junit:4.13.2")
}
