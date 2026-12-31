#!/bin/bash
set -euo pipefail
cd "$GITHUB_WORKSPACE"
pkg=com.rafeeq.student
mkdir -p evidence
adb shell getprop ro.build.version.sdk
adb shell getprop ro.product.cpu.abilist
adb install --no-streaming previous.apk
adb shell dumpsys package "$pkg" > evidence/before.txt
grep -F 'versionName=1.2.46' evidence/before.txt
adb shell monkey -p "$pkg" -c android.intent.category.LAUNCHER 1
sleep 8
adb install --no-streaming -r Rafeeq-1.2.47.apk
adb shell dumpsys package "$pkg" > evidence/after.txt
grep -F 'versionName=1.2.47' evidence/after.txt
grep -F 'versionCode=51 ' evidence/after.txt
grep -F 'firstInstallTime=' evidence/before.txt > evidence/first.txt
grep -F 'firstInstallTime=' evidence/after.txt > evidence/updated.txt
cmp evidence/first.txt evidence/updated.txt
adb shell monkey -p "$pkg" -c android.intent.category.LAUNCHER 1
sleep 12
adb shell pidof "$pkg"
adb shell dumpsys activity activities > evidence/activity.txt
grep -Ei 'ResumedActivity.*com.rafeeq.student|topResumedActivity.*com.rafeeq.student' evidence/activity.txt
adb exec-out screencap -p > evidence/upgrade.png
