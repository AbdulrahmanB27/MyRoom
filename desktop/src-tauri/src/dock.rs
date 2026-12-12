//! The dock over your windows: a shortcut that works anywhere in Windows
//! brings MyRoom's dock up in front of whatever is open — the modules, and
//! a line to jot something down in — and the same shortcut, Esc or a click
//! beside it puts it away again, back in the window it was called from.
//!
//! The dock is a see-through window over the part of the screen the
//! taskbar leaves, on the monitor the pointer is on, showing the same web
//! build at `?dock` (src/app/shells/DockShell.tsx). Made when first wanted
//! and kept for a while after it was last put away (`KEPT`): it shares the
//! wallpaper's browser process, and the second time it is there at once.
//! The page says `{ myroom: 'away' }` through the desktop-host binding when
//! it is done.
//!
//! The shortcut is this PC's own (companion.json), set in Settings → App:
//! `GET` and `POST /api/dock`, for this PC's own pages only (server.rs).

use std::{
    mem, ptr,
    sync::{
        atomic::{AtomicIsize, AtomicU32, Ordering},
        Arc, Condvar, Mutex,
    },
    thread,
    time::{Duration, Instant},
};

use serde_json::{json, Value};
use tauri::{
    webview::PageLoadEvent, AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};
use webview2_com::{
    take_pwstr, DevToolsProtocolEventReceivedEventHandler,
    Microsoft::Web::WebView2::Win32::COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC,
};
use windows_core::{HSTRING, PWSTR};
use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT},
    Graphics::Gdi::{GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTOPRIMARY},
    System::Threading::GetCurrentThreadId,
    UI::{
        Input::KeyboardAndMouse::{
            RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT,
        },
        WindowsAndMessaging::{
            GetCursorPos, GetForegroundWindow, GetMessageW, GetWindow, IsIconic, IsWindow, PeekMessageW,
            PostThreadMessageW, SetForegroundWindow, GW_OWNER, MSG, PM_NOREMOVE, WM_APP, WM_HOTKEY,
        },
    },
};

use crate::{
    server::Store,
    wallpaper::{binding_payload, log, protocol, relay, HOST_BINDING},
};

const LABEL: &str = "dock";
/// companion.json key: `{ on, keys }`.
const SETTING: &str = "dockShortcut";
/// Not one another app is known to want: Windows, PowerToys, Claude and
/// ChatGPT are all on some combination of Space.
const DEFAULT_KEYS: &str = "Ctrl+Alt+M";
/// The window is kept this long after it was put away.
const KEPT: Duration = Duration::from_secs(600);
/// A window that lost the keyboard is given this long to have it back
/// (focus passes through other windows on its way into the page).
const FOCUS_SETTLES: Duration = Duration::from_millis(150);

/// The window that was in front when the dock came up.
static CAME_FROM: AtomicIsize = AtomicIsize::new(0);
/// When the dock was last put away; `None` while it is up or was never made.
static PUT_AWAY: Mutex<Option<Instant>> = Mutex::new(None);

// ---- the shortcut -----------------------------------------------------------

/// The thread Windows posts the shortcut to (0 until it runs).
static LISTENER: AtomicU32 = AtomicU32::new(0);
/// Posted to it: the shortcut was changed.
const CHANGED: u32 = WM_APP + 1;
const HOTKEY_ID: i32 = 1;

/// What became of the last try to register the shortcut: how many there
/// have been, and whether another app holds it.
#[derive(Clone, Copy, Default)]
struct Registered {
    tries: u32,
    taken: bool,
}
static REGISTERED: Mutex<Registered> = Mutex::new(Registered { tries: 0, taken: false });
static REGISTERED_NEWS: Condvar = Condvar::new();

#[derive(Clone, Debug, PartialEq, Eq)]
struct Shortcut {
    on: bool,
    keys: String,
}

fn shortcut(store: &Store) -> Shortcut {
    let kept = store.setting(SETTING);
    let kept = kept.as_ref();
    let keys = kept.and_then(|kept| kept.get("keys")).and_then(Value::as_str).filter(|keys| parse(keys).is_some());
    Shortcut {
        on: kept.and_then(|kept| kept.get("on")).and_then(Value::as_bool).unwrap_or(true),
        keys: keys.unwrap_or(DEFAULT_KEYS).to_string(),
    }
}

const VK_F12: u32 = 0x7B;
/// F13–F24: on few keyboards, and typed with by no app.
const SPARE_KEYS: std::ops::RangeInclusive<u32> = 0x7C..=0x87;

