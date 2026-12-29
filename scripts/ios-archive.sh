#!/usr/bin/env bash
# Archives the iOS app for a real device (Release, unsigned) and checks what went into the archive.
# Both iOS workflows call it, so the simulator workflow rehearses what TestFlight will archive. It uses no secrets:
# signing happens later, in the export step of ios-testflight.yml.
# Run after "npm run check:ios15" and "npx cap sync ios":
#   bash scripts/ios-archive.sh <version> <build-number> <archive-path> [team-id]
set -euo pipefail

version=$1
build=$2
archive=$3
team=${4:-}

# Draft review media is only used by the web workspaces, which cannot open in the app (same as the Android build).
rm -rf ios/App/App/public/assets/practice

# Unsigned on purpose: automatic signing at this step wants a development profile, which needs a registered iPhone
# (the team has none) and adds a new certificate on every fresh runner. The app has no entitlements file to lose.
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  ${team:+DEVELOPMENT_TEAM="$team"} MARKETING_VERSION="$version" CURRENT_PROJECT_VERSION="$build" \
  CODE_SIGNING_ALLOWED=NO -quiet archive

app="$archive/Products/Applications/App.app"
fail() { echo "iOS archive check failed: $1" >&2; exit 1; }
plist() { "${PLISTBUDDY:-/usr/libexec/PlistBuddy}" -c "Print :$1" "$app/Info.plist"; }
expect() { [[ "$(plist "$1")" == "$2" ]] || fail "$1 is '$(plist "$1")', expected '$2'"; }

expect CFBundleIdentifier com.magicpendigital.motchutyoga
expect CFBundleShortVersionString "$version"
expect CFBundleVersion "$build"
expect MinimumOSVersion 15.0
expect UIDeviceFamily:0 1
if plist UIDeviceFamily:1 >/dev/null 2>&1; then fail "the app is not iPhone only"; fi
[[ -f "$app/PrivacyInfo.xcprivacy" ]] || fail "the privacy manifest is not in the app"
[[ -f "$app/Assets.car" ]] || fail "the icon and launch screen assets are not in the app"
[[ -f "$app/public/index.html" ]] || fail "the web app is not in the app (run npx cap sync ios first)"
[[ ! -e "$app/public/assets/practice" ]] || fail "draft review media is in the app"

echo "Archive OK: version $version ($build). Privacy manifests in the app:"
find "$app" -name '*.xcprivacy' | sed "s|^$app/|  |"
