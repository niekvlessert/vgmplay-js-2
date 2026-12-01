#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 2 || ( $1 != snapshot && $1 != report ) ]]; then
    echo "Usage: $0 {snapshot|report} OUTPUT_DIRECTORY" >&2
    exit 2
fi

adb_command=${ADB:-adb}
mode=$1
umask 077
mkdir -p "$2"
capture=$(mktemp -d "$2/$mode.XXXXXXXX")

"$adb_command" get-state >/dev/null
"$adb_command" shell date > "$capture/device-time.txt"
"$adb_command" shell getprop persist.bluetooth.btsnooplogmode > "$capture/snoop-mode.txt"
"$adb_command" logcat -b main -b system -b events -b crash -d -v threadtime > "$capture/logcat.txt"

failed=0
for service in audio media.audio_policy media.audio_flinger media_session bluetooth_manager; do
    if ! "$adb_command" shell dumpsys "$service" > "$capture/$service.txt" 2>&1; then
        echo "Could not capture $service" >&2
        failed=1
    fi
done

if [[ $mode == report ]]; then
    if "$adb_command" bugreport "$capture/bugreport.zip"; then
        unzip -Z1 "$capture/bugreport.zip" > "$capture/bugreport-files.txt"
        if ! grep -E '(^|/)btsnoop[^/]*\.log(\.[^/]*)?$' "$capture/bugreport-files.txt"; then
            echo "No standalone Bluetooth snoop file in the bugreport. Check its text report for a btsnooz capture." >&2
        fi
    else
        failed=1
    fi
fi

echo "Capture saved in $capture"
exit "$failed"
