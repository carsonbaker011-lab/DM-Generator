#!/bin/bash
# Builds Dunk.apk. Needs ANDROID_HOME (platform 35, build-tools 35.0.0), a JDK, and KEYSTORE / KEYSTORE_PASS.
# Updates install over the old app only when signed with the same keystore. Never commit it.
set -euo pipefail
cd "$(dirname "$0")"
BT=$ANDROID_HOME/build-tools/35.0.0; JAR=$ANDROID_HOME/platforms/android-35/android.jar
rm -rf build; mkdir -p build/assets build/classes
cp fonts/*.ttf build/assets/
python3 - <<'PY'
import re
s=open('../index.html').read()
s,n=re.subn(r'<link rel="stylesheet" href="https://fonts[^>]*>',"<style>@font-face{font-family:Michroma;src:url(Michroma-400.ttf)}"+"".join(f"@font-face{{font-family:Outfit;font-weight:{w};src:url(Outfit-{w}.ttf)}}" for w in (400,500,600))+"</style>",s)
assert n==1
open('build/assets/index.html','w').write(s)
PY
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$JAR" --manifest AndroidManifest.xml -A build/assets build/res.zip
javac -Xlint:-options -source 11 -target 11 -classpath "$JAR" -d build/classes $(find src -name '*.java')
"$BT/d8" --release --min-api 30 --lib "$JAR" --output build $(find build/classes -name '*.class')
(cd build && zip -q base.apk classes.dex)
"$BT/zipalign" -f 4 build/base.apk build/aligned.apk
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --out build/Dunk.apk build/aligned.apk
echo "$PWD/build/Dunk.apk"
