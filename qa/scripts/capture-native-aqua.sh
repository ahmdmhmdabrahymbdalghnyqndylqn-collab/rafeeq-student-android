#!/usr/bin/env bash
set -euo pipefail
export GITHUB_WORKSPACE="$(cd "$(dirname "$0")/../.." && pwd)"
out="$GITHUB_WORKSPACE/qa-native"
mkdir -p "$out"
adb shell wm size 1080x2400
adb shell wm density 440
adb shell wm size
adb shell wm density
adb shell settings put system font_scale 1.0
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb install -r "$GITHUB_WORKSPACE/mobile/apps/student/android/app/build/outputs/apk/release/app-release.apk"
adb shell monkey -p com.rafeeq.student -c android.intent.category.LAUNCHER 1
sleep 10
adb shell uiautomator dump /sdcard/visual-qa.xml
adb pull /sdcard/visual-qa.xml "$out/light.xml"
adb exec-out screencap -p > "$out/light.png"
coords="$(python -c 'import xml.etree.ElementTree as E,re,sys; a=E.parse(sys.argv[1]); n=next(n for n in a.iter("node") if "home-theme-toggle" in n.get("resource-id","") or n.get("content-desc") in ("الوضع الليلي","Dark mode")); v=list(map(int,re.findall(r"\d+",n.get("bounds")))); print((v[0]+v[2])//2,(v[1]+v[3])//2)' "$out/light.xml")"
adb shell input tap $coords
sleep 3
adb shell uiautomator dump /sdcard/visual-qa.xml
adb pull /sdcard/visual-qa.xml "$out/dark.xml"
adb exec-out screencap -p > "$out/dark.png"
python -c 'import xml.etree.ElementTree as E,sys; a=E.parse(sys.argv[1]); assert any(n.get("content-desc") in ("الوضع النهاري","Light mode") for n in a.iter("node")), "Dark mode did not activate"' "$out/dark.xml"
read -r sw sh < <(python -c 'from PIL import Image; import os; im=Image.open(os.environ["GITHUB_WORKSPACE"]+"/qa-native/light.png"); print(*im.size)')
adb shell input swipe $((sw/2)) $((sh*75/100)) $((sw/2)) $((sh*38/100)) 500
sleep 2
adb exec-out screencap -p > "$out/dark-scroll.png"
adb shell input swipe $((sw/2)) $((sh*38/100)) $((sw/2)) $((sh*75/100)) 500
sleep 2
adb shell input tap $coords
sleep 2
adb shell input swipe 540 1820 540 880 500
sleep 2
adb exec-out screencap -p > "$out/light-scroll.png"
