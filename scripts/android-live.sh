#!/usr/bin/env bash
# Live test of an OBD2 adapter on an Android phone: starts the dev server for the development build and
# follows the app's own log (every command sent to the adapter and every reply) into a file you can read.
#
#   scripts/android-live.sh [log file]
#
# The phone must be connected with adb (USB, or Wireless debugging) and have the development build installed.
set -euo pipefail
cd "$(dirname "$0")/.."

LOG="${1:-${TMPDIR:-/tmp}/second-look-live-$(date +%H%M%S).log}"

if ! adb devices | grep -q 'device$'; then
  echo "No Android phone is connected over adb. Turn on Wireless debugging (or plug in USB) and try again." >&2
  exit 1
fi

# Lets the phone reach this computer's dev server through the adb link, even on the adapter's own Wi-Fi.
adb reverse tcp:8081 tcp:8081 >/dev/null || echo "Note: adb reverse failed; the phone will need the computer's Wi-Fi address instead."

adb logcat -c
echo "Following the app's log into: $LOG"
( adb logcat -v time ReactNativeJS:V '*:S' | grep --line-buffered '\[SL ' > "$LOG" ) &
FOLLOW=$!
trap 'kill $FOLLOW 2>/dev/null || true' EXIT

npx expo start --dev-client --port 8081
