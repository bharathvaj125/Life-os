import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The LiFE-OS site the app opens. Override for local testing: ./gradlew assembleDebug -PlifeosUrl=http://10.0.2.2:3000
val lifeosUrl = (project.findProperty("lifeosUrl") as String?) ?: "https://life-os-catalyx.onrender.com"

// Release signing key. Kept outside the repository, in <home>/.lifeos-signing/keystore.properties
// (storeFile, storePassword, keyAlias, keyPassword). Without it, only debug builds can be made.
val signingProps = Properties().apply {
    val f = file(System.getProperty("user.home") + "/.lifeos-signing/keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "org.catalyx.lifeos"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.catalyx.lifeos"
        minSdk = 24
        targetSdk = 35
        versionCode = 5
        versionName = "0.4.0"
        buildConfigField("String", "APP_URL", "\"$lifeosUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    signingConfigs {
        if (!signingProps.isEmpty) {
            create("release") {
                storeFile = file(signingProps.getProperty("storeFile"))
                storePassword = signingProps.getProperty("storePassword")
                keyAlias = signingProps.getProperty("keyAlias")
                keyPassword = signingProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (!signingProps.isEmpty) signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
