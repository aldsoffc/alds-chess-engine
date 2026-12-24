#!/usr/bin/env bash
# Build APK Alds Chess Engine tanpa Gradle/Android Studio:
# cuma butuh JDK + Android SDK build-tools & platform (aapt2, d8, zipalign, apksigner).
#
# Pakai:
#   ANDROID_SDK_ROOT=/opt/android-sdk ./android/build-apk.sh
# Output: ./chesscom-engine.apk (debug-signed, siap di-sideload)

set -euo pipefail

ANDROID_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$ANDROID_DIR/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/opt/android-sdk}}"
PLATFORM="${PLATFORM:-android-34}"
BT_VERSION="${BUILD_TOOLS_VERSION:-34.0.0}"
BT="$SDK/build-tools/$BT_VERSION"
ANDROID_JAR="$SDK/platforms/$PLATFORM/android.jar"
OUT="${OUT:-$ROOT/chesscom-engine.apk}"
BUILD="$ANDROID_DIR/build"

# Build-tools resmi cuma ada buat Linux x86_64. Di host ARM (Termux/proot),
# jalanin lewat qemu-x86_64 + sysroot cross libc.
run_tool() {
  if [ "$(uname -m)" = "x86_64" ]; then
    "$@"
  elif command -v qemu-x86_64 >/dev/null 2>&1; then
    qemu-x86_64 -L "${X86_SYSROOT:-/usr/x86_64-linux-gnu}" "$@"
  else
    echo "Butuh qemu-x86_64 buat jalanin build-tools x86_64 di $(uname -m)" >&2
    exit 1
  fi
}

[ -f "$ANDROID_JAR" ] || { echo "android.jar nggak ada: $ANDROID_JAR" >&2; exit 1; }
[ -d "$BT" ] || { echo "build-tools nggak ada: $BT" >&2; exit 1; }
[ -f "$ROOT/chesscom-engine.user.js" ] || { echo "chesscom-engine.user.js belum di-build (node build.js)" >&2; exit 1; }

rm -rf "$BUILD"
mkdir -p "$BUILD/gen" "$BUILD/classes" "$BUILD/dex" "$ANDROID_DIR/assets"
cp "$ROOT/chesscom-engine.user.js" "$ANDROID_DIR/assets/chesscom-engine.user.js"

echo "[1/6] aapt2 compile + link resources"
run_tool "$BT/aapt2" compile --dir "$ANDROID_DIR/res" -o "$BUILD/res.zip"
run_tool "$BT/aapt2" link \
  -o "$BUILD/app-unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  "$BUILD/res.zip" \
  -A "$ANDROID_DIR/assets" \
  --java "$BUILD/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --version-code 6 \
  --version-name 1.1.3

echo "[2/6] javac"
find "$ANDROID_DIR/src" "$BUILD/gen" -name '*.java' | sort > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options \
  -bootclasspath "$ANDROID_JAR" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"

echo "[3/6] d8 -> classes.dex"
"$BT/d8" --release --min-api 24 --lib "$ANDROID_JAR" \
  --output "$BUILD/dex" $(find "$BUILD/classes" -name '*.class' | sort)

echo "[4/6] package APK"
(cd "$BUILD/dex" && zip -q -j "$BUILD/app-unsigned.apk" classes.dex)
run_tool "$BT/zipalign" -f -p 4 "$BUILD/app-unsigned.apk" "$BUILD/app-aligned.apk"

echo "[5/6] sign (debug keystore)"
KS="$ANDROID_DIR/debug.keystore"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass android -alias androiddebugkey \
    -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks "$KS" --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android \
  --out "$OUT" "$BUILD/app-aligned.apk"

echo "[6/6] verify"
"$BT/apksigner" verify --verbose "$OUT" | head -4
ls -lh "$OUT"
echo "APK siap: $OUT"
