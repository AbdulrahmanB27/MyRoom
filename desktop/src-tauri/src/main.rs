// MyRoom desktop: the companion as a real app. A tray icon, a window
// showing the room, and the embedded record-store server (src/server.rs)
// that every other surface - browser, extension, WE wallpaper - syncs
// through. Closing the window keeps the companion alive in the tray.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod server;

use std::sync::Arc;

use tauri::{
    menu::{CheckMenuItem, MenuBuilder, MenuItem},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    Manager, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_autostart::ManagerExt;

const APP_URL: &str = "http://127.0.0.1:13180";

fn show_main(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            // The bundled web build; in dev, the repo's dist directly.
            let dist = if cfg!(debug_assertions) {
                std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..").join("..").join("dist")
            } else {
                app.path().resource_dir()?.join("dist")
            };
            // The SAME file the Node companion uses - the two are interchangeable.
            let data_file = std::path::PathBuf::from(std::env::var("APPDATA")?)
                .join("MyRoom")
                .join("data.json");
            let store = server::start(dist, data_file);
            app.manage(store);

            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(APP_URL.parse()?))
                .title("MyRoom")
                .inner_size(1280.0, 800.0)
                .build()?;

            let autostart_on = app.autolaunch().is_enabled().unwrap_or(false);
            let open = MenuItem::with_id(app, "open", "Open MyRoom", true, None::<&str>)?;
            let autostart =
                CheckMenuItem::with_id(app, "autostart", "Start with Windows", true, autostart_on, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = MenuBuilder::new(app).item(&open).item(&autostart).separator().item(&quit).build()?;

            TrayIconBuilder::with_id("tray")
                .icon(app.default_window_icon().expect("bundled icon").clone())
                .tooltip("MyRoom companion")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, .. } = event {
                        show_main(tray.app_handle());
                    }
                })
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => show_main(app),
                    "autostart" => {
                        let manager = app.autolaunch();
                        if manager.is_enabled().unwrap_or(false) {
                            let _ = manager.disable();
                        } else {
                            let _ = manager.enable();
                        }
                    }
                    "quit" => {
                        if let Some(store) = app.try_state::<Arc<server::Store>>() {
                            store.flush();
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            // Close = hide to tray; the server keeps running for every surface.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .build(tauri::generate_context!())
        .expect("failed to build the MyRoom desktop app")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                if let Some(store) = app.try_state::<Arc<server::Store>>() {
                    store.flush();
                }
            }
        });
}
