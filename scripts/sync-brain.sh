#!/bin/sh
# Copies the shared brain into the iOS core package (bundled defaults; Remote Config overrides at runtime).
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
dest="$root/ios/DecifraCore/Sources/DecifraCore/Resources/brain"
mkdir -p "$dest/jurisdictions"
cp "$root"/shared/brain/*.json "$dest"/
cp "$root"/shared/brain/jurisdictions/*.json "$dest/jurisdictions"/
