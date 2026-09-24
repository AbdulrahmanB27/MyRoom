// MyRoom desktop: the companion as a real app. A tray icon, the room as
// a live wallpaper behind the desktop icons (src/wallpaper.rs), a window
// for when you want it in front (made on demand, closed for real — a
// hidden window would keep a whole extra browser process warm), and the
// embedded record-store server (src/server.rs) that every other surface
// - browser, extension, WE wallpaper - syncs through. Quitting is a tray
// action; closing the window keeps everything alive.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod server;
mod wallpaper;

use std::sync::Arc;

use tauri::{
    menu::{CheckMenuItem, MenuBuilder, MenuItem, SubmenuBuilder},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    Manager, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_autostart::ManagerExt;

pub const APP_URL: &str = "http://127.0.0.1:13180";
/// companion.json key: whether the room runs as the desktop wallpaper (default on).
const WALLPAPER_SETTING: &str = "wallpaper";
/// companion.json key: monitor names that get the wallpaper (absent = all of them).
const MONITORS_SETTING: &str = "wallpaperMonitors";
/// companion.json key: the pause/battery policy (tray → Performance).
const POWER_SETTING: &str = "wallpaperPower";

fn power_policy(store: &server::Store) -> wallpaper::PowerPolicy {
    store.setting(POWER_SETTING).and_then(|value| serde_json::from_value(value).ok()).unwrap_or_default()
}

/// The persisted monitor choice, if the user ever made one.
fn chosen_monitors(store: &server::Store) -> Option<Vec<String>> {
    let list = store.setting(MONITORS_SETTING)?;
    Some(list.as_array()?.iter().filter_map(|value| value.as_str().map(String::from)).collect())
}

/// One check item per monitor, ticked when it gets the wallpaper.
fn monitor_items(app: &tauri::AppHandle, chosen: Option<&[String]>) -> tauri::Result<Vec<CheckMenuItem<tauri::Wry>>> {
    let primary = app.primary_monitor()?.and_then(|monitor| monitor.name().cloned());
    let mut items = Vec::new();
    for (index, monitor) in app.available_monitors()?.iter().enumerate() {
        let Some(name) = monitor.name() else { continue };
        let checked = chosen.is_none_or(|list| wallpaper::monitor_chosen(list, name));
        let label = format!(
            "Monitor {} — {}×{}{}",
            index + 1,
            monitor.size().width,
            monitor.size().height,
            if primary.as_ref() == Some(name) { " (primary)" } else { "" }
        );
        items.push(CheckMenuItem::with_id(app, format!("monitor:{name}"), label, true, checked, None::<&str>)?);
    }
    Ok(items)
}

/// Every monitor, written down the way the choice is remembered.
fn monitor_keys(app: &tauri::AppHandle) -> Vec<String> {
    app.available_monitors()
        .unwrap_or_default()
        .iter()
        .filter_map(|monitor| monitor.name().map(|name| wallpaper::monitor_key(name)))
        .collect()
}

/// The monitors as a whole — names, places, sizes, scales — so a driver
/// update or resolution change reads as a change even with the same names.
fn monitor_signature(app: &tauri::AppHandle) -> Vec<String> {
    app.available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|monitor| {
            format!(
                "{}@{},{} {}x{} ×{}",
                monitor.name().map(String::as_str).unwrap_or("?"),
                monitor.position().x,
                monitor.position().y,
                monitor.size().width,
                monitor.size().height,
                monitor.scale_factor()
            )
        })
        .collect()
}

/// Turn wallpaper mode on for the chosen monitors, or fall back to the window.
fn start_wallpaper(app: &tauri::AppHandle) {
    let store = app.try_state::<Arc<server::Store>>();
    let chosen = store.as_ref().and_then(|store| chosen_monitors(store));
    let policy = store.as_ref().map(|store| power_policy(store)).unwrap_or_default();
    if let Err(error) = wallpaper::attach(app, chosen.as_deref(), policy) {
        wallpaper::log(&format!("{error} - opening the window instead"));
        show_main(app);
    }
}

/// WebView2 flags: Tauri's defaults, plus a DevTools port when
/// MYROOM_DEVTOOLS_PORT is set — the way to look inside the wallpaper
/// pages (http://127.0.0.1:<port>/json) since they have no UI of their own.
pub fn browser_args() -> String {
    let mut args = String::from("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection");
    if let Ok(port) = std::env::var("MYROOM_DEVTOOLS_PORT") {
        args.push_str(&format!(" --remote-debugging-port={port}"));
    }
    args
}

