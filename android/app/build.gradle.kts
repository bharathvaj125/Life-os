plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The LiFE-OS site the app opens. Override for local testing: ./gradlew assembleDebug -PlifeosUrl=http://10.0.2.2:3000
val lifeosUrl = (project.findProperty("lifeosUrl") as String?) ?: "https://life-os-catalyx.onrender.com"

android {
    namespace = "org.catalyx.lifeos"
    compileSdk = 35

    defaultConfig {
        applicationId = "org.catalyx.lifeos"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        buildConfigField("String", "APP_URL", "\"$lifeosUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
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
