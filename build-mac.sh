#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
swift build -c release
destination=".build/Mallee.app/Contents"
mkdir -p "$destination/MacOS" "$destination/Resources"
cp "$(swift build -c release --show-bin-path)/Mallee" "$destination/MacOS/Mallee"
cat >"$destination/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>me.yuvkun.mallee</string>
<key>CFBundleName</key><string>Mallee</string>
<key>CFBundleDisplayName</key><string>Mallee</string>
<key>CFBundleExecutable</key><string>Mallee</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSMinimumSystemVersion</key><string>27.0</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
</dict></plist>
PLIST
command -v node >"$destination/Resources/node-path"
codesign --force --sign - .build/Mallee.app
echo "Built .build/Mallee.app. Keep the checkout alongside the app for Node tools."
