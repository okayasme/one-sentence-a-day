#!/bin/sh
# 웹 앱을 옮겨 담아 APK를 만든다. 사용법: sh app/build-apk.sh [debug|release]
set -e
cd "$(dirname "$0")"
KIND=${1:-release}
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
# 빌드 캐시는 PC 내부가 아니라 SSD에 둔다.
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-/Volumes/Dev/.gradle-home}"
npm run --silent sync
cd android
"${GRADLE:-./gradlew}" --console=plain -q "assemble$(echo "$KIND" | cut -c1 | tr a-z A-Z)$(echo "$KIND" | cut -c2-)"
ls -l "$PWD/app/build/outputs/apk/$KIND/"*.apk
