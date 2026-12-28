param(
 [string]$AndroidSdk = "$env:USERPROFILE/AppData/Local/Android/Sdk",
 [string]$JavaHome = 'C:/Program Files/Android/Android Studio/jbr'
)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$root=$PWD.Path
$env:JAVA_HOME=$JavaHome
$tools=Join-Path $AndroidSdk 'build-tools/36.0.0'
$jar=Join-Path $AndroidSdk 'platforms/android-36/android.jar'
function Check { if ($LASTEXITCODE -ne 0) { throw 'Android build command failed' } }
& node --test test/core.test.js; Check
& node --check assets/app.js; Check
$out=Join-Path $root ".cache/compile-$([guid]::NewGuid())"
New-Item -ItemType Directory -Force "$out/classes","$out/dex",'build' | Out-Null
& "$JavaHome/bin/javac.exe" -encoding UTF-8 -source 8 -target 8 -classpath $jar -d "$out/classes" src/MainActivity.java; Check
& "$JavaHome/bin/jar.exe" cf "$out/classes.jar" -C "$out/classes" .; Check
& "$tools/d8.bat" --lib $jar --min-api 29 --output "$out/dex" "$out/classes.jar"; Check
& "$tools/aapt.exe" package -f -S res -M AndroidManifest.xml -I $jar -A assets -F "$out/unsigned.apk"; Check
Push-Location "$out/dex"
try { & "$tools/aapt.exe" add "$out/unsigned.apk" classes.dex; Check } finally { Pop-Location }
& "$tools/zipalign.exe" -f -p 4 "$out/unsigned.apk" "$out/aligned.apk"; Check
$key="$root/.cache/release.jks"
$secret="$root/.cache/signing.txt"
if ((Test-Path $key) -ne (Test-Path $secret)) { throw 'Incomplete signing material: restore original key/password' }
if (!(Test-Path $key)) {
 $env:DUGA_KEY_PASSWORD=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
 & "$JavaHome/bin/keytool.exe" -genkeypair -keystore $key -alias duga -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Duga, O=TRSteep' -storepass:env DUGA_KEY_PASSWORD -keypass:env DUGA_KEY_PASSWORD; Check
 [IO.File]::WriteAllText($secret,$env:DUGA_KEY_PASSWORD)
}
try {
 $env:DUGA_KEY_PASSWORD=[IO.File]::ReadAllText($secret)
 $apk=Join-Path $root 'build/Arcadian-0.5.6-beta5.apk'
 & "$tools/apksigner.bat" sign --ks $key --ks-key-alias duga --ks-pass env:DUGA_KEY_PASSWORD --out $apk "$out/aligned.apk"; Check
 & "$tools/apksigner.bat" verify --verbose $apk; Check
 $hash=(Get-FileHash $apk -Algorithm SHA256).Hash.ToLowerInvariant()
 "$hash  Arcadian-0.5.6-beta5.apk" | Set-Content build/SHA256SUMS.txt -Encoding ascii
} finally { $env:DUGA_KEY_PASSWORD=$null }
