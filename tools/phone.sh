#!/bin/sh
# Builds the app, signs it and puts it on the iPhone that is on this Mac's cable (Developer Mode on). The way to deliver a build until TestFlight is possible.
#   APPLE_TEAM=<team id> tools/phone.sh          the team is named each time, never guessed: this Mac may hold more than one
#   EXPO_PUBLIC_SITE=http://<ip>:<port> ...      a test build that talks to a server of your own
# A free Apple account's build works for 7 days.
set -eu
cd "$(dirname "$0")/.."
: "${APPLE_TEAM:?say which Apple team signs, e.g. APPLE_TEAM=ABCDE12345 tools/phone.sh}"
[ -d node_modules ] || { echo "Run npm ci here first."; exit 1; }
phone=$(xcrun devicectl list devices 2>/dev/null | grep -E ' (connected|available)' | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1)
[ -n "$phone" ] || { echo "No iPhone is connected (cable, unlocked, trusted)."; exit 1; }
out=${BUILD_DIR:-${TMPDIR:-/tmp}/jobadabra-phone}; log="$out.log"
npx expo prebuild -p ios --no-install
(cd ios && pod install)
cd ios
nice -n 15 xcodebuild -workspace Jobadabra.xcworkspace -scheme Jobadabra -configuration Release -destination "id=$phone" -derivedDataPath "$out" -jobs 3 COMPILER_INDEX_STORE_ENABLE=NO \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration DEVELOPMENT_TEAM="$APPLE_TEAM" CODE_SIGN_STYLE=Automatic build 2>&1 | tee "$log" | grep --line-buffered -E 'error:|BUILD ' || true
grep -q 'BUILD SUCCEEDED' "$log" || { echo "The build failed: $log"; exit 1; }
xcrun devicectl device install app --device "$phone" "$out/Build/Products/Release-iphoneos/Jobadabra.app"
