# SplitSmart Auto-Build & Sync Script

Write-Host "1. Running production build..." -ForegroundColor Green
npm run build

if ($LASTEXITCODE -ne 0) {
    Write-Error "Production build failed"
    exit $LASTEXITCODE
}

Write-Host "2. Syncing assets to Capacitor..." -ForegroundColor Green
npx cap sync android

if ($LASTEXITCODE -ne 0) {
    Write-Error "Capacitor sync failed"
    exit $LASTEXITCODE
}

Write-Host "3. Compiling Android APK with Gradle..." -ForegroundColor Green
$env:JAVA_HOME="C:\Program Files\Android\Android Studio1\jbr"
cd android
.\gradlew.bat assembleDebug

if ($LASTEXITCODE -ne 0) {
    Write-Error "Android build failed"
    exit $LASTEXITCODE
}

Write-Host "4. Copying universal APK to artifacts..." -ForegroundColor Green
Copy-Item "app\build\outputs\apk\debug\app-universal-debug.apk" -Destination "C:\Users\Rahul R\.gemini\antigravity\brain\42b7383a-8445-4061-89a2-1d8e8c9cb83a\app-debug.apk" -Force

Write-Host "Build complete! Output: C:\Users\Rahul R\.gemini\antigravity\brain\42b7383a-8445-4061-89a2-1d8e8c9cb83a\app-debug.apk" -ForegroundColor Green
