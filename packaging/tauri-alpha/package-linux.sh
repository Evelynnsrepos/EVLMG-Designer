#!/usr/bin/env bash
# Builds the Linux "Tauri alpha" files (Tauri 3 + bundled Chromium): a .deb, and an AppImage when APPIMAGETOOL is set.
# The Tauri 3 alpha bundler still expects ANGLE files (libEGL.so, libGLESv2.so) that CEF 154 no longer ships,
# so this puts the packages together itself. shortcut: own packaging, switch back to `tauri build` once the bundler is fixed.
# Usage: packaging/tauri-alpha/package-linux.sh [--no-build]
set -euo pipefail
cd "$(dirname "$0")/../.."
version=$(node -p "require('./package.json').version")
rel=src-tauri-alpha/target/release
if [ "${1:-}" != --no-build ]; then
  npm run build
  (cd src-tauri-alpha && cargo build --release --features custom-protocol)
fi

id=io.github.evelynnsrepos.egd.alpha
out=$rel/bundle
root=$out/alpha-root
lib=$root/usr/lib/egd-alpha
rm -rf "$root"
mkdir -p "$lib" "$root/usr/bin" "$root/usr/share/applications" "$root/usr/share/icons/hicolor/128x128/apps"
cp "$rel/egd-alpha" "$lib/"
# The CEF files cargo downloaded (the Tauri CLI would copy them next to the binary; plain cargo doesn't).
cef=${CEF_PATH:-$(dirname "$( (find "${XDG_CACHE_HOME:-$HOME/.cache}/tauri-cef" "$rel/build" -name libcef.so 2>/dev/null || true) | head -1)")}
[ -f "$cef/libcef.so" ] || { echo "No CEF download found (set CEF_PATH). libcef.so files:"; find / -name libcef.so -not -path "/proc/*" 2>/dev/null | head; exit 1; }
for f in libcef.so icudtl.dat v8_context_snapshot.bin chrome_100_percent.pak chrome_200_percent.pak resources.pak \
  libvk_swiftshader.so vk_swiftshader_icd.json libvulkan.so.1; do cp "$cef/$f" "$lib/"; done
cp -r "$cef/locales" "$lib/"
# The CEF download keeps its debug symbols (over 1 GB).
strip --strip-unneeded "$lib/libcef.so" "$lib/egd-alpha"
ln -s ../lib/egd-alpha/egd-alpha "$root/usr/bin/egd-alpha"
cat > "$root/usr/share/applications/$id.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Eve.Lopment Games Designer (Tauri alpha)
Comment=Design your whole game in one free program (Tauri alpha build)
Exec=egd-alpha %F
Icon=$id
Categories=Development;Graphics;
StartupWMClass=egd-alpha
DESKTOP
cp src-tauri/icons/128x128.png "$root/usr/share/icons/hicolor/128x128/apps/$id.png"

# .deb: Chromium's sandbox helper must be root-owned and setuid where user namespaces are restricted.
deb=$out/deb-alpha
rm -rf "$deb"; cp -a "$root" "$deb"
cp "$cef/chrome-sandbox" "$deb/usr/lib/egd-alpha/"
chmod 4755 "$deb/usr/lib/egd-alpha/chrome-sandbox"
mkdir -p "$deb/DEBIAN"
cat > "$deb/DEBIAN/control" <<CONTROL
Package: evelopment-games-designer-alpha
Version: $version
Architecture: amd64
Maintainer: Evelopment Games <evelopment.games@proton.me>
Installed-Size: $(du -sk "$deb/usr" | cut -f1)
Depends: libgtk-4-1, libnss3, libasound2t64 | libasound2, libgbm1, libxkbcommon0, libcups2t64 | libcups2
Section: graphics
Priority: optional
Homepage: https://github.com/Evelynnsrepos/EVLMG-Designer
Description: Eve.Lopment Games Designer (Tauri alpha)
 The free all-in-one game design tool, on Tauri 3 with its own Chromium.
CONTROL
mkdir -p "$out/deb"
dpkg-deb --root-owner-group -Zxz --build "$deb" "$out/deb/Evelopment.Games.Designer.Alpha_${version}_amd64.deb"

# AppImage: a setuid helper is inert inside it, so it has none (the runtime falls back on its own).
if [ -n "${APPIMAGETOOL:-}" ]; then
  app=$out/appimage/EVLMG-Designer-Alpha.AppDir
  rm -rf "$app"; mkdir -p "$out/appimage"; cp -a "$root" "$app"
  ln -s "usr/share/applications/$id.desktop" "$app/$id.desktop"
  ln -s "usr/share/icons/hicolor/128x128/apps/$id.png" "$app/$id.png"
  printf '#!/bin/sh\nHERE="$(dirname "$(readlink -f "$0")")"\nexec "$HERE/usr/lib/egd-alpha/egd-alpha" "$@"\n' > "$app/AppRun"
  chmod +x "$app/AppRun"
  ARCH=x86_64 "$APPIMAGETOOL" --no-appstream "$app" "$out/appimage/Evelopment.Games.Designer.Alpha_${version}_amd64.AppImage"
fi
ls -la "$out"/deb/*Alpha* "$out"/appimage/*Alpha*.AppImage 2>/dev/null || true
