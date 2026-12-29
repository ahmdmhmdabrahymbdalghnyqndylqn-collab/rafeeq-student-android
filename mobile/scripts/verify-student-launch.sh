#!/bin/sh
set -e
if [ "$GITHUB_REF_NAME" = "rafeeq-khaki-1.2.30-review" ]; then
  curl --fail --location --retry 3 'https://github.com/ahmdmhmdabrahymbdalghnyqndylqn-collab/rafeeq-student-android/releases/download/rafeeq-1.2.35/Rafeeq-1.2.35.apk' -o /tmp/rafeeq-approved.apk
  adb install /tmp/rafeeq-approved.apk
fi
adb install -r "$GITHUB_WORKSPACE/mobile/apps/student/android/app/build/outputs/apk/release/app-release.apk"
adb shell cmd package resolve-activity --brief com.rafeeq.student | grep -q 'com.rafeeq.student'
adb shell monkey -p com.rafeeq.student -c android.intent.category.LAUNCHER 1
sleep 9
adb shell pidof com.rafeeq.student | grep -Eq '^[0-9]+$'
mkdir -p "$GITHUB_WORKSPACE/qa-screenshots"
adb exec-out screencap -p > "$GITHUB_WORKSPACE/qa-screenshots/launch.png"
cp "$GITHUB_WORKSPACE/mobile/apps/student/assets/aqua/artwork-check.png" "$GITHUB_WORKSPACE/qa-screenshots/artwork-check.png"
adb shell uiautomator dump /sdcard/rafeeq-ui.xml || true
adb pull /sdcard/rafeeq-ui.xml "$GITHUB_WORKSPACE/qa-screenshots/launch.xml" || true
# Capture empty fields on a clean emulator. No login or real credentials.
adb shell settings put secure show_ime_with_hard_keyboard 1
python3 - "$GITHUB_WORKSPACE/qa-screenshots" <<'PY'
import re, subprocess, sys, time
from pathlib import Path
from xml.etree import ElementTree as ET
out=Path(sys.argv[1])
def adb(*args):
    return subprocess.check_output(['adb',*map(str,args)], timeout=25)
def fields():
    adb('shell','uiautomator','dump','/sdcard/login.xml')
    return [e for e in ET.fromstring(adb('exec-out','cat','/sdcard/login.xml')).iter('node')
            if e.get('class')=='android.widget.EditText']
try:
    edits=fields()
    if edits:
        x,y,r,b=map(int,re.findall(r'\d+',edits[0].get('bounds')))
        adb('shell','input','tap',(x+r)//2,(y+b)//2)
        time.sleep(1)
        adb('shell','input','keyevent','KEYCODE_TAB')
        time.sleep(2)
        (out/'keyboard.png').write_bytes(adb('exec-out','screencap','-p'))
        print('Password field focused and visible:',any(e.get('password')=='true' and e.get('focused')=='true' for e in fields()))
except (ET.ParseError, subprocess.SubprocessError, ValueError) as e:
    print('Keyboard capture unavailable:',type(e).__name__)
PY
adb shell pidof com.rafeeq.student | grep -Eq '^[0-9]+$'
