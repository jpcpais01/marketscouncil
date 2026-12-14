#!/usr/bin/env bash
# Build the bundled dashboard with SDK 35. Keep signing material outside the checkout.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to your SDK directory}"
: "${LENS_KEYSTORE:?Set LENS_KEYSTORE to a PKCS12 keystore with alias marketlens}"
: "${LENS_KEY_PASS:?Provide the signing password via LENS_KEY_PASS}"
tools=${BUILD_TOOLS:-"$ANDROID_HOME/build-tools/35.0.0"}
platform=${ANDROID_JAR:-"$ANDROID_HOME/platforms/android-35/android.jar"}
work=$(mktemp -d)
mkdir -p "$work"/{classes,resources/drawable-nodpi} android/out
cp -R android/res/. "$work/resources/"
cp public/maskable-512.png "$work/resources/drawable-nodpi/lens.png"
npm run build -- --mode android --outDir "$work/site" --emptyOutDir
"$tools/aapt2" compile --dir "$work/resources" -o "$work/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest android/AndroidManifest.xml \
  -A "$work/site" -o "$work/base.apk" "$work/resources.zip"
if [[ -n "${ECJ_JAR:-}" ]]; then
  java -jar "$ECJ_JAR" -1.8 -proc:none -classpath "$platform" -d "$work/classes" android/MainActivity.java
else
  javac --release 8 -classpath "$platform" -d "$work/classes" android/MainActivity.java
fi
"$tools/d8" --min-api 28 --lib "$platform" --output "$work" "$work"/classes/com/jpcpais01/marketlens/*.class
(cd "$work" && zip -q base.apk classes.dex)
"$tools/zipalign" -f -p 4 "$work/base.apk" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$LENS_KEYSTORE" --ks-key-alias marketlens \
  --ks-pass env:LENS_KEY_PASS --out android/out/MarketLens.apk "$work/aligned.apk"
"$tools/apksigner" verify --verbose android/out/MarketLens.apk
