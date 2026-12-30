param(
 [string]$AndroidSdk = "$env:USERPROFILE/AppData/Local/Android/Sdk",
 [string]$JavaHome = 'C:/Program Files/Android/Android Studio/jbr'
)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$root=$PWD.Path
$version=([xml](Get-Content AndroidManifest.xml -Raw)).manifest.versionName
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid versionName' }
$key=if($env:ARCADIAN_KEYSTORE){$env:ARCADIAN_KEYSTORE}else{"$env:LOCALAPPDATA/Arcadian/Signing/release.jks"}
if (!(Test-Path -LiteralPath $key -PathType Leaf)) { throw 'Restore the original Arcadian keystore or set ARCADIAN_KEYSTORE' }
$expected='bc6bc4668baffd0d8aa6b0b9cc86ca8776f56868763ece717a765ead8d509bb2'
$password=$env:ARCADIAN_STORE_PASSWORD
$env:ARCADIAN_STORE_PASSWORD=$null
$env:JAVA_HOME=$JavaHome
$tools=Join-Path $AndroidSdk 'build-tools/36.0.0'
$jar=Join-Path $AndroidSdk 'platforms/android-36/android.jar'
function Check { if ($LASTEXITCODE -ne 0) { throw 'Android build command failed' } }
& node --test test/core.test.js test/app.test.js; Check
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
try {
 if(!$password){
   $secure=Read-Host 'Arcadian signing password' -AsSecureString
   $password=([System.Net.NetworkCredential]::new('', $secure)).Password
 }
 $env:ARCADIAN_STORE_PASSWORD=$password
 & "$tools/apksigner.bat" sign --ks $key --ks-key-alias duga --ks-pass env:ARCADIAN_STORE_PASSWORD --key-pass env:ARCADIAN_STORE_PASSWORD --out "$out/signed.apk" "$out/aligned.apk"; Check
} finally { $env:ARCADIAN_STORE_PASSWORD=$null; $password=$null }
$cert=& "$tools/apksigner.bat" verify --verbose --print-certs "$out/signed.apk"; Check
$digests=@($cert | Select-String '^Signer #\d+ certificate SHA-256 digest: ')
if($digests.Count -ne 1 -or $digests[0].Line -notmatch " $expected$"){throw 'Unexpected signing certificate'}
$manifest=& "$tools/aapt.exe" dump badging "$out/signed.apk"; Check
if(!$manifest[0].Contains("versionName='$version'")){throw 'Unexpected APK version'}
$name="Arcadian-$version.apk"
Copy-Item "$out/signed.apk" "build/$name" -Force
$hash=(Get-FileHash "build/$name" -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $name" | Set-Content build/SHA256SUMS.txt -Encoding ascii
Write-Output "$name verified ($expected)"
