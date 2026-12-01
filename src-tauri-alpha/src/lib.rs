use tauri::Manager;

#[path = "../../src-tauri/src/code.rs"]
mod code;
#[path = "../../src-tauri/src/collab.rs"]
mod collab;
#[path = "../../src-tauri/src/collab_commands.rs"]
mod collab_commands;
#[path = "../../src-tauri/src/git.rs"]
mod git;

/// Chromium needs none of the WebKitGTK graphics switches (src-tauri/src/graphics.rs): Settings still asks.
mod graphics {
  #[tauri::command]
  pub fn graphics_mode_get() -> String {
    "auto".into()
  }
  #[tauri::command]
  pub fn graphics_mode_set(_mode: String) -> Result<(), String> {
    Ok(())
  }
}
#[path = "../../src-tauri/src/llm.rs"]
mod llm;
#[path = "../../src-tauri/src/plugins.rs"]
mod plugins;
#[path = "../../src-tauri/src/scope.rs"]
mod scope;
#[path = "../../src-tauri/src/server_link.rs"]
mod server_link;
#[path = "../../src-tauri/src/spell.rs"]
mod spell;
#[path = "../../src-tauri/src/texpaint_commands.rs"]
mod texpaint_commands;
#[path = "../../src-tauri/src/updates.rs"]
mod updates;

pub fn run() {
  tauri::Builder::default()
    .runtime(tauri_runtime_cef::Cef::default())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_persisted_scope::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_updater::Builder::new().build())
    .manage(llm::LlmState::default())
    .manage(collab_commands::CollabState::default())
    .manage(server_link::ServerLinks::default())
    .manage(texpaint_commands::TexpaintState::default())
    .manage(code::CodeState::default())
    .invoke_handler(tauri::generate_handler![
      spell::spell_check,
      spell::spell_suggest,
      git::git_run,
      git::git_version,
      graphics::graphics_mode_get,
      graphics::graphics_mode_set,
      llm::llm_status,
      llm::llm_install,
      llm::llm_remove,
      llm::llm_check,
      llm::llm_options,
      llm::llm_ask,
      plugins::plugin_download,
      collab_commands::collab_start,
      collab_commands::collab_addr,
      collab_commands::collab_connect,
      collab_commands::collab_send,
      collab_commands::collab_disconnect,
      collab_commands::collab_stop,
      server_link::server_connect,
      server_link::server_send,
      server_link::server_send_text,
      server_link::server_close,
      texpaint_commands::texpaint_load,
      texpaint_commands::texpaint_unload,
      texpaint_commands::texpaint_fill,
      texpaint_commands::texpaint_pick,
      texpaint_commands::texpaint_bake,
      texpaint_commands::texpaint_wear,
      code::code_engine_version,
      code::code_start,
      code::code_stop,
      code::code_lsp_connect,
      code::code_lsp_send,
      code::code_lsp_close,
      updates::update_check,
      updates::update_install,
      updates::update_restart,
      scope::fs_allow_project,
    ])
    .setup(|app| {
      if let Some(window) = app.get_webview_window("main") {
        // Display name, not productName: productName stays so installers upgrade in place.
        let title = format!("Eve.Lopment Games Designer {} (Tauri alpha)", app.package_info().version);
        let _ = window.set_title(&title);
      }
      // btop/top show the process name (15 bytes at most): put the version there too.
      #[cfg(target_os = "linux")]
      let _ = std::fs::write("/proc/self/comm", format!("EVLMG {}", app.package_info().version));
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|app, event| {
      if let tauri::RunEvent::Exit = event {
        llm::stop(app);
        code::stop(app);
      }
    });
}
