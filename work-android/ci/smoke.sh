#!/usr/bin/env bash
# CI only: a real Android (the emulator). Install the debug APK and play what a pharmacy user does:
#  1) the app opens and says where it stands (this CI build has no Google push settings: it says so, it does not crash);
#  2) a work alert handed over like Google's push (the debug door) shows a notification with its words, and the phone's voice is asked to say it;
#  3) the same alert twice is shown once; an alert with no title is ignored;
#  4) the system's join link with a code lands on the app's screen with a clear answer; a broken join link is quiet.
set -uo pipefail
APK="$1"
PKG=com.askerpharmacy.work
fail() {
  echo "SMOKE FAILED: $1"
  adb logcat -d -t 400 | grep -iE "askerpharmacy|Work(App|Speak|Alert|Join|Push)|AndroidRuntime|FATAL" | tail -40
  adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml 2>/dev/null | head -c 2500
  exit 1
}
top() { adb shell dumpsys activity activities | grep -E "topResumedActivity|mResumedActivity" | head -2 | tr -d '\r'; }
top_has() { local t; t=$(top); [[ "$t" == *"$1"* ]]; }
wait_top() { for i in $(seq 1 20); do if top_has "$1"; then return 0; fi; sleep 1; done; return 1; }
dump() { adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml | tr -d '\r'; }
has() { local d; d=$(dump); [[ "$d" == *"$1"* ]]; }
notes() { adb shell dumpsys notification --noredact | tr -d '\r'; }
crashed() { adb logcat -d | grep -E "FATAL EXCEPTION" | grep -q . ; }
# the whole command goes to the PHONE's shell as one string: words with spaces must be quoted THERE (unquoted, «Photos wanted» became two arguments and am refused it)
bc() { adb shell "am broadcast -n $PKG/.DebugReceiver $1" | tr -d '\r'; }

adb install -r "$APK" || fail "install"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS
adb logcat -c

# 1) the app's own screen
adb shell am start -W -n "$PKG/.MainActivity" >/dev/null
wait_top "$PKG/.MainActivity" || fail "the app did not open"
sleep 2
has 'content-desc="work-status"' || fail "no status line"
has 'content-desc="work-version"' || fail "no version line"
has 'content-desc="work-test"' || fail "no voice test button"
adb logcat -d | grep -q "push: not set up in this build" || fail "the CI build should say push is not set up"
echo "OK 1: the app opens and says where it stands"
adb shell input keyevent KEYCODE_HOME
sleep 1

# 2) a work alert as Google's push would bring it (ASCII words: adb's shell would mangle Arabic)
bc "--es id 7 --es title 'Photos wanted' --es body 'New items need photos: 3' --es say 'photos wanted' --es tab photos"
sleep 6
N=$(notes)
[[ "$N" == *"Photos wanted"* ]] || fail "the alert did not show as a notification"
[[ "$N" == *"New items need photos: 3"* ]] || fail "the notification lost its words"
adb logcat -d | grep -q "WorkSpeak: start" || fail "the voice was not asked to speak"
adb logcat -d | grep -E "WorkSpeak: (spoke|not spoken)" | tail -1
echo "OK 2: shown and spoken (the line above says whether the emulator's engine finished)"

# 3) the same alert twice = once; no title = nothing
adb logcat -c
bc "--es id 7 --es title 'Photos wanted' --es say 'photos wanted' --es tab photos"
sleep 3
adb logcat -d | grep -q "WorkAlert: shown" && fail "the same alert was shown twice"
bc "--es id 8 --es body 'no title'"
sleep 2
adb logcat -d | grep -q "WorkAlert: shown" && fail "an alert with no title was shown"
crashed && fail "the app crashed on a repeated or empty alert"
echo "OK 3: a repeated alert and an empty one are not shown"

# 4) the system's join link: with no push settings it answers plainly; a broken link is quiet
adb shell "am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'askerwork://pair?c=0123456789abcdef0123456789abcdef'" >/dev/null
wait_top "$PKG/.MainActivity" || fail "the join link did not open the app"
sleep 3
has 'content-desc="work-join"' || fail "the join gave no answer on the screen"
has "خدمة جوجل" || fail "the join should say the push is not set up in this build"
adb shell "am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'askerwork://pair?c=nothex'" >/dev/null
sleep 2
crashed && fail "the app crashed on a broken join link"
has "الرابط ده مش مظبوط" || fail "a broken join link should say so"
echo "SMOKE OK: screen, alert shown and spoken, repeats ignored, join link answered"
