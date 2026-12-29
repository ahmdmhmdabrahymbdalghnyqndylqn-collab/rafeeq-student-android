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
# Wake/unlock the test device and wait for package initialization.
adb wait-for-device
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard || true
adb shell input keyevent 82 || true
adb logcat -c
adb shell monkey -p com.rafeeq.student -c android.intent.category.LAUNCHER 1
capture_diagnostics() {
  local code=$?
  if [ "$code" -ne 0 ]; then
    adb exec-out screencap -p > "$out/failure.png" || true
    adb logcat -d -t 1500 > "$out/logcat.txt" || true
    adb shell dumpsys activity activities > "$out/activity.txt" || true
    adb shell dumpsys window > "$out/window.txt" || true
    echo "Native QA failed: inspect screenshot, activity state and logcat artifacts." >&2
  fi
  return "$code"
}
trap capture_diagnostics EXIT
capture() {
  local label="$1" expected="${2:-liquid-tab-bar}" attempt
  # A first dump can return a null root while React Native mounts. Retry a
  # fresh hierarchy, never accept stale XML or an Android system dialog.
  for attempt in $(seq 1 10); do
    adb shell rm -f /sdcard/visual-qa.xml
    if adb shell uiautomator dump /sdcard/visual-qa.xml &&
       adb pull /sdcard/visual-qa.xml "$out/$label.tmp.xml" &&
       python - "$out/$label.tmp.xml" "$expected" <<'PY'
import sys, xml.etree.ElementTree as E
root=E.parse(sys.argv[1])
assert any(n.get("package")=="com.rafeeq.student" and n.get("resource-id","").endswith(sys.argv[2]) for n in root.iter("node")), "Expected student UI is not ready"
PY
    then
      mv "$out/$label.tmp.xml" "$out/$label.xml"
      adb exec-out screencap -p > "$out/$label.png"
      return 0
    fi
    echo "Capture $label: attempt $attempt did not find the expected UI" >&2
    sleep 5
  done
  return 1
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
capture light home-theme-toggle
tap_id light home-theme-toggle
capture dark home-theme-toggle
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
capture narrow-light home-theme-toggle
tap_id narrow-light home-theme-toggle
capture narrow-dark home-theme-toggle
# Perform geometry assertions after collecting evidence, so failures are reviewable.
check_home light
check_home dark
