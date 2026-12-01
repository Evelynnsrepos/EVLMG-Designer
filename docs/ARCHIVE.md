# Archived versions

## 0.35.x on Tauri 2 (system web view)

From 0.36 on, the app runs on Tauri 3 with its own Chromium on every system. The last version on Tauri 2 is kept on GitHub:

- Branch `archive/stable-0.35.x-tauri2` (the same commit as tag `v0.35.3`). Its releases and tags stay on the Releases page.
- Installed 0.35.x apps keep working; they only move to Tauri 3 when a stable 0.36 is released.

To get it back: `git fetch origin archive/stable-0.35.x-tauri2 && git switch archive/stable-0.35.x-tauri2`.
For a fix on 0.35.x, branch from it, raise the version to the next 0.35.x and run the release workflow on that branch.