/// `Ctrl+Alt+M` as Windows wants it: the modifiers, and the key's code.
/// `None` for anything that is not a shortcut of its own — the same rules
/// as Settings' (src/features/settings/hotkey.ts): two of Ctrl, Alt and
/// Shift with one more key, since one alone is some app's (Ctrl+F is
/// every app's Find, Alt+F4 closes windows), or F13–F24. Never the Windows
/// key, whose shortcuts Windows keeps for itself, nor F12, kept for
/// debuggers (RegisterHotKey's documentation) — kept keys of that kind,
/// from before these rules, go back to the default.
fn parse(keys: &str) -> Option<(u32, u32)> {
    let mut modifiers = 0;
    let mut key = None;
    for part in keys.split('+').map(str::trim) {
        match part.to_ascii_lowercase().as_str() {
            "ctrl" => modifiers |= MOD_CONTROL,
            "alt" => modifiers |= MOD_ALT,
            "shift" => modifiers |= MOD_SHIFT,
            name if key.is_none() => key = Some(key_code(name)?),
            _ => return None,
        }
    }
    let key = key?;
    let held = [MOD_CONTROL, MOD_ALT, MOD_SHIFT].iter().filter(|&&modifier| modifiers & modifier != 0).count();
    (key != VK_F12 && (held >= 2 || SPARE_KEYS.contains(&key))).then_some((modifiers, key))
}

fn key_code(name: &str) -> Option<u32> {
    let mut characters = name.chars();
    if let (Some(only), None) = (characters.next(), characters.next()) {
        // Letters and digits are their own codes; the rest are the US layout's.
        return match only {
            'a'..='z' => Some(only.to_ascii_uppercase() as u32),
            '0'..='9' => Some(only as u32),
            ';' => Some(0xBA),
            '=' => Some(0xBB),
            ',' => Some(0xBC),
            '-' => Some(0xBD),
            '.' => Some(0xBE),
            '/' => Some(0xBF),
            '`' => Some(0xC0),
            '[' => Some(0xDB),
            '\\' => Some(0xDC),
            ']' => Some(0xDD),
            '\'' => Some(0xDE),
            _ => None,
        };
    }
    if name == "space" {
        return Some(0x20);
    }
    let number: u32 = name.strip_prefix('f')?.parse().ok()?;
    (1..=24).contains(&number).then(|| 0x70 + number - 1)
}

/// Listen for the shortcut, from a thread of its own: Windows posts it to
/// the thread that registered it, and the main one has its own loop.
pub fn start(app: AppHandle, store: Arc<Store>) {
    let watched = app.clone();
    let _ = thread::Builder::new().name("dock shortcut".into()).spawn(move || unsafe {
        let mut message: MSG = mem::zeroed();
        // A thread has no queue to post to until it has looked in it.
        PeekMessageW(&mut message, ptr::null_mut(), 0, 0, PM_NOREMOVE);
        LISTENER.store(GetCurrentThreadId(), Ordering::SeqCst);
        register(&store);
        while GetMessageW(&mut message, ptr::null_mut(), 0, 0) > 0 {
            match message.message {
                WM_HOTKEY => {
                    let here = app.clone();
                    let _ = app.run_on_main_thread(move || toggle(&here));
                }
                CHANGED => register(&store),
                _ => {}
            }
        }
    });
    thread::spawn(move || loop {
        thread::sleep(Duration::from_secs(60));
        if PUT_AWAY.lock().is_ok_and(|away| away.is_some_and(|since| since.elapsed() >= KEPT)) {
            let here = watched.clone();
            let _ = watched.run_on_main_thread(move || forget(&here));
        }
    });
}

unsafe fn register(store: &Store) {
    UnregisterHotKey(ptr::null_mut(), HOTKEY_ID);
    let wanted = shortcut(store);
    let mut taken = false;
    if wanted.on {
        if let Some((modifiers, key)) = parse(&wanted.keys) {
            taken = RegisterHotKey(ptr::null_mut(), HOTKEY_ID, modifiers | MOD_NOREPEAT, key) == 0;
            let what = if taken { "is another app's: the dock has no shortcut" } else { "brings up the dock" };
            log(&format!("{} {what}", wanted.keys));
        }
    }
    if let Ok(mut registered) = REGISTERED.lock() {
        *registered = Registered { tries: registered.tries + 1, taken };
    }
    REGISTERED_NEWS.notify_all();
}

// ---- Settings ---------------------------------------------------------------

/// `GET /api/dock`: the shortcut, and whether another app has it.
pub fn state(store: &Store) -> Value {
    let Shortcut { on, keys } = shortcut(store);
    let taken = REGISTERED.lock().map(|registered| registered.taken).unwrap_or(false);
    json!({ "supported": true, "on": on, "keys": keys, "taken": taken })
}

