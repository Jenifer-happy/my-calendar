#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build
tmp="$(mktemp -d .build/stage-XXXXXXXX)"
app="$tmp/我的日历.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$tmp/MyCalendar.iconset"
plutil -lint mac/Info.plist
cp mac/Info.plist "$app/Contents/Info.plist"
swiftc -O -swift-version 5 -target arm64-apple-macosx13.0 -o "$app/Contents/MacOS/MyCalendar" mac/main.swift -framework Cocoa -framework WebKit -framework UniformTypeIdentifiers
swift mac/draw-icon.swift "$tmp/MyCalendar.iconset"
iconutil -c icns "$tmp/MyCalendar.iconset" -o "$app/Contents/Resources/MyCalendar.icns"
node scripts/bundle.cjs "$app/Contents/Resources/web"
codesign --force --sign - --identifier local.mycalendar.desk "$app"
codesign --verify --strict --verbose "$app"
if [[ -e 我的日历.app ]]; then
  test "$(plutil -extract CFBundleIdentifier raw 我的日历.app/Contents/Info.plist)" = local.mycalendar.desk
  mv 我的日历.app "$tmp/previous.app"
fi
mv "$app" .
echo "$PWD/我的日历.app"
