#!/usr/bin/env bash
set -euo pipefail
export GITHUB_WORKSPACE="$(cd "$(dirname "$0")/../.." && pwd)"
out="$GITHUB_WORKSPACE/qa-native"
mkdir -p "$out"
# The hosted emulator caps its framebuffer at 640x1280. Use a realistic dp
# viewport first; separately check the old 233dp extreme-density viewport.
adb shell wm size 640x1280
adb shell wm density 280
adb shell wm size
adb shell wm density
adb shell settings put system font_scale 1.0
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb install -r "$GITHUB_WORKSPACE/mobile/apps/student/android/app/build/outputs/apk/release/app-release.apk"
adb shell monkey -p com.rafeeq.student -c android.intent.category.LAUNCHER 1
sleep 10
capture() {
  adb shell uiautomator dump /sdcard/visual-qa.xml
  adb pull /sdcard/visual-qa.xml "$out/$1.xml"
  adb exec-out screencap -p > "$out/$1.png"
}
tap_id() {
  local coords
  coords="$(python -c 'import xml.etree.ElementTree as E,re,sys; n=next(n for n in E.parse(sys.argv[1]).iter("node") if n.get("resource-id","").endswith(sys.argv[2])); v=list(map(int,re.findall(r"\d+",n.get("bounds")))); print((v[0]+v[2])//2,(v[1]+v[3])//2)' "$out/$1.xml" "$2")"
  adb shell input tap $coords
  sleep 3
}
check_home() {
  python - "$out/$1.xml" <<'PY'
import sys,re,xml.etree.ElementTree as E
nodes=list(E.parse(sys.argv[1]).iter("node"))
def locate(id):
    return next((n for n in nodes if n.get("resource-id","").endswith(id)), None)
def bounds(n):
    return tuple(map(int,re.findall(r"\d+",n.get("bounds",""))))
bar=locate("liquid-tab-bar")
assert bar is not None, "Bottom navigation not found"
top=bounds(bar)[1]
for name in ("teacher","competition","planner","library","schedule","statistics"):
    n=locate("home-service-"+name)
    assert n is not None, "Missing service on initial viewport: "+name
    x1,y1,x2,y2=bounds(n)
    assert y2<=top and y2>y1 and x2>x1, "Service outside content viewport: "+name
print("All six service controls are inside home viewport:",sys.argv[1])
PY
}
capture light
tap_id light home-theme-toggle
capture dark
python -c 'import xml.etree.ElementTree as E,sys; assert any(n.get("content-desc") in ("الوضع النهاري","Light mode") for n in E.parse(sys.argv[1]).iter("node")), "Dark mode did not activate"' "$out/dark.xml"
# Capture all study tabs in each appearance. Never publish the offline fixture.
for theme in dark light; do
  if [ "$theme" = light ]; then tap_id dark-return home-theme-toggle; capture light-return; fi
  from="$theme"
  if [ "$theme" = light ]; then from=light-return; fi
  for tab in teacher competition library planner; do
    tap_id "$from" "liquid-tab-$tab"
    capture "$theme-$tab"
    from="$theme-$tab"
  done
  tap_id "$from" liquid-tab-index
  capture "$theme-return"
done
# A very narrow viewport should remain scrollable rather than clip content.
adb shell wm density 440
sleep 3
capture narrow-light
tap_id narrow-light home-theme-toggle
capture narrow-dark
# Perform geometry assertions after collecting evidence, so failures are reviewable.
check_home light
check_home dark
