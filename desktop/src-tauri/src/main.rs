// MyRoom desktop: the companion as a real app. A tray icon, the room as
// a live wallpaper behind the desktop icons (src/wallpaper.rs), a window
// for when you want it in front (made on demand, closed for real — a
// hidden window would keep a whole extra browser process warm), and the
// embedded record-store server (src/server.rs) that every other surface
// - browser, extension, other devices - syncs through. Quitting is a tray
// action; closing the window keeps everything alive.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod dock;
mod edges;
mod live_wallpaper;
mod online;
mod reminders;
mod server;
mod sync_jobs;
mod taskbar;
mod updates;
mod wallpaper;

use std::{
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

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
/// companion.json key: whether the taskbar and Start menu match the room
/// (tray → Match the taskbar to the room; src/taskbar.rs). Per PC, off
/// unless turned on: it needs Windhawk and the MyRoom mods.
const TASKBAR_SETTING: &str = "taskbarTheme";

fn taskbar_wanted(app: &tauri::AppHandle) -> bool {
    app.try_state::<Arc<server::Store>>()
        .and_then(|store| store.setting(TASKBAR_SETTING))
        .and_then(|value| value.as_bool())
        .unwrap_or(false)
}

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
        // The same name the room's editor shows for "This screen".
        let is_primary = primary.as_ref() == Some(name);
        let label = wallpaper::monitor_label(index + 1, monitor.size().width, monitor.size().height, is_primary);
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

/// Whether the room is wanted as the wallpaper (tray → Run as wallpaper;
/// on unless turned off) — the wish, whether or not it is up right now.
fn wallpaper_wanted(app: &tauri::AppHandle) -> bool {
    app.try_state::<Arc<server::Store>>()
        .and_then(|store| store.setting(WALLPAPER_SETTING))
        .and_then(|value| value.as_bool())
        .unwrap_or(true)
}

/// Put the wallpaper up on the chosen monitors; true once it is. A failure
/// — no WorkerW yet at an early login start, Explorer restarting — is not
/// the end of it: the wish stands, and the monitor loop tries again every
/// 5 s while the wallpaper is wanted and not up. It used to give up for
/// the rest of the session and open the window, even at login.
fn start_wallpaper(app: &tauri::AppHandle) -> bool {
    let store = app.try_state::<Arc<server::Store>>();
    let chosen = store.as_ref().and_then(|store| chosen_monitors(store));
    let policy = store.as_ref().map(|store| power_policy(store)).unwrap_or_default();
    match wallpaper::attach(app, chosen.as_deref(), policy) {
        Ok(()) => {
            if let Some(retry) = ATTACH_RETRY.lock().ok().and_then(|mut retry| retry.take()) {
                wallpaper::log(&format!("wallpaper up after {} s of trying", retry.since.elapsed().as_secs()));
            }
            true
        }
        Err(error) => {
            attach_failed(&error);
            false
        }
    }
}

/// A wallpaper wanted but not up: since when, and when that was last said
/// in the log — the 5-s retries say so once a minute, not every time.
struct AttachRetry {
    since: Instant,
    logged: Instant,
    /// Failures that got as far as making a layer (see
    /// `wallpaper::AttachError`), and when the next try may be: those are
    /// windows and WebView2 processes made and destroyed on every try, so
    /// they back off — 10 s, doubling up to 10 min. A missing WorkerW
    /// costs a lookup and is tried every 5 s.
    layer_failures: u32,
    next_try: Instant,
}

static ATTACH_RETRY: Mutex<Option<AttachRetry>> = Mutex::new(None);
const RETRY_LOG_EVERY: Duration = Duration::from_secs(60);

/// What a failed attach is worth saying: the first time, and then once a
/// minute — how long the wallpaper has been down, and how long until the
/// next try (zero: the next 5-s poll).
struct FailureNote {
    down: Duration,
    next_in: Duration,
}

/// Note a failed attach (`layer`: one that got as far as making a layer)
/// and book the next try.
fn note_attach_failure(retry: &mut Option<AttachRetry>, now: Instant, layer: bool) -> Option<FailureNote> {
    let first = retry.is_none();
    let retry = retry.get_or_insert(AttachRetry { since: now, logged: now, layer_failures: 0, next_try: now });
    if layer {
        retry.layer_failures = retry.layer_failures.saturating_add(1);
        retry.next_try = now + wallpaper::reattach_backoff(retry.layer_failures);
    }
    if !first && now.saturating_duration_since(retry.logged) < RETRY_LOG_EVERY {
        return None;
    }
    retry.logged = now;
    Some(FailureNote {
        down: now.saturating_duration_since(retry.since),
        next_in: retry.next_try.saturating_duration_since(now),
    })
}

fn attach_failed(error: &wallpaper::AttachError) {
    let Ok(mut retry) = ATTACH_RETRY.lock() else { return };
    let layer = matches!(error, wallpaper::AttachError::Layer(_));
    let Some(FailureNote { down, next_in }) = note_attach_failure(&mut retry, Instant::now(), layer) else { return };
    let (down, next_in) = (down.as_secs(), next_in.as_secs());
    wallpaper::log(&match (down, next_in) {
        (0, 0) => format!("{error} - trying again every 5 s"),
        (0, _) => format!("{error} - trying again in {next_in} s, then ever less often"),
        (_, 0) => format!("{error} - still trying ({down} s without the wallpaper)"),
        _ => format!("{error} - still trying ({down} s without the wallpaper; next try in {next_in} s)"),
    });
}

/// Whether a wallpaper that is wanted but not up may be tried again now.
fn attach_retry_due(now: Instant) -> bool {
    ATTACH_RETRY.lock().map(|retry| retry.as_ref().is_none_or(|retry| now >= retry.next_try)).unwrap_or(true)
}

/// The wallpaper is no longer wanted: no more retries, and a later failure
/// is a first one again.
fn forget_attach_retry() {
    if let Ok(mut retry) = ATTACH_RETRY.lock() {
        *retry = None;
    }
}

/// Whether the monitors have really changed from `seen`: different, and
/// the same difference on two polls running (`pending` carries it). A
/// display waking up passes through other sizes for a moment — once with
/// no monitors at all — and each used to re-attach the room, and again
/// when it flipped back.
fn signature_settled(seen: &[String], now: &[String], pending: &mut Option<Vec<String>>) -> bool {
    if now == seen {
        *pending = None;
        return false;
    }
    if pending.as_deref() == Some(now) {
        *pending = None;
        return true;
    }
    *pending = Some(now.to_vec());
    false
}

/// WebView2 flags: Tauri's defaults, plus a DevTools port when
/// MYROOM_DEVTOOLS_PORT is set — the way to look inside the wallpaper
/// pages (http://127.0.0.1:<port>/json) since they have no UI of their own.
///
/// Chromium's own window-occlusion tracking is off: a wallpaper layer sits
/// inside Explorer's desktop, under every app window, where Chromium may
/// judge it hidden and stop drawing it until input arrives — the room's
/// pages changed but showed nothing new until a click. The desktop app
/// pauses covered layers itself (wallpaper.rs). Every webview of the app
/// shares one WebView2 environment, which wants the same flags, so the
/// app's own window goes without it too.
pub fn browser_args() -> String {
    let mut args = String::from("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion");
    if let Ok(port) = std::env::var("MYROOM_DEVTOOLS_PORT") {
        args.push_str(&format!(" --remote-debugging-port={port}"));
    }
    args
}

/// The window, made when first wanted; closing it destroys it again.
fn show_main(app: &tauri::AppHandle) {
    open_main(app, None);
}

/// The window, in front — at `route` of the app when one is asked for (a
/// reminder's click: src/reminders.rs), else wherever it already is.
fn open_main(app: &tauri::AppHandle, route: Option<&str>) {
    let address = route.map_or_else(|| APP_URL.to_string(), |route| format!("{APP_URL}/#{route}"));
    let window = match app.get_webview_window("main") {
        Some(window) => {
            // Only the address after the # changes: the page stays, its router follows.
            if let Some(url) = route.and_then(|_| address.parse().ok()) {
                let _ = window.navigate(url);
            }
            Some(window)
        }
        None => address.parse().ok().and_then(|url| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
                .title("MyRoom")
                .inner_size(1280.0, 800.0)
                .additional_browser_args(&browser_args())
                .build()
                .map_err(|error| wallpaper::log(&format!("window: {error}")))
                .ok()
        }),
    };
    let Some(window) = window else { return };
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
}

