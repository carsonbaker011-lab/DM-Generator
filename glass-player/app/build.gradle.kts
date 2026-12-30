import java.util.Properties

plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

val local = Properties().apply { rootProject.file("local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "com.glass.player"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.glass.player"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "CLIENT_ID", "\"${local.getProperty("spotifyClientId", "")}\"")
    }
    buildFeatures { buildConfig = true }
    // Sideloaded personal build, so the local debug key is enough.
    buildTypes { release { signingConfig = signingConfigs.getByName("debug") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
