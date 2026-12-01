// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[tauri_runtime_cef::cef_entry_point]
fn main() {
  // The alpha has its own update file, so it never offers the normal (system web view) version.
  if std::env::var_os("EGD_UPDATE_URL").is_none() {
    std::env::set_var(
      "EGD_UPDATE_URL",
      "https://github.com/Evelynnsrepos/EVLMG-Designer/releases/latest/download/latest-tauri-alpha.json",
    );
  }
  egd_alpha_lib::run();
}