/// `POST /api/dock` `{ on?, keys? }`: keep it, and listen for it from now
/// on. New keys another app has already are not kept: the ones before stay,
/// and the answer names the refused ones (`refused`).
pub fn set(store: &Store, body: Option<&Value>) -> Result<Value, String> {
    let body = body.ok_or("nothing to change")?;
    let before = shortcut(store);
    let mut next = before.clone();
    if let Some(on) = body.get("on") {
        next.on = on.as_bool().ok_or("on is true or false")?;
    }
    if let Some(keys) = body.get("keys") {
        let keys = keys.as_str().filter(|keys| parse(keys).is_some());
        next.keys = keys.ok_or("A shortcut needs two of Ctrl, Alt and Shift and one more key, or F13–F24.")?.to_string();
    }
    keep(store, &next);
    if listen_again() && next.on && next.keys != before.keys {
        keep(store, &before);
        listen_again();
        let mut answer = state(store);
        answer["refused"] = json!(next.keys);
        return Ok(answer);
    }
    Ok(state(store))
}

fn keep(store: &Store, shortcut: &Shortcut) {
    store.set_setting(SETTING, json!({ "on": shortcut.on, "keys": shortcut.keys }));
}

/// Have the listener register the kept shortcut again, and say once it has
/// tried whether another app holds those keys.
fn listen_again() -> bool {
    let listener = LISTENER.load(Ordering::SeqCst);
    if listener != 0 {
        if let Ok(registered) = REGISTERED.lock() {
            let tried = registered.tries;
            unsafe { PostThreadMessageW(listener, CHANGED, 0, 0) };
            let _ = REGISTERED_NEWS.wait_timeout_while(registered, Duration::from_secs(2), |now| now.tries == tried);
        }
    }
    REGISTERED.lock().map(|registered| registered.taken).unwrap_or(false)
}

// ---- the window -------------------------------------------------------------

/// Bring the dock up, or put it away. On the main thread.
pub fn toggle(app: &AppHandle) {
    match app.get_webview_window(LABEL).filter(|window| window.is_visible().unwrap_or(false)) {
        Some(_) => put_away(app),
        None => bring_up(app),
    }
}

fn bring_up(app: &AppHandle) {
    CAME_FROM.store(unsafe { GetForegroundWindow() } as isize, Ordering::SeqCst);
    let window = match app.get_webview_window(LABEL).map_or_else(|| make(app), Ok) {
        Ok(window) => window,
        Err(error) => return log(&format!("dock: {error}")),
    };
    if let Ok(mut away) = PUT_AWAY.lock() {
        *away = None;
    }
    // The place first, then the size: on the way to a screen of another
    // scale Windows resizes the window itself.
    let area = unsafe { area_under_pointer() };
    let _ = window.set_position(PhysicalPosition::new(area.left, area.top));
    let _ = window.set_size(PhysicalSize::new((area.right - area.left) as u32, (area.bottom - area.top) as u32));
    let _ = window.show();
    if let Ok(hwnd) = window.hwnd() {
        unsafe { SetForegroundWindow(hwnd.0 as HWND) };
    }
    take_keyboard(&window, true);
    let _ = window.eval("window.dispatchEvent(new CustomEvent('myroom-dock'))");
}

/// The keyboard into the page, which may be told it is out of sight (it
/// stops its timers) or back.
fn take_keyboard(window: &WebviewWindow, showing: bool) {
    let _ = window.with_webview(move |webview| unsafe {
        let controller = webview.controller();
        let _ = controller.SetIsVisible(showing);
        if showing {
            let _ = controller.MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        }
    });
}

/// Put the dock away, the window it was called from back in front — unless
/// another one was gone to since.
fn put_away(app: &AppHandle) {
    let Some(window) = app.get_webview_window(LABEL) else { return };
    if !window.is_visible().unwrap_or(false) {
        return;
    }
    let from = CAME_FROM.load(Ordering::SeqCst) as HWND;
    unsafe {
        if in_front(&window) && IsWindow(from) != 0 && IsIconic(from) == 0 {
            SetForegroundWindow(from);
        }
    }
    let _ = window.hide();
    take_keyboard(&window, false);
    if let Ok(mut away) = PUT_AWAY.lock() {
        *away = Some(Instant::now());
    }
}

/// Put away for long enough: take the window down.
fn forget(app: &AppHandle) {
    let Some(window) = app.get_webview_window(LABEL) else { return };
    if !window.is_visible().unwrap_or(false) {
        let _ = window.destroy();
        if let Ok(mut away) = PUT_AWAY.lock() {
            *away = None;
        }
    }
}

/// Whether the dock, or a window of its own (a file picker), is the one in use.
unsafe fn in_front(window: &WebviewWindow) -> bool {
    let Ok(hwnd) = window.hwnd() else { return false };
    let front = GetForegroundWindow();
    front == hwnd.0 as HWND || GetWindow(front, GW_OWNER) == hwnd.0 as HWND
}

