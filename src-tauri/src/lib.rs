#[cfg(target_os = "macos")]
mod macos_window_config {
    use objc2_app_kit::{NSWindowCollectionBehavior, NSWindowStyleMask};

    pub(super) fn cross_app_collection_behavior(
        existing: NSWindowCollectionBehavior,
    ) -> NSWindowCollectionBehavior {
        existing
            | NSWindowCollectionBehavior::CanJoinAllSpaces
            | NSWindowCollectionBehavior::CanJoinAllApplications
    }

    pub(super) fn nonactivating_utility_panel_style(
        existing: NSWindowStyleMask,
    ) -> NSWindowStyleMask {
        existing
            | NSWindowStyleMask::NonactivatingPanel
            | NSWindowStyleMask::UtilityWindow
    }
}

#[cfg(target_os = "macos")]
tauri_nspanel::tauri_panel! {
    panel!(MeowbitPanel {
        config: {
            can_become_key_window: true,
            can_become_main_window: false,
            is_floating_panel: true,
            hides_on_deactivate: false,
            becomes_key_only_if_needed: true,
        }
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_autostart::init(
        tauri_plugin_autostart::MacosLauncher::LaunchAgent,
        None,
    ));

    #[cfg(target_os = "macos")]
    let builder = builder.plugin(tauri_nspanel::init());

    builder
        .setup(|app| {
            use tauri::{menu::{Menu, MenuItem}, tray::TrayIconBuilder, Manager};

            let open_settings = MenuItem::with_id(app, "open-settings", "Settings…", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit Meowbit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_settings, &quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("default app icon").clone())
                .menu(&menu)
                .show_menu_on_left_click(true)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open-settings" => {
                        if let Some(window) = app.get_webview_window("settings") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            if let Some(window) = app.get_webview_window("main") {
                window.set_ignore_cursor_events(true)?;
            }

            if let Some(settings) = app.get_webview_window("settings") {
                let settings_clone = settings.clone();
                settings.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = settings_clone.hide();
                    }
                });
            }

            #[cfg(target_os = "macos")]
            {
                use objc2_app_kit::NSWindowCollectionBehavior;
                use tauri::window::Color;
                use tauri_nspanel::WebviewWindowExt;

                if let Some(window) = app.get_webview_window("main") {
                    window.set_visible_on_all_workspaces(true)?;

                    // Convert the existing main window in place. This retains the same
                    // Tauri webview and keeps one Meowbit window.
                    let panel = window.to_panel::<MeowbitPanel>()?;
                    panel
                        .set_style_mask(macos_window_config::nonactivating_utility_panel_style(
                            panel.as_panel().styleMask(),
                        ))
                        .map_err(|error| {
                            std::io::Error::new(std::io::ErrorKind::Other, error.to_string())
                        })?;

                    let behavior = macos_window_config::cross_app_collection_behavior(
                        panel.as_panel().collectionBehavior(),
                    );
                    panel.set_collection_behavior(behavior);

                    // Level 5 is required for the panel to remain above another app's
                    // fullscreen Space. This is slightly above Tauri's normal floating level.
                    panel.set_level(5);
                    panel.set_floating_panel(true);
                    panel.set_hides_on_deactivate(false);
                    panel.set_becomes_key_only_if_needed(true);
                    panel.set_has_shadow(false);
                    panel.set_transparent(true);

                    eprintln!(
                        "[Meowbit:native-startup] panel={} collectionBehavior={:#x} canJoinAllSpaces={} canJoinAllApplications={}",
                        window.label(),
                        behavior.bits(),
                        behavior.contains(NSWindowCollectionBehavior::CanJoinAllSpaces),
                        behavior.contains(NSWindowCollectionBehavior::CanJoinAllApplications),
                    );

                    window.set_shadow(false)?;
                    window.set_background_color(Some(Color(0, 0, 0, 0)))?;
                    panel.show();
                }
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .unwrap_or_else(|error| eprintln!("[Meowbit:native-startup] {error}"));
}

#[cfg(all(test, target_os = "macos"))]
mod macos_window_config_tests {
    use super::macos_window_config::{
        cross_app_collection_behavior, nonactivating_utility_panel_style,
    };
    use objc2_app_kit::{NSWindowCollectionBehavior, NSWindowStyleMask};

    #[test]
    fn cross_app_behavior_adds_required_space_flags_and_preserves_existing_flags() {
        let existing = NSWindowCollectionBehavior::Stationary
            | NSWindowCollectionBehavior::IgnoresCycle;

        let configured = cross_app_collection_behavior(existing);

        assert!(configured.contains(NSWindowCollectionBehavior::CanJoinAllSpaces));
        assert!(configured.contains(NSWindowCollectionBehavior::CanJoinAllApplications));
        assert!(configured.contains(NSWindowCollectionBehavior::Stationary));
        assert!(configured.contains(NSWindowCollectionBehavior::IgnoresCycle));
    }

    #[test]
    fn panel_style_adds_nonactivating_utility_traits_and_preserves_window_style() {
        let existing = NSWindowStyleMask::Miniaturizable
            | NSWindowStyleMask::FullSizeContentView;

        let configured = nonactivating_utility_panel_style(existing);

        assert!(configured.contains(NSWindowStyleMask::NonactivatingPanel));
        assert!(configured.contains(NSWindowStyleMask::UtilityWindow));
        assert!(configured.contains(NSWindowStyleMask::Miniaturizable));
        assert!(configured.contains(NSWindowStyleMask::FullSizeContentView));
    }
}
