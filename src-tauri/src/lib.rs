#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                use tauri::{Manager, window::Color};
                if let Some(window) = app.get_webview_window("main") {
                    window.set_visible_on_all_workspaces(true)?;
                    window.set_shadow(false)?;
                    window.set_background_color(Some(Color(0, 0, 0, 0)))?;
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .unwrap_or_else(|error| eprintln!("[Meowbit:native-startup] {error}"));
}