/// The part of the pointer's monitor the taskbar and other bars leave.
unsafe fn area_under_pointer() -> RECT {
    let mut point: POINT = mem::zeroed();
    GetCursorPos(&mut point);
    let mut info: MONITORINFO = mem::zeroed();
    info.cbSize = mem::size_of::<MONITORINFO>() as u32;
    GetMonitorInfoW(MonitorFromPoint(point, MONITOR_DEFAULTTOPRIMARY), &mut info);
    info.rcWork
}

fn make(app: &AppHandle) -> Result<WebviewWindow, String> {
    let url = format!("{}/?dock#/room", crate::APP_URL).parse().map_err(|error| format!("{error}"))?;
    let window = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url))
        .title("MyRoom dock")
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .always_on_top(true)
        .visible(false)
        .additional_browser_args(&crate::browser_args())
        .on_page_load(|window, payload| {
            if payload.event() == PageLoadEvent::Finished {
                relay(move || protocol(&window, "Runtime.addBinding", json!({ "name": HOST_BINDING })));
            }
        })
        .build()
        .map_err(|error| error.to_string())?;
    let handle = app.clone();
    window.on_window_event(move |event| match event {
        // Another window was gone to: the dock was in the way.
        WindowEvent::Focused(false) => {
            let app = handle.clone();
            thread::spawn(move || {
                thread::sleep(FOCUS_SETTLES);
                let here = app.clone();
                let _ = app.run_on_main_thread(move || {
                    if here.get_webview_window(LABEL).is_some_and(|window| !unsafe { in_front(&window) }) {
                        put_away(&here);
                    }
                });
            });
        }
        // Alt+F4 puts it away like Esc does.
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            put_away(&handle);
        }
        _ => {}
    });
    listen(&window);
    Ok(window)
}

/// Hear the page: `{ myroom: 'away' }`, it is done.
fn listen(window: &WebviewWindow) {
    let app = window.app_handle().clone();
    let _ = window.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let heard = DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut event = PWSTR::null();
            args.ParameterObjectAsJson(&mut event)?;
            if binding_payload(&take_pwstr(event)).is_some_and(|said| says_away(&said)) {
                let app = app.clone();
                relay(move || {
                    let here = app.clone();
                    let _ = app.run_on_main_thread(move || put_away(&here));
                });
            }
            Ok(())
        }));
        let mut token = 0i64;
        let receiver = core.GetDevToolsProtocolEventReceiver(&HSTRING::from("Runtime.bindingCalled"));
        if let Err(error) = receiver.and_then(|receiver| receiver.add_DevToolsProtocolEventReceived(&heard, &mut token)) {
            log(&format!("dock: cannot hear its page: {error}"));
        }
    });
}

fn says_away(said: &str) -> bool {
    serde_json::from_str::<Value>(said).is_ok_and(|said| said["myroom"] == "away")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_shortcut_is_read_into_windows_own_codes() {
        assert_eq!(parse("Ctrl+Alt+M"), Some((MOD_CONTROL | MOD_ALT, 'M' as u32)));
        assert_eq!(parse("ctrl+shift+space"), Some((MOD_CONTROL | MOD_SHIFT, 0x20)));
        assert_eq!(parse("Alt+Shift+`"), Some((MOD_ALT | MOD_SHIFT, 0xC0)));
        assert_eq!(parse("Ctrl+Alt+Shift+7"), Some((MOD_CONTROL | MOD_ALT | MOD_SHIFT, 0x37)));
        assert_eq!(parse("Ctrl+Shift+F9"), Some((MOD_CONTROL | MOD_SHIFT, 0x78)));
        assert_eq!(parse("F13"), Some((0, 0x7C)));
        assert_eq!(parse("Ctrl+F24"), Some((MOD_CONTROL, 0x87)));
        assert!(parse(DEFAULT_KEYS).is_some());
    }

    #[test]
    fn a_key_every_app_types_with_is_no_shortcut() {
        for keys in ["M", "Shift+M", "Space", "Ctrl+Alt", "", "Ctrl+Nonsense", "Ctrl+A+B", "F25"] {
            assert_eq!(parse(keys), None, "{keys}");
        }
    }

    #[test]
    fn keys_windows_or_the_apps_use_are_no_shortcut() {
        // One modifier is some app's; the Windows key and F12 are Windows' own.
        for keys in ["Ctrl+F", "Alt+F4", "Alt+Space", "Ctrl+`", "F9", "Win+X", "Win+Shift+Space", "Ctrl+Alt+F12", "F12"] {
            assert_eq!(parse(keys), None, "{keys}");
        }
    }

    #[test]
    fn only_the_page_saying_it_is_done_puts_the_dock_away() {
        assert!(says_away(r#"{"myroom":"away"}"#));
        assert!(!says_away(r#"{"myroom":"look"}"#));
        assert!(!says_away("away"));
    }
}
