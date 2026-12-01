# Reproduce Bluetooth audio routing on Android

The November 19 phone capture showed a Bluetooth AVDTP Suspend event shortly
before Android opened the VGMPlay WebView's AAudio stream on the built-in
speaker. The Bluetooth profile stayed connected. The event log records the
state change and omits the direction of the underlying command.

1. Before connecting to the car, open Android Developer options, enable
   **Bluetooth HCI snoop log** (choose **Full** if offered), and turn Bluetooth
   off and on. Connect ADB over Wi-Fi or USB. Record whether the car is using
   Bluetooth media or Android Auto for the test.
2. While parked, start a track on the phone before connecting the car. Note
   the track and its position, then connect. Verify that audio moves to the
   car and that the same track and counter continue. Repeat separately with
   Bluetooth media and Android Auto. In Android Auto, try Play or select the
   already-playing track after connecting. Then choose a different track.
   If sound stays on or returns to the phone speaker, leave playback running
   and capture the live route with:

   ```sh
   scripts/capture_android_bluetooth.sh snapshot /path/to/capture
   ```

3. Capture the Bluetooth report promptly after reproducing, before toggling
   Bluetooth or making another attempt.

   ```sh
   scripts/capture_android_bluetooth.sh report /path/to/capture
   ```

   Set `ADB` to the adb executable if it is outside PATH, and `ANDROID_SERIAL`
   to the serial shown by `adb devices` when multiple devices are connected.
   The commands leave the phone logs intact. If ADB cannot be connected in the
   car, generate a full bug report on the phone immediately after reproducing
   through Developer options and save the ZIP for later analysis.
4. Turn off HCI logging after the test and restart Bluetooth. Keep the captures
   local unless needed for debugging. A bug report with HCI data can include
   device identifiers, Bluetooth traffic and unrelated system activity.

## Reading the capture

- Find `btsnoop_hci.log` or its rotated predecessor inside the bug report ZIP.
  If the ZIP has only a text report, try extracting the in-memory capture
  with AOSP's [btsnooz.py](https://source.android.com/docs/core/connect/bluetooth/verifying_debugging).
  Vendor builds may omit the packets even when an A2DP suspend event appears
  in their Bluetooth history.
- In Wireshark filter with `btavdtp.signal_id == 0x09`. Inspect the direction
  of the **Suspend Command**, rather than its reply. Sent means the phone
  initiated the command and received means the peer initiated it. Compare the
  adjacent AVDTP Start, AVRCP commands and timestamps. If there is no Suspend
  command in the capture, a state event alone cannot identify the initiator.
- Match those timestamps to `VGMPlayAutoService` lines in `logcat.txt`. The
  app logs the controller package for remote play, pause and track selection,
  focus changes, connected outputs and Android's predicted route for music
  (API 33+). For the WebView stream's actual route, find VGMPlay's player in
  `audio.txt`, correlate its port and device IDs with `media.audio_flinger.txt`
  and `media.audio_policy.txt`. In `audio.txt`, check changes to the media
  strategy's preferred devices, `FOR_MEDIA` force-use settings, audio mode and
  focus around the same time. In `logcat.txt`, look for A2DP suspension and
  audio patch changes. The predicted and actual route can differ, and vendor
  logs may omit the reason for a policy decision.

## Slow archive and cold resume

Start a seekable track from a large archive and pause it well into the track.
Restart VGMPlay to clear the engine's resident archive, then press Play from
Android Auto. Wait through a full extraction. The session should remain
available during the silent interval. The first audible music and the real
position should both start at the recorded checkpoint. Repeat with Stop,
Pause, and selection of a different track during the silent interval. The
old archive must never take over after completing. The log line
`Extraction silence started for request` marks when the silent player starts.
