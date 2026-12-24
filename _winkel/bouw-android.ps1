# Bouwt de Play Store-versie (app-release.aab) van FitMetZorge, ondertekend met de uploadsleutel.
# Het wachtwoord staat in _lokaal\android-upload.env (geheim) en wordt nergens getoond.
# Gebruik: powershell -File _winkel\bouw-android.ps1
$ErrorActionPreference = 'Stop'
$env:JAVA_HOME = 'C:\Program Files\Microsoft\jdk-17.0.21.103-hotspot'
$env:ANDROID_HOME = 'C:\Users\Fitme\Android\Sdk'
$geheim = 'C:\Users\Fitme\Documents\FitMetZorge\_lokaal\android-upload.env'
foreach ($r in Get-Content $geheim) { $k, $v = $r -split '=', 2; if ($k) { Set-Item "env:$k" $v } }
$dir = Join-Path $PSScriptRoot 'android'
Set-Content -Encoding ascii (Join-Path $dir 'local.properties') ('sdk.dir=' + ($env:ANDROID_HOME -replace '\\', '/'))
Push-Location $dir
try { & .\gradlew.bat bundleRelease assembleRelease --no-daemon -q; if ($LASTEXITCODE) { throw "bouwen mislukt ($LASTEXITCODE)" } }
finally { Pop-Location; Remove-Item env:FMZ_ANDROID_PASSWORD }
Get-ChildItem (Join-Path $dir 'app\build\outputs') -Recurse -Include *.aab, *.apk | Select-Object FullName, Length
