#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
app="$PWD/outputs/Foxlight-Tracker.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" work/manual/cache
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Foxlight Tracker</string>
<key>CFBundleExecutable</key><string>FoxlightTracker</string>
<key>CFBundleIdentifier</key><string>com.m1rariel.foxlight.tracker</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
swiftc -parse-as-library -O -module-cache-path work/manual/cache -target "$(uname -m)-apple-macosx13.0" tracker/Tracker.swift -o "$app/Contents/MacOS/FoxlightTracker"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
