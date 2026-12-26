#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/root/android-sdk}}"
BT="${ANDROID_BUILD_TOOLS:-$SDK/build-tools/34.0.0}"
PLATFORM="${ANDROID_PLATFORM:-$SDK/platforms/android-34/android.jar}"

# Prefer JDK 17 when JAVA_HOME was not supplied.
if [ -z "${JAVA_HOME:-}" ]; then
  for candidate in /usr/lib/jvm/java-17-openjdk-*; do
    if [ -x "$candidate/bin/javac" ]; then
      JAVA_HOME="$candidate"
      break
    fi
  done
fi
if [ -n "${JAVA_HOME:-}" ]; then
  JAVAC="$JAVA_HOME/bin/javac"
  JAR="$JAVA_HOME/bin/jar"
  export PATH="$JAVA_HOME/bin:$PATH"
else
  JAVAC="$(command -v javac || true)"
  JAR="$(command -v jar || true)"
fi
if [ -z "$JAVAC" ] || [ -z "$JAR" ]; then
  echo "JDK not found. Set JAVA_HOME to a JDK 17 installation." >&2
  exit 1
fi

if [ ! -d "$SDK" ]; then
  echo "Android SDK not found at $SDK. Set ANDROID_SDK_ROOT." >&2
  exit 1
fi
if [ ! -x "$BT/d8" ] || [ ! -x "$BT/apksigner" ] || [ ! -x "$BT/zipalign" ]; then
  echo "Android build-tools 34.0.0 not found at $BT. Set ANDROID_BUILD_TOOLS." >&2
  exit 1
fi
if [ ! -f "$PLATFORM" ]; then
  echo "Android platform 34 not found at $PLATFORM. Set ANDROID_PLATFORM." >&2
  exit 1
fi

# Use the system (Ubuntu) aapt first. Some SDK aapt binaries are x86-only.
if [ -z "${AAPT:-}" ]; then
  if [ -x /usr/bin/aapt ]; then
    AAPT=/usr/bin/aapt
  elif [ -x "$BT/aapt" ]; then
    AAPT="$BT/aapt"
  else
    AAPT="$(command -v aapt || true)"
  fi
fi
if [ -z "$AAPT" ] || [ ! -x "$AAPT" ]; then
  echo "aapt not found. Set AAPT to a working aapt binary." >&2
  exit 1
fi

# Prefer host tools when present; fall back to the SDK's build-tools.
ZIPALIGN="${ZIPALIGN:-$(command -v zipalign || true)}"
APKSIGNER="${APKSIGNER:-$(command -v apksigner || true)}"
if [ -z "$ZIPALIGN" ]; then ZIPALIGN="$BT/zipalign"; fi
if [ -z "$APKSIGNER" ]; then APKSIGNER="$BT/apksigner"; fi
if [ ! -x "$ZIPALIGN" ]; then
  echo "zipalign not found. Set ZIPALIGN to a working zipalign binary." >&2
  exit 1
fi
if [ ! -x "$APKSIGNER" ]; then
  echo "apksigner not found. Set APKSIGNER to a working apksigner binary." >&2
  exit 1
fi

WEB_VERSION="$(sed -n "s/^const APP_VERSION = '\([^']*\)';/\1/p" "$ROOT/../app.js" | head -n 1)"
if [ -z "$WEB_VERSION" ]; then
  echo "Could not read APP_VERSION from app.js" >&2
  exit 1
fi
VERSION_NAME="$WEB_VERSION"
VERSION_CODE="${VERSION_CODE:-12}"

BUILD="$ROOT/build"
rm -rf "$BUILD"
mkdir -p "$BUILD/gen" "$BUILD/classes" "$BUILD/dex" "$ROOT/signing"

# Sync web assets.
rm -rf "$ROOT/assets"
mkdir -p "$ROOT/assets"
cp -R "$ROOT/../index.html" "$ROOT/../app.js" "$ROOT/../styles.css" \
      "$ROOT/../manifest.webmanifest" "$ROOT/../sw.js" \
      "$ROOT/../fonts" "$ROOT/../icons" "$ROOT/assets/"
if [ -f "$ROOT/../THIRD_PARTY_NOTICES.md" ]; then
  cp "$ROOT/../THIRD_PARTY_NOTICES.md" "$ROOT/assets/"
fi
if [ -f "$ROOT/../LICENSE" ]; then
  cp "$ROOT/../LICENSE" "$ROOT/assets/"
