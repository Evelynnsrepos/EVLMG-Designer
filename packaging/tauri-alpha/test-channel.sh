#!/bin/sh
# Flatpak test update channel: puts this test build (Tauri 3) into a fresh, signed Flatpak repo in site/ for GitHub
# Pages, writes egd-test.flatpakrepo/.flatpakref, and rebuilds the .flatpak so installs from it follow the channel.
# Called by .github/workflows/tauri-alpha.yml after the Flatpak build (its repo is in ./repo).
# Usage: test-channel.sh <file.flatpak to replace>   Env: FLATPAK_GPG_PRIVATE_KEY, REPO_URL
set -eu
APP_ID=io.github.evelynnsrepos.egd.alpha
FLATHUB=https://dl.flathub.org/repo/flathub.flatpakrepo
bundle=$1

export GNUPGHOME="$(mktemp -d)"
printf '%s\n' "$FLATPAK_GPG_PRIVATE_KEY" | gpg --batch --import
key=$(gpg --list-secret-keys --with-colons | awk -F: '/^fpr/ {print $10; exit}')
gpg --export "$key" > pub.gpg
b64=$(base64 -w0 pub.gpg)

# Only the newest test build: Pages sites max out at 1 GB and one Tauri 3 build is about 130 MB.
# Installed copies still update by fetching only the files that changed.
rm -rf site && mkdir site
ostree init --mode=archive-z2 --repo=site/repo
ref=$(ostree refs --repo=repo | grep "^app/$APP_ID/" | head -1)
flatpak build-commit-from --src-repo=repo --gpg-sign="$key" site/repo "$ref"
flatpak build-update-repo --title="EVLMG Designer (in testing)" --gpg-sign="$key" site/repo

printf '[Flatpak Repo]\nTitle=EVLMG Designer (in testing)\nUrl=%s\nHomepage=https://github.com/Evelynnsrepos/EVLMG-Designer\nGPGKey=%s\n' \
  "$REPO_URL" "$b64" > site/egd-test.flatpakrepo
printf '[Flatpak Ref]\nName=%s\nBranch=%s\nTitle=EVLMG Designer (in testing)\nUrl=%s\nSuggestRemoteName=egd-test\nRuntimeRepo=%s\nIsRuntime=false\nGPGKey=%s\n' \
  "$APP_ID" "${ref##*/}" "$REPO_URL" "$FLATHUB" "$b64" > site/egd-test.flatpakref
touch site/.nojekyll

# The file on the release page remembers the channel, so Software/Discover and `flatpak update` find new test builds.
flatpak build-bundle --repo-url="$REPO_URL" --gpg-keys=pub.gpg --runtime-repo="$FLATHUB" \
  site/repo "$bundle" "$APP_ID" "${ref##*/}"

# Pages artifacts may not hold links; a plain copy turns hard-linked objects into normal files.
rm -rf pages && cp -r site pages
test -z "$(find pages -type l)"
echo "Test channel ready: $ref"
