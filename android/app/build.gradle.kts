import javax.inject.Inject

plugins {
    id("com.android.application")
}

/** 웹 앱 파일(저장소 맨 위 폴더의 index.html, css, js, icons)을 앱 안 assets/www 로 복사합니다. */
abstract class CopyWebAssets : DefaultTask() {
    @get:Internal
    abstract val webRoot: DirectoryProperty

    @get:Input
    abstract val patterns: ListProperty<String>

    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    val webFiles: FileTree
        get() {
            val pats = patterns.get()
            return webRoot.get().asFileTree.matching { include(pats) }
        }

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @get:Inject
    abstract val fs: FileSystemOperations

    @TaskAction
    fun copyFiles() {
        val root = webRoot.get().asFile
        val pats = patterns.get()
        val dest = outputDir.get().dir("www").asFile
        fs.sync {
            from(root) { include(pats) }
            into(dest)
        }
    }
}

val copyWebAssets = tasks.register<CopyWebAssets>("copyWebAssets") {
    webRoot.set(rootDir.parentFile)
    patterns.set(listOf("index.html", "manifest.webmanifest", "privacy.html", "css/**", "js/**", "icons/**"))
}

// 플레이 스토어에 올릴 때마다 버전 번호를 올립니다: gradle bundleRelease -PmjVersionCode=2 -PmjVersionName=1.0.1
val mjVersionCode = (findProperty("mjVersionCode") as String?)?.toIntOrNull() ?: 1
val mjVersionName = (findProperty("mjVersionName") as String?) ?: "1.0.0"

android {
    namespace = "io.github.seowon507pixel.maeumjangbu"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.seowon507pixel.maeumjangbu"
        minSdk = 26
        targetSdk = 36
        versionCode = mjVersionCode
        versionName = mjVersionName
    }

    // 업로드 키는 저장소에 넣지 않고, 빌드할 때 환경 변수로만 받습니다.
    val keystorePath = System.getenv("MJ_KEYSTORE")
    signingConfigs {
        if (keystorePath != null) {
            create("upload") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("MJ_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("MJ_KEY_ALIAS")
                keyPassword = System.getenv("MJ_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (keystorePath != null) signingConfig = signingConfigs.getByName("upload")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = true
        checkReleaseBuilds = true
    }
}

androidComponents {
    onVariants { variant ->
        variant.sources.assets?.addGeneratedSourceDirectory(copyWebAssets, CopyWebAssets::outputDir)
    }
}
