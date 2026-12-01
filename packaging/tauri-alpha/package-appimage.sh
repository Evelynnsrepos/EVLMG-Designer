#!/usr/bin/env bash
# Builds the Linux "Tauri alpha" AppImage (Tauri 3 + bundled Chromium).
# The Tauri 3 alpha bundler still expects ANGLE files (libEGL.so, libGLESv2.so) that CEF 154 no longer ships,
# so this puts the AppDir together itself.
# Usage: packaging/tauri-alpha/package-appimage.sh [--no-build]
# Set APPIMAGETOOL to an appimagetool binary; without it only the AppDir is made.
set -euo pipefail
cd "$(dirname "$0")/../.."
version=$(node -p "require('./package.json').version")
rel=src-tauri-alpha/target/release
if [ "${1:-}" != --no-build ]; then
  npm run build
  (cd src-tauri-alpha && cargo build --release --features custom-protocol)
fi

out=$rel/bundle/appimage
app=$out/EVLMG-Designer-Alpha.AppDir
lib=$app/usr/lib/egd-alpha
rm -rf "$app"
mkdir -p "$lib" "$app/usr/share/applications" "$app/usr/share/icons/hicolor/128x128/apps"
cp "$rel/egd-alpha" "$lib/"
for f in libcef.so icudtl.dat v8_context_snapshot.bin chrome_100_percent.pak chrome_200_percent.pak resources.pak \
  libvk_swiftshader.so vk_swiftshader_icd.json libvulkan.so.1; do cp "$rel/$f" "$lib/"; done
cp -r "$rel/locales" "$lib/"
# The CEF download keeps its debug symbols (over 1 GB).
strip --strip-unneeded "$lib/libcef.so" "$lib/egd-alpha"

id=io.github.evelynnsrepos.egd.alpha
cat > "$app/usr/share/applications/$id.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Eve.Lopment Games Designer (Tauri alpha)
Comment=Design your whole game in one free program (Tauri alpha build)
Exec=egd-alpha
Icon=$id
Categories=Development;Graphics;
StartupWMClass=egd-alpha
DESKTOP
cp src-tauri/icons/128x128.png "$app/usr/share/icons/hicolor/128x128/apps/$id.png"
ln -sf "usr/share/applications/$id.desktop" "$app/$id.desktop"
ln -sf "usr/share/icons/hicolor/128x128/apps/$id.png" "$app/$id.png"
printf '#!/bin/sh\nHERE="$(dirname "$(readlink -f "$0")")"\nexec "$HERE/usr/lib/egd-alpha/egd-alpha" "$@"\n' > "$app/AppRun"
chmod +x "$app/AppRun"

if [ -z "${APPIMAGETOOL:-}" ]; then echo "AppDir ready: $app (set APPIMAGETOOL to make the AppImage)"; exit 0; fi
file=$out/Evelopment.Games.Designer.Alpha_${version}_amd64.AppImage
ARCH=x86_64 "$APPIMAGETOOL" --no-appstream "$app" "$file"
echo "Built $file"
