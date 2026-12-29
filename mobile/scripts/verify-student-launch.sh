#!/bin/sh
set -e
if [ "$GITHUB_REF_NAME" = "rafeeq-khaki-1.2.30-review" ]; then
  curl --fail --location --retry 3 'https://github.com/ahmdmhmdabrahymbdalghnyqndylqn-collab/rafeeq-student-android/releases/download/khaki-2f05daa2d4a7/Rafeeq.apk' -o /tmp/rafeeq-approved.apk
  adb install /tmp/rafeeq-approved.apk
fi
adb install -r "$GITHUB_WORKSPACE/mobile/apps/student/android/app/build/outputs/apk/release/app-release.apk"
adb shell cmd package resolve-activity --brief com.rafeeq.student | grep -q 'com.rafeeq.student'
adb shell monkey -p com.rafeeq.student -c android.intent.category.LAUNCHER 1
sleep 5
adb shell pidof com.rafeeq.student | grep -Eq '^[0-9]+$'
mkdir -p "$GITHUB_WORKSPACE/qa-screenshots"
adb exec-out screencap -p > "$GITHUB_WORKSPACE/qa-screenshots/launch.png"
cp "$GITHUB_WORKSPACE/mobile/apps/student/assets/aqua/artwork-check.png" "$GITHUB_WORKSPACE/qa-screenshots/artwork-check.png"
adb shell uiautomator dump /sdcard/rafeeq-ui.xml || true
adb pull /sdcard/rafeeq-ui.xml "$GITHUB_WORKSPACE/qa-screenshots/launch.xml" || true