/// What Windows passes when it starts the app itself — at login, or after
/// a crash — as opposed to someone opening it from the Start menu.
pub const QUIET_START: &str = "--autostart";

/// Started by Windows rather than by a person: nobody is waiting for a window.
fn started_quietly() -> bool {
    std::env::args().any(|arg| arg == QUIET_START)
}

/// Turn the login entry on. The autostart library writes
/// `C:\…\myroom-desktop.exe --autostart` with no quotes; it is rewritten
/// with the path quoted, like every other app's, so a path with spaces
/// still runs. (Quotes were once taken for why Windows never started
/// MyRoom at login. They were not: the entry was missing from the real
/// registry — see `start_with_windows`.)
///
/// The library's `enable` also sets Explorer's StartupApproved entry to
/// "enabled", so a start never calls this for an entry switched off in
/// Task Manager or Settings — only the tray's tick turns that back on.
fn enable_login_entry(app: &tauri::App<tauri::Wry>) {
    let _ = app.autolaunch().enable();
    quote_login_entry(&app.package_info().name);
}

/// Whether MyRoom is to start with Windows: the tray item's tick, kept in
/// the data file (see `start_with_windows`).
const AUTOSTART_SETTING: &str = "startWithWindows";

/// The owner's wish, on unless the tray turned it off. Before 0.1.7 only
/// `autostartConfigured` was kept and the entry itself was the wish; such a
/// data file counts as "on" — the entry may have been lost without anyone
/// asking for that, which is exactly what happened.
fn start_with_windows(store: &server::Store) -> bool {
    store.setting(AUTOSTART_SETTING).and_then(|value| value.as_bool()).unwrap_or(true)
}