fi

echo "Building Memo $VERSION_NAME (versionCode $VERSION_CODE)"

# 1. Package resources, manifest and assets with legacy aapt.
#    resources.arsc should stay uncompressed for modern targetSdk values.
"$AAPT" package -f -m \
  -J "$BUILD/gen" \
  -M "$ROOT/AndroidManifest.xml" \
  -S "$ROOT/res" \
  -A "$ROOT/assets" \
  -I "$PLATFORM" \
  -F "$BUILD/base.apk" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME"

# 2. Compile Java.
"$JAVAC" -source 8 -target 8 -encoding UTF-8 \
  -classpath "$PLATFORM" \
  -d "$BUILD/classes" \
  "$BUILD/gen/com/dsh/memo/R.java" \
  "$ROOT/src/com/dsh/memo/MainActivity.java"

# 3. Dex.
( cd "$BUILD/classes" && "$JAR" cf "$BUILD/classes.jar" . )
"$BT/d8" --lib "$PLATFORM" --min-api 26 --output "$BUILD/dex" "$BUILD/classes.jar"

# 4. Make sure resources.arsc stays uncompressed while adding dex.
cp "$BUILD/base.apk" "$BUILD/unsigned.apk"
( cd "$BUILD/dex" && zip -q -0 -u "$BUILD/unsigned.apk" classes.dex )

# 5. Align.
"$ZIPALIGN" -f 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"

if [ "${MEMO_SKIP_SIGN:-0}" = "1" ]; then
  cp "$BUILD/aligned.apk" "$BUILD/Memo-unsigned.apk"
  echo "BUILT (unsigned): $BUILD/Memo-unsigned.apk"
  ls -lh "$BUILD/Memo-unsigned.apk"
  exit 0
fi

# 6. Sign. Secrets live outside the repository and are never echoed.
if [ -n "${MEMO_SIGNING_ENV:-}" ]; then
  if [ ! -f "$MEMO_SIGNING_ENV" ]; then
    echo "MEMO_SIGNING_ENV does not exist: $MEMO_SIGNING_ENV" >&2
    exit 1
  fi
  . "$MEMO_SIGNING_ENV"
elif [ -z "${MEMO_STORE_PASS:-}" ] || [ -z "${MEMO_KEY_PASS:-}" ]; then
  for env_file in \
    "$ROOT/signing/signing.env" \
    "${XDG_CONFIG_HOME:-$HOME/.config}/memo/signing.env" \
    "$ROOT/../../memo-signing/signing.env"
  do
    if [ -f "$env_file" ]; then
      . "$env_file"
      break
    fi
  done
fi

if [ -z "${MEMO_KEYSTORE:-}" ]; then
  echo "Signing is not configured. Set MEMO_KEYSTORE, MEMO_STORE_PASS and MEMO_KEY_PASS, or use MEMO_SKIP_SIGN=1." >&2
  exit 1
fi
if [ ! -f "$MEMO_KEYSTORE" ]; then
  echo "Signing keystore not found: $MEMO_KEYSTORE" >&2
  exit 1
fi
if [ -z "${MEMO_STORE_PASS:-}" ] || [ -z "${MEMO_KEY_PASS:-}" ]; then
  echo "Missing MEMO_STORE_PASS or MEMO_KEY_PASS." >&2
  exit 1
fi
KEY_ALIAS="${MEMO_KEY_ALIAS:-memo}"

"$APKSIGNER" sign \
  --ks "$MEMO_KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass env:MEMO_STORE_PASS \
  --key-pass env:MEMO_KEY_PASS \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --out "$BUILD/Memo.apk" \
  "$BUILD/aligned.apk"

cp "$BUILD/Memo.apk" "$BUILD/Memo-${VERSION_NAME}.apk"
"$APKSIGNER" verify --verbose "$BUILD/Memo.apk"
"$ZIPALIGN" -c -v 4 "$BUILD/Memo.apk" >/dev/null
unzip -lv "$BUILD/Memo.apk" | grep -E 'resources.arsc|classes.dex|AndroidManifest|assets/index.html'
echo "BUILT: $BUILD/Memo.apk"
echo "VERSIONED: $BUILD/Memo-${VERSION_NAME}.apk"
ls -lh "$BUILD/Memo.apk" "$BUILD/Memo-${VERSION_NAME}.apk"