/// The window, made when first wanted; closing it destroys it again.
fn show_main(app: &tauri::AppHandle) {
    let window = app.get_webview_window("main").or_else(|| {
        let url = APP_URL.parse().ok()?;
        WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
            .title("MyRoom")
            .inner_size(1280.0, 800.0)
            .additional_browser_args(&browser_args())
            .build()
            .map_err(|error| wallpaper::log(&format!("window: {error}")))
            .ok()
    });
    let Some(window) = window else { return };
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

/// What Windows passes when it starts the app itself — at login, or after
/// a crash — as opposed to someone opening it from the Start menu.
const QUIET_START: &str = "--autostart";

/// Started by Windows rather than by a person: nobody is waiting for a window.
fn started_quietly() -> bool {
    std::env::args().any(|arg| arg == QUIET_START)
}

/// Run out of a cargo `target` directory: someone is working on the app,
/// and this copy must not register itself to start with Windows.
fn is_development_build() -> bool {
    std::env::current_exe().is_ok_and(|exe| exe.components().any(|part| part.as_os_str() == "target"))
}

fn main() {
    tauri::Builder::default()
        // Opening MyRoom again brings the running copy's window forward —
        // unless it was Windows starting it again, which wants nothing shown.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if !args.iter().any(|arg| arg == QUIET_START) {
                show_main(app);
            }
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![QUIET_START]),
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
            let wallpaper_on = store.setting(WALLPAPER_SETTING).and_then(|value| value.as_bool()).unwrap_or(true);
            app.manage(store);

            // The window is for typing-heavy moments; in wallpaper mode it
            // isn't even created until asked for from the tray. Without the
            // wallpaper, opening the app shows it — but not when Windows
            // starts the app at login: kept only to hold the data (for the
            // extension or Wallpaper Engine), it should wait in the tray.
            if !wallpaper_on && !started_quietly() {
                show_main(app.handle());
            }

            // Start with Windows from the first run on; the tray item still
            // turns it off. Remembered so a later "off" stays off.
            //
            // The entry names one executable, and it must be *this* one: an
            // entry left pointing at another copy (an older install, a
            // development build) starts that copy at login instead — and the
            // single-instance guard then turns this one away. So an installed
            // copy re-points a live entry at itself on every start, and a
            // development build (anything run out of a cargo `target`
            // directory) never touches the entry at all.
            if !is_development_build() {
                if let Some(store) = app.try_state::<Arc<server::Store>>() {
                    let manager = app.autolaunch();
                    if store.setting("autostartConfigured").is_none() {
                        let _ = manager.enable();
                        store.set_setting("autostartConfigured", serde_json::Value::Bool(true));
                    } else if manager.is_enabled().unwrap_or(false) {
                        let _ = manager.enable();
                    }
                }
            }
            // Come back after a crash, a hang, or an update that restarts
            // the app (Windows' own restart manager; counts after 60 s up).
            let restart_args: Vec<u16> = QUIET_START.encode_utf16().chain(std::iter::once(0)).collect();
            unsafe {
                windows_sys::Win32::System::Recovery::RegisterApplicationRestart(restart_args.as_ptr(), 0);
            }
            let autostart_on = app.autolaunch().is_enabled().unwrap_or(false);
            let open = MenuItem::with_id(app, "open", "Open MyRoom", true, None::<&str>)?;
            let as_wallpaper =
                CheckMenuItem::with_id(app, "wallpaper", "Run as wallpaper", true, wallpaper_on, None::<&str>)?;
            // One check per monitor: leave the others to Wallpaper Engine or a picture.
            let chosen = app.try_state::<Arc<server::Store>>().and_then(|store| chosen_monitors(&store));
            let mut monitors = SubmenuBuilder::with_id(app, "monitors", "Wallpaper on");
            for item in monitor_items(app.handle(), chosen.as_deref())? {
                monitors = monitors.item(&item);
            }
            let monitors = monitors.build()?;
            // Wallpaper Engine's performance knobs, the ones that matter for a web page.
            let policy = app.try_state::<Arc<server::Store>>().map(|store| power_policy(&store)).unwrap_or_default();
            let performance = SubmenuBuilder::with_id(app, "performance", "Performance")
                .item(&CheckMenuItem::with_id(app, "power:fullscreen", "Pause behind fullscreen apps", true, policy.pause_fullscreen, None::<&str>)?)
                .item(&CheckMenuItem::with_id(app, "power:maximized", "Pause behind maximized windows", true, policy.pause_maximized, None::<&str>)?)
                .item(&CheckMenuItem::with_id(app, "power:battery", "Reduce motion on battery", true, policy.battery_reduces_motion, None::<&str>)?)
                .item(&CheckMenuItem::with_id(app, "power:unload", "Free its memory after 5 minutes covered", true, policy.unload_when_covered, None::<&str>)?)
                .build()?;
            let autostart =
                CheckMenuItem::with_id(app, "autostart", "Start with Windows", true, autostart_on, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = MenuBuilder::new(app)
                .item(&open)
                .item(&as_wallpaper)
                .item(&monitors)
                .item(&performance)
                .item(&autostart)
                .separator()
                .item(&quit)
                .build()?;
            let wallpaper_item = as_wallpaper.clone();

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
                .on_menu_event(move |app, event| match event.id().as_ref() {
                    "open" => show_main(app),
                    "wallpaper" => {
                        let on = !wallpaper::is_running();
                        if on {
                            start_wallpaper(app);
                        } else {
                            wallpaper::detach();
                        }
                        if let Some(store) = app.try_state::<Arc<server::Store>>() {
                            store.set_setting(WALLPAPER_SETTING, serde_json::Value::Bool(on));
                        }
                        let _ = wallpaper_item.set_checked(wallpaper::is_running());
                    }
                    id if id.starts_with("power:") => {
                        let Some(store) = app.try_state::<Arc<server::Store>>() else { return };
                        let mut policy = power_policy(&store);
                        match id {
                            "power:fullscreen" => policy.pause_fullscreen = !policy.pause_fullscreen,
                            "power:maximized" => policy.pause_maximized = !policy.pause_maximized,
                            "power:battery" => policy.battery_reduces_motion = !policy.battery_reduces_motion,
                            "power:unload" => policy.unload_when_covered = !policy.unload_when_covered,
                            _ => {}
                        }
                        store.set_setting(POWER_SETTING, serde_json::to_value(policy).unwrap_or_default());
                        wallpaper::set_policy(policy);
                    }
                    id if id.starts_with("monitor:") => {
                        let name = id.trim_start_matches("monitor:").to_string();
                        let Some(store) = app.try_state::<Arc<server::Store>>() else { return };
                        // Absent = every monitor; materialise the list before editing it.
                        let mut list = chosen_monitors(&store).unwrap_or_else(|| monitor_keys(app));
                        if wallpaper::monitor_chosen(&list, &name) {
                            let id = wallpaper::monitor_id(&name);
                            list.retain(|item| item != &name && Some(item.as_str()) != id.as_deref());
                        } else {
                            list.push(wallpaper::monitor_key(&name));
                        }
                        store.set_setting(MONITORS_SETTING, serde_json::json!(list));
                        // Re-home the layers on the new set of monitors.
                        if wallpaper::is_running() {
                            wallpaper::detach();
                            start_wallpaper(app);
                        }
                    }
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

            if wallpaper_on {
                start_wallpaper(app.handle());
            }

            // Monitors come and go (docks, projectors): keep the menu honest
            // and re-home the layers when the set changes.
            let handle = app.handle().clone();
            let submenu = monitors.clone();
            std::thread::spawn(move || {
                let mut seen = monitor_signature(&handle);
                loop {
                    std::thread::sleep(std::time::Duration::from_secs(5));
                    let now = monitor_signature(&handle);
                    let shape_changed = wallpaper::NEEDS_REATTACH.swap(false, std::sync::atomic::Ordering::SeqCst);
                    if now == seen && !shape_changed {
                        continue;
                    }
                    if now != seen {
                        wallpaper::log("monitors changed - re-homing the wallpaper");
                    }
                    seen = now;
                    let (handle_inner, submenu) = (handle.clone(), submenu.clone());
                    let _ = handle.run_on_main_thread(move || {
                        let chosen = handle_inner.try_state::<Arc<server::Store>>().and_then(|store| chosen_monitors(&store));
                        if let Ok(items) = submenu.items() {
                            for item in items {
                                let _ = submenu.remove(&item);
                            }
                        }
                        if let Ok(items) = monitor_items(&handle_inner, chosen.as_deref()) {
                            for item in items {
                                let _ = submenu.append(&item);
                            }
                        }
                        if wallpaper::is_running() {
                            wallpaper::detach();
                            start_wallpaper(&handle_inner);
                        }
                    });
                }
            });

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build the MyRoom desktop app")
        .run(|app, event| match event {
            // Closing the last window is not quitting: the tray owns the lifetime.
            tauri::RunEvent::ExitRequested { code: None, api, .. } => api.prevent_exit(),
            tauri::RunEvent::Exit => {
                wallpaper::detach();
                if let Some(store) = app.try_state::<Arc<server::Store>>() {
                    store.flush();
                }
            }
            _ => {}
        });
}