const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const APPROVED_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";

/// The login entry as Windows has it: the Run value, and the bytes
/// Explorer keeps for it under StartupApproved (first byte even, 02 or 06:
/// enabled; odd, 03 or 07: switched off in Task Manager or Settings, the
/// rest a timestamp). Read and logged at every start before anything
/// rewrites it — the library re-enables it on every start — so a login
/// that never started the app leaves word of what Explorer saw.
struct LoginEntry {
    run: Option<String>,
    approved: Option<Vec<u8>>,
}

impl LoginEntry {
    fn read(name: &str) -> Self {
        LoginEntry {
            run: registry_value(RUN_KEY, name).map(|bytes| utf16_text(&bytes)),
            approved: registry_value(APPROVED_KEY, name),
        }
    }

    fn approved_text(&self) -> String {
        self.approved.as_deref().map_or_else(|| "none".to_string(), hex_bytes)
    }

    fn describe(&self) -> String {
        format!("run={} approved={}", self.run.as_deref().unwrap_or("none"), self.approved_text())
    }

    fn switched_off(&self) -> bool {
        self.approved.as_deref().is_some_and(approved_says_off)
    }
}

/// StartupApproved's verdict on an entry: an odd first byte is "off".
fn approved_says_off(bytes: &[u8]) -> bool {
    bytes.first().is_some_and(|byte| byte & 1 == 1)
}

fn hex_bytes(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// A registry string's bytes (UTF-16, little-endian) as text, up to its NUL.
fn utf16_text(bytes: &[u8]) -> String {
    let units: Vec<u16> = bytes.chunks_exact(2).map(|pair| u16::from_le_bytes([pair[0], pair[1]])).collect();
    let end = units.iter().position(|&unit| unit == 0).unwrap_or(units.len());
    String::from_utf16_lossy(&units[..end])
}

/// One HKCU value's bytes exactly as stored (strings unexpanded), or
/// `None` when there is no such value.
fn registry_value(key: &str, name: &str) -> Option<Vec<u8>> {
    use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_NOEXPAND, RRF_RT_ANY};
    let (key, name) = (wide(key), wide(name));
    let flags = RRF_RT_ANY | RRF_NOEXPAND;
    let mut size = 0u32;
    unsafe {
        let asked = RegGetValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr(), flags, std::ptr::null_mut(), std::ptr::null_mut(), &mut size);
        if asked != 0 {
            return None;
        }
        let mut data = vec![0u8; size as usize];
        let read = RegGetValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr(), flags, std::ptr::null_mut(), data.as_mut_ptr().cast(), &mut size);
        if read != 0 {
            return None;
        }
        data.truncate(size as usize);
        Some(data)
    }
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

fn quote_login_entry(name: &str) {
    use windows_sys::Win32::System::Registry::{RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ};
    let Ok(exe) = std::env::current_exe() else { return };
    let data = wide(&format!("\"{}\" {QUIET_START}", exe.display()));
    let (key, value) = (wide(RUN_KEY), wide(name));
    unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            value.as_ptr(),
            REG_SZ,
            data.as_ptr().cast(),
            (data.len() * 2) as u32,
        );
    }
}

/// Run out of a cargo `target` directory: someone is working on the app,
/// and this copy must not register itself to start with Windows.
fn is_development_build() -> bool {
    std::env::current_exe().is_ok_and(|exe| exe.components().any(|part| part.as_os_str() == "target"))
}

// ---- starting at sign-in ----------------------------------------------------
// The Run entry alone started MyRoom almost five minutes after sign-in
// (2026-10-17): Explorer holds its startup list back for a couple of minutes
// after boot, then starts each entry in turn and waits up to 30 s for it to
// settle — the machine's audio, vendor and update helpers all came first. A
// Task Scheduler task with a log-on trigger for this user starts within
// seconds of signing in, outside that queue; a standard user may make one
// for themselves (no administrator). The Run entry stays: it is what Task
// Manager's and Settings' startup switches act on (and the single-instance
// guard turns its later start away quietly), and switched off there, the
// task goes too. The uninstaller removes it (`windows/hooks.nsh`).

/// The task's name in Task Scheduler's root folder.
const LOGIN_TASK: &str = "MyRoom";

/// The task for this executable, as Task Scheduler's XML: at this user's
/// sign-in, interactive, normal priority, on battery too, never stopped
/// for running long, one copy at a time.
fn login_task_xml(exe: &str, user: &str) -> String {
    let escape = |text: &str| text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;");
    let (exe, user) = (escape(exe), escape(user));
    format!(
        r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Author>MyRoom</Author>
    <Description>Starts MyRoom as soon as you sign in. Made by MyRoom; switch it off with Start with Windows in MyRoom's tray menu.</Description>
  </RegistrationInfo>
  <Triggers>
    <LogonTrigger>
      <Enabled>true</Enabled>
      <UserId>{user}</UserId>
    </LogonTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <UserId>{user}</UserId>
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowHardTerminate>true</AllowHardTerminate>
    <StartWhenAvailable>false</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>
    <IdleSettings>
      <StopOnIdleEnd>false</StopOnIdleEnd>
      <RestartOnIdle>false</RestartOnIdle>
    </IdleSettings>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <Hidden>false</Hidden>
    <RunOnlyIfIdle>false</RunOnlyIfIdle>
    <WakeToRun>false</WakeToRun>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>5</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>{exe}</Command>
      <Arguments>{QUIET_START}</Arguments>
    </Exec>
  </Actions>
</Task>
"#
    )
}

/// `schtasks` with these arguments, no console flashing up: whether it succeeded, and what it said.
fn schtasks(args: &[&str]) -> (bool, String) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    match std::process::Command::new("schtasks").args(args).creation_flags(CREATE_NO_WINDOW).output() {
        Ok(output) => {
            let said = String::from_utf8_lossy(if output.status.success() { &output.stdout } else { &output.stderr }).trim().to_string();
            (output.status.success(), said)
        }
        Err(error) => (false, error.to_string()),
    }
}

/// Make (or re-point) the sign-in task at this executable. Written afresh
/// at every start while Start with Windows is on, like the Run entry.
fn ensure_login_task() {
    let (Ok(exe), Ok(user)) = (std::env::current_exe(), std::env::var("USERNAME")) else { return };
    let user = match std::env::var("USERDOMAIN") {
        Ok(domain) if !domain.is_empty() => format!("{domain}\\{user}"),
        _ => user,
    };
    let xml = login_task_xml(&exe.display().to_string(), &user);
    let file = std::env::temp_dir().join(format!("myroom-login-task-{}.xml", std::process::id()));
    // UTF-16 with its byte-order mark, as the XML says.
    let bytes: Vec<u8> = [0xFEFFu16].into_iter().chain(xml.encode_utf16()).flat_map(u16::to_le_bytes).collect();
    if let Err(error) = std::fs::write(&file, bytes) {
        wallpaper::log(&format!("sign-in task: could not write its definition ({error})"));
        return;
    }
    let path = file.display().to_string();
    let (made, said) = schtasks(&["/Create", "/TN", LOGIN_TASK, "/XML", &path, "/F"]);
    let _ = std::fs::remove_file(&file);
    if !made {
        wallpaper::log(&format!("sign-in task: not made ({said}); the Run entry still starts MyRoom, later"));
    }
}

/// Remove the sign-in task, if there is one.
fn remove_login_task() {
    let (exists, _) = schtasks(&["/Query", "/TN", LOGIN_TASK]);
    if exists {
        let (removed, said) = schtasks(&["/Delete", "/TN", LOGIN_TASK, "/F"]);
        wallpaper::log(&if removed { "sign-in task removed".to_string() } else { format!("sign-in task: not removed ({said})") });
    }
}

fn main() {
    // The app has no console and a panic on the main thread ends it without
    // a crash report: twice MyRoom was simply gone, with nothing to say why.
    // Every panic goes to the log first.
    let report = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let thread = std::thread::current();
        wallpaper::log(&format!("panic on thread '{}': {info}", thread.name().unwrap_or("unnamed")));
        report(info);
    }));
    tauri::Builder::default()
        // Opening MyRoom again brings the running copy's window forward —
        // unless it was Windows starting it again, which wants nothing shown.
        // A click on a reminder arrives here too, as a `myroom:` link naming
        // where in the app it opens.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            match args.iter().find_map(|arg| reminders::link_path(arg)) {
                Some(route) => open_main(app, Some(&route)),
                None if !args.iter().any(|arg| arg == QUIET_START) => show_main(app),
                None => {}
            }
        }))
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![QUIET_START]),
        ))
        .setup(|app| {
            // One line per start: after a reboot, the log says whether Windows started it at login.
            wallpaper::log(&format!(
                "MyRoom {} started{}",
                app.package_info().version,
                if started_quietly() { " by Windows (--autostart: login, or a restart)" } else { "" }
            ));
            // The login entry as Windows had it, before anything below
            // rewrites it: when a login goes by without the app, the next
            // start says what Explorer was looking at.
            let login_entry = LoginEntry::read(&app.package_info().name);
            wallpaper::log(&format!("login entry before this start: {}", login_entry.describe()));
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
            // Reminders (src/reminders.rs): the plan is kept next to the data,
            // and the web build's icon is the app's face on a notification.
            let data_dir = data_file.parent().map(std::path::Path::to_path_buf).unwrap_or_default();
            let icon = dist.join("icons").join("icon-192.png");
            live_wallpaper::start(&data_dir);
            let store = server::start(dist, data_file);
            let wallpaper_on = store.setting(WALLPAPER_SETTING).and_then(|value| value.as_bool()).unwrap_or(true);
            reminders::start(app.handle().clone(), store.clone(), data_dir, Some(icon));
            sync_jobs::start(app.handle().clone(), store.clone());
            dock::start(app.handle().clone(), store.clone());
            updates::start(app.handle().clone(), store.clone(), is_development_build());
            app.manage(store);
            // Before any layer can say its look: a file left on while the item is off is put back to stock.
            taskbar::start(taskbar_wanted(app.handle()));

            // The window is for typing-heavy moments; in wallpaper mode it
            // isn't even created until asked for from the tray. Without the
            // wallpaper, opening the app shows it — but not when Windows
            // starts the app at login: kept only to hold the data (for the
            // extension, a browser, other devices), it should wait in the tray.
            if !wallpaper_on && !started_quietly() {
                show_main(app.handle());
            }

            // Start with Windows from the first run on; the tray item still
            // turns it off. The wish is kept in the data file and the entry
            // written again at every start while it is on: read back from
            // the entry itself (as until 0.1.7), an entry that went missing
            // looked like "off" and stayed missing. The owner's was missing
            // from the real registry while a sandboxed shell's private copy
            // still showed it, so Windows never started MyRoom at login.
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
                    let wish = start_with_windows(&store);
                    if wish && login_entry.switched_off() {
                        // Switched off in Task Manager or Settings: left as it is, and not
                        // taken for the wish — switched on there again, it is looked after.
                        // The sign-in task is not theirs to see: it goes with it.
                        wallpaper::log("Start with Windows is switched off in Task Manager or Settings: left off");
                        remove_login_task();
                    } else if wish {
                        if login_entry.run.is_none() {
                            wallpaper::log("no login entry, and Start with Windows is on: writing it");
                        }
                        enable_login_entry(app);
                        // Off the main thread: schtasks takes a moment, the tray need not wait.
                        std::thread::spawn(ensure_login_task);
                    } else {
                        std::thread::spawn(remove_login_task);
                    }
                    if store.setting(AUTOSTART_SETTING).is_none() {
                        store.set_setting(AUTOSTART_SETTING, serde_json::Value::Bool(wish));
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
            let dock = MenuItem::with_id(app, "dock", "Bring up the dock", true, None::<&str>)?;
            let as_wallpaper =
                CheckMenuItem::with_id(app, "wallpaper", "Run as wallpaper", true, wallpaper_on, None::<&str>)?;
            // One check per monitor: leave the others to another wallpaper or a picture.
            let chosen = app.try_state::<Arc<server::Store>>().and_then(|store| chosen_monitors(&store));
            let mut monitors = SubmenuBuilder::with_id(app, "monitors", "Wallpaper on");
            for item in monitor_items(app.handle(), chosen.as_deref())? {
                monitors = monitors.item(&item);
            }
            let monitors = monitors.build()?;
            // When to pause and what to quiet: the live-wallpaper knobs that matter for a web page.
            let policy = app.try_state::<Arc<server::Store>>().map(|store| power_policy(&store)).unwrap_or_default();
            let performance = SubmenuBuilder::with_id(app, "performance", "Performance")
                .item(&CheckMenuItem::with_id(app, "power:fullscreen", "Pause behind fullscreen apps", true, policy.pause_fullscreen, None::<&str>)?)
                .item(&CheckMenuItem::with_id(app, "power:maximized", "Pause behind maximized windows", true, policy.pause_maximized, None::<&str>)?)
                .item(&CheckMenuItem::with_id(app, "power:battery", "Reduce motion on battery", true, policy.battery_reduces_motion, None::<&str>)?)
                .item(&CheckMenuItem::with_id(app, "power:unload", "Free its memory after 5 minutes covered", true, policy.unload_when_covered, None::<&str>)?)
                .build()?;
            let match_taskbar = CheckMenuItem::with_id(
                app,
                "taskbar",
                "Match the taskbar to the room",
                true,
                taskbar_wanted(app.handle()),
                None::<&str>,
            )?;
            let autostart =
                CheckMenuItem::with_id(app, "autostart", "Start with Windows", true, autostart_on, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = MenuBuilder::new(app)
                .item(&open)
                .item(&dock)
                .item(&as_wallpaper)
                .item(&monitors)
                .item(&performance)
                .item(&match_taskbar)
                .item(&autostart)
                .separator()
                .item(&quit)
                .build()?;
            let wallpaper_item = as_wallpaper.clone();
            let taskbar_item = match_taskbar.clone();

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
                    "dock" => dock::toggle(app),
                    "wallpaper" => {
                        // The tick is the wish, not whether the room is up
                        // this second: a wallpaper waiting for its next try
                        // is still on, and unticking it stops the tries.
                        let on = !wallpaper_wanted(app);
                        if let Some(store) = app.try_state::<Arc<server::Store>>() {
                            store.set_setting(WALLPAPER_SETTING, serde_json::Value::Bool(on));
                        }
                        if on {
                            if !start_wallpaper(app) {
                                show_main(app);
                            }
                        } else {
                            forget_attach_retry();
                            wallpaper::detach();
                        }
                        let _ = wallpaper_item.set_checked(on);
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
                            if !start_wallpaper(app) {
                                show_main(app);
                            }
                        }
                    }
                    "taskbar" => {
                        let on = !taskbar_wanted(app);
                        if let Some(store) = app.try_state::<Arc<server::Store>>() {
                            store.set_setting(TASKBAR_SETTING, serde_json::Value::Bool(on));
                        }
                        wallpaper::log(if on { "Match the taskbar to the room: on (tray)" } else { "Match the taskbar to the room: off (tray)" });
                        taskbar::set_enabled(on);
                        let _ = taskbar_item.set_checked(on);
                    }
                    "autostart" => {
                        let manager = app.autolaunch();
                        let on = !manager.is_enabled().unwrap_or(false);
                        if on {
                            let _ = manager.enable();
                            quote_login_entry(&app.package_info().name); // as `enable_login_entry`
                            std::thread::spawn(ensure_login_task);
                        } else {
                            let _ = manager.disable();
                            std::thread::spawn(remove_login_task);
                        }
                        if let Some(store) = app.try_state::<Arc<server::Store>>() {
                            store.set_setting(AUTOSTART_SETTING, serde_json::Value::Bool(on));
                        }
                        wallpaper::log(if on { "Start with Windows: on (tray)" } else { "Start with Windows: off (tray)" });
                    }
                    "quit" => {
                        wallpaper::log("quit from the tray");
                        if let Some(store) = app.try_state::<Arc<server::Store>>() {
                            store.flush();
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .build(app)?;

            // Started by Windows, nobody is waiting for a window: a failure
            // just waits for the next try (see below).
            if wallpaper_on && !start_wallpaper(app.handle()) && !started_quietly() {
                show_main(app.handle());
            }
            // Started by a click on a reminder (MyRoom was not running): open where it points.
            if let Some(route) = std::env::args().find_map(|arg| reminders::link_path(&arg)) {
                open_main(app.handle(), Some(&route));
            }

            // Every 5 s: monitors come and go (docks, projectors) — keep the
            // menu honest and re-home the layers when the set changes; the
            // wallpaper may ask to be put up again (it logs why: see
            // wallpaper::reattach_due); and a wallpaper that is wanted but
            // not up is tried again.
            let handle = app.handle().clone();
            let submenu = monitors.clone();
            std::thread::spawn(move || {
                let mut seen = monitor_signature(&handle);
                let mut pending = None;
                loop {
                    std::thread::sleep(Duration::from_secs(5));
                    let now = monitor_signature(&handle);
                    // Not on the lock screen: displays power down and up there.
                    let monitors_changed = if wallpaper::session_locked() {
                        pending = None;
                        false
                    } else {
                        signature_settled(&seen, &now, &mut pending)
                    };
                    // Monitors in passing are not built on: a re-attach or a
                    // retry waits until they settle (or come back) — a room
                    // put up while the list was briefly empty would have no
                    // layers, and nothing would ever notice.
                    let settled = monitors_changed || now == seen;
                    if monitors_changed {
                        wallpaper::log("monitors changed - re-homing the wallpaper");
                        seen = now;
                    }
                    let down = wallpaper_wanted(&handle) && !wallpaper::is_running();
                    let reattach = settled && !down && wallpaper::reattach_due();
                    // Tried once its time has come (layers that would not
                    // build back off) and the desktop has a layer to draw
                    // in: finding one can take a second, not the main
                    // thread's to spend.
                    let retry = settled
                        && down
                        && attach_retry_due(Instant::now())
                        && match wallpaper::desktop_ready() {
                            Ok(()) => true,
                            Err(error) => {
                                attach_failed(&error);
                                false
                            }
                        };
                    if !monitors_changed && !reattach && !retry {
                        continue;
                    }
                    let (handle_inner, submenu) = (handle.clone(), submenu.clone());
                    let _ = handle.run_on_main_thread(move || {
                        if monitors_changed || reattach {
                            let chosen =
                                handle_inner.try_state::<Arc<server::Store>>().and_then(|store| chosen_monitors(&store));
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
                        }
                        if wallpaper::is_running() {
                            if monitors_changed || reattach {
                                // Straight back up: no static wallpaper in between...
                                wallpaper::detach_to_reattach();
                                if !start_wallpaper(&handle_inner) {
                                    // ...unless it can't be: then the picture
                                    // goes back while the next tries come,
                                    // rather than a WorkerW left showing the
                                    // room's last frame, or nothing.
                                    wallpaper::restore_static_wallpaper();
                                }
                            }
                        } else if retry && wallpaper_wanted(&handle_inner) {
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
            tauri::RunEvent::ExitRequested { code: Some(code), .. } => {
                wallpaper::log(&format!("exit requested (code {code})"));
            }
            tauri::RunEvent::Exit => {
                // A quit, a Windows shutdown or sign-out — the last line a clean exit leaves.
                wallpaper::log("exiting");
                wallpaper::detach();
                if let Some(store) = app.try_state::<Arc<server::Store>>() {
                    store.flush();
                }
            }
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn signature(monitors: &[&str]) -> Vec<String> {
        monitors.iter().map(|monitor| monitor.to_string()).collect()
    }

    #[test]
    fn monitors_count_as_changed_once_the_change_holds() {
        let seen = signature(&["DISPLAY1@0,0 2880x1800 ×2"]);
        let docked = signature(&["DISPLAY1@0,0 2880x1800 ×2", "DISPLAY2@2880,0 1920x1080 ×1"]);
        let mut pending = None;
        assert!(!signature_settled(&seen, &seen, &mut pending));
        assert!(!signature_settled(&seen, &docked, &mut pending), "one poll is a display waking up");
        assert!(signature_settled(&seen, &docked, &mut pending), "two in a row is a change");
        // A moment with no monitors at all, then back: nothing happened.
        let mut pending = None;
        assert!(!signature_settled(&seen, &[], &mut pending));
        assert!(!signature_settled(&seen, &seen, &mut pending));
        assert!(pending.is_none());
        // Passing through two shapes never settles on either.
        assert!(!signature_settled(&seen, &[], &mut pending));
        assert!(!signature_settled(&seen, &docked, &mut pending));
        assert!(signature_settled(&seen, &docked, &mut pending));
    }

    const fn secs(seconds: u64) -> Duration {
        Duration::from_secs(seconds)
    }

    /// When a failure at `at` (a layer one, or not) is said: how long down, how long to the next try.
    fn noted(retry: &mut Option<AttachRetry>, at: Instant, layer: bool) -> Option<(u64, u64)> {
        note_attach_failure(retry, at, layer).map(|note| (note.down.as_secs(), note.next_in.as_secs()))
    }

    #[test]
    fn a_failing_attach_is_logged_first_and_then_once_a_minute() {
        let start = Instant::now();
        let mut retry = None;
        assert_eq!(noted(&mut retry, start, false), Some((0, 0)));
        assert_eq!(noted(&mut retry, start + secs(5), false), None);
        assert_eq!(noted(&mut retry, start + secs(55), false), None);
        assert_eq!(noted(&mut retry, start + secs(60), false), Some((60, 0)));
        assert_eq!(noted(&mut retry, start + secs(65), false), None);
        assert_eq!(noted(&mut retry, start + secs(125), false), Some((125, 0)));
        assert!(retry.as_ref().is_some_and(|retry| retry.next_try <= start + secs(125)), "no WorkerW: the next 5-s poll");
    }

    #[test]
    fn layers_that_will_not_build_are_tried_ever_less_often() {
        let start = Instant::now();
        let mut retry = None;
        assert_eq!(noted(&mut retry, start, true), Some((0, 10)));
        let next_try = |retry: &Option<AttachRetry>| retry.as_ref().map_or(start, |retry| retry.next_try);
        let waits: Vec<u64> = (0..8)
            .map(|_| {
                let at = next_try(&retry);
                note_attach_failure(&mut retry, at, true);
                next_try(&retry).duration_since(at).as_secs()
            })
            .collect();
        assert_eq!(waits, [20, 40, 80, 160, 320, 600, 600, 600]);
        // A missing WorkerW in between does not start the backoff over.
        let at = next_try(&retry);
        note_attach_failure(&mut retry, at, false);
        assert_eq!(next_try(&retry), at);
        assert_eq!(noted(&mut retry, at + secs(600), true).map(|(_, next_in)| next_in), Some(600));
    }

    #[test]
    fn startup_approved_says_off_with_an_odd_first_byte() {
        assert!(approved_says_off(&[0x03, 0, 0, 0, 0x8a, 0x1f, 0, 0, 0, 0, 0, 0]));
        assert!(approved_says_off(&[0x07, 0, 0, 0]));
        assert!(!approved_says_off(&[0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
        assert!(!approved_says_off(&[0x06, 0, 0, 0]));
        assert!(!approved_says_off(&[]));
    }

    #[test]
    fn the_login_entry_is_logged_as_windows_has_it() {
        let text = r#""C:\MyRoom\myroom-desktop.exe" --autostart"#;
        let mut stored: Vec<u8> = text.encode_utf16().chain([0]).flat_map(u16::to_le_bytes).collect();
        stored.extend([0, 0]); // RegGetValue may hand back more than one NUL
        assert_eq!(utf16_text(&stored), text);
        let entry = LoginEntry { run: Some(text.into()), approved: Some(vec![0x03, 0, 0, 0, 0xab]) };
        assert_eq!(entry.describe(), format!("run={text} approved=03000000ab"));
        assert!(entry.switched_off());
        let none = LoginEntry { run: None, approved: None };
        assert_eq!(none.describe(), "run=none approved=none");
        assert!(!none.switched_off());
    }

    #[test]
    fn the_sign_in_task_starts_this_copy_quietly_for_this_user_and_never_stops_it() {
        let xml = login_task_xml(r"C:\Users\A&B\AppData\Local\MyRoom\myroom-desktop.exe", r"LAPTOP\abody");
        assert!(xml.contains(r"<Command>C:\Users\A&amp;B\AppData\Local\MyRoom\myroom-desktop.exe</Command>"), "{xml}");
        assert!(xml.contains("<Arguments>--autostart</Arguments>"));
        assert!(xml.contains(r"<UserId>LAPTOP\abody</UserId>"));
        assert!(xml.contains("<LogonType>InteractiveToken</LogonType>"));
        assert!(xml.contains("<DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>"));
        assert!(xml.contains("<ExecutionTimeLimit>PT0S</ExecutionTimeLimit>"));
        assert!(xml.contains("<Priority>5</Priority>"));
    }
}
