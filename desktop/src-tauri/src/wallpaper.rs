//! Live-wallpaper mode: the room rendered behind the desktop icons, the
//! way Wallpaper Engine and Lively do it on Windows.
//!
//! Explorer's desktop is `Progman` → `SHELLDLL_DefView` → `SysListView32`
//! (the icons). Asking Progman for a second `WorkerW` (message 0x052C)
//! makes it create one *behind* the icon view; our windows become
//! children of that layer, one per monitor, so the icons draw on top of
//! the room. Because the icon view sits over them, real mouse input never
//! reaches the layers — a low-level mouse hook forwards pointer events
//! that land on bare desktop (not on an icon), and a keyboard hook
//! forwards keystrokes while the room has the keyboard, so text fields
//! and shortcuts on the wallpaper work — the thing Wallpaper Engine
//! refuses.
//!
//! The room has the keyboard the way a clicked app does: from a left
//! click on it until a press anywhere else (an icon, another window, a
//! right or middle click) or another window comes to the front. The
//! desktop being "in front" includes nothing being in front at all — a
//! click on the room leaves Windows with no foreground window. While the
//! room has the keyboard and Explorer's desktop really is in front, its
//! keys are kept from Explorer (a letter would otherwise select an icon by
//! name, and Enter open it), except what belongs to Windows: modifier and
//! lock keys, Win and Alt chords, Ctrl+Esc, Print Screen, F13–F24, and the
//! media, volume and browser keys, which the page is not even sent. With
//! nothing in front — the usual case right after a click on the room — no
//! window would get the key anyway, so it goes on: other apps' global
//! hotkeys keep working. But keys with nowhere to go never reach a
//! low-level hook at all, so on the click's release the desktop is handed
//! the foreground (`desktop_takes_keyboard`) and typing reaches the room. A key's verdict is decided when it goes down and repeated
//! for its auto-repeats and its key-up, so Windows never sees a key go
//! down and not come up. See `keep_from_explorer` and `forward_key`.
//!
//! Every layer is reached the same way, whether the icons are shown or
//! hidden: through the hooks. Raising the layer above Explorer's icon
//! host instead — so that Windows delivers input to it directly — does
//! not work: WebView2 drops real mouse input once its window is parented
//! into the desktop, even when that window is in the foreground and the
//! page has focus (nothing arrives, not so much as a `mousemove`).
//!
//! One thing a hook cannot see: precision-touchpad scrolling. Windows
//! does not inject those gestures into the input stream — it hands the
//! window under the pointer a synthesised wheel message. So each layer
//! also gets a *catcher*: an empty, fully transparent window of our own
//! above the icon view, whose window procedure we control (and which,
//! not being WebView2, keeps what it is sent). It answers `WM_NCHITTEST`
//! with "not here" whenever a mouse button is down or the pointer is
//! over an icon, so clicks, drags, the desktop menu and the icons
//! themselves carry on exactly as before — the catcher only ever takes
//! the wheel.
//!
//! Power: like Wallpaper Engine, the room pauses when nobody can see it —
//! a fullscreen app or a maximized window over that monitor, the lock
//! screen. The page is frozen in place: its script parked at a debugger
//! breakpoint and its animations stopped, the last frame stays, so it is
//! back the instant it is uncovered. Opting in (tray → Performance), a
//! cover of minutes goes on to hide the controller and suspend the page
//! (no rendering at all, memory trimmed, a repaint on waking). On battery
//! the weather and glows stop. Tray → Performance sets the policy.
//!
//! Forwarding goes through WebView2's DevTools protocol
//! (`Input.dispatchMouseEvent` / `Input.dispatchKeyEvent`, the same calls
//! Puppeteer drives a page with): Chromium ignores window messages it did
//! not read from the input queue itself, but protocol input is fully
//! trusted — hover, focus, and typed characters all behave as if the
//! pointer and keyboard were really there. It never reaches WebView2's
//! browser shortcuts, though (F5, Ctrl+R and Ctrl+F were tried): a room
//! cannot be reloaded or searched from the keyboard, so nothing needs
//! switching off.

use std::{
    ffi::c_void,
    fs::OpenOptions,
    io::Write,
    mem,
    ptr,
    sync::{
        atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant},
};

use serde_json::json;
use tauri::{webview::PageLoadEvent, AppHandle, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use webview2_com::{
    CallDevToolsProtocolMethodCompletedHandler, Microsoft::Web::WebView2::Win32::ICoreWebView2_3, TrySuspendCompletedHandler,
};
use windows_core::{Interface, HSTRING};
use windows_sys::Win32::{
    Foundation::{CloseHandle, HANDLE, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
    Graphics::{
        Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED},
        Gdi::{
            EnumDisplayDevicesW, GetMonitorInfoW, GetStockObject, MonitorFromWindow, ScreenToClient, BLACK_BRUSH,
            DISPLAY_DEVICEW, MONITORINFO, MONITOR_DEFAULTTONEAREST,
        },
    },
    System::{
        Diagnostics::Debug::WriteProcessMemory,
        LibraryLoader::GetModuleHandleW,
        Memory::{VirtualAllocEx, VirtualFreeEx, MEM_COMMIT, MEM_RELEASE, MEM_RESERVE, PAGE_READWRITE},
        Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
        StationsAndDesktops::{CloseDesktop, OpenInputDesktop, DESKTOP_READOBJECTS},
        Threading::{GetCurrentThreadId, OpenProcess, PROCESS_VM_OPERATION, PROCESS_VM_READ, PROCESS_VM_WRITE},
    },
    UI::{
        Input::KeyboardAndMouse::{GetAsyncKeyState, GetKeyState, ToUnicode},
        WindowsAndMessaging::{
            CallNextHookEx, CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, EnumWindows,
            FindWindowExW, FindWindowW, GetAncestor, GetClassNameW, GetForegroundWindow, GetMessageW, GetParent,
            GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindow,
            IsWindowVisible, IsZoomed, LoadCursorW, PostMessageW, PostThreadMessageW, RegisterClassW,
            SendMessageTimeoutW, SetCursor, SetForegroundWindow, SetLayeredWindowAttributes, SetParent, SetWindowPos,
            SetWindowsHookExW, ShowWindow, SystemParametersInfoW,
            TranslateMessage, UnhookWindowsHookEx, WindowFromPoint, GA_ROOT, GWL_EXSTYLE, GW_HWNDNEXT,
            IDC_ARROW, KBDLLHOOKSTRUCT, LWA_ALPHA, MSG, MSLLHOOKSTRUCT, SMTO_ABORTIFHUNG, SMTO_NORMAL, SPIF_SENDCHANGE,
            SPI_GETDESKWALLPAPER, SPI_SETDESKWALLPAPER, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
            SWP_SHOWWINDOW, SW_HIDE, SW_SHOWNOACTIVATE, WH_KEYBOARD_LL, WH_MOUSE_LL, WNDCLASSW, WS_EX_LAYERED, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_POPUP,
        },
    },
};

/// Undocumented but stable since Windows 7: makes Progman spawn a WorkerW behind the icons.
const PROGMAN_SPAWN_WORKERW: u32 = 0x052C;
const LVM_HITTEST: u32 = 0x1000 + 18;
const WM_KEYDOWN: u32 = 0x0100;
const WM_KEYUP: u32 = 0x0101;
const WM_SYSKEYDOWN: u32 = 0x0104;
const WM_SYSKEYUP: u32 = 0x0105;
const WM_MOUSEMOVE: u32 = 0x0200;
const WM_LBUTTONDOWN: u32 = 0x0201;
const WM_LBUTTONUP: u32 = 0x0202;
const WM_RBUTTONDOWN: u32 = 0x0204;
const WM_RBUTTONUP: u32 = 0x0205;
const WM_MBUTTONDOWN: u32 = 0x0207;
const WM_MBUTTONUP: u32 = 0x0208;
const WM_MOUSEWHEEL: u32 = 0x020A;
const WM_MOUSEHWHEEL: u32 = 0x020E;
const WM_SETCURSOR: u32 = 0x0020;
const WM_CONTEXTMENU: u32 = 0x007B;
const WM_NCHITTEST: u32 = 0x0084;
const WM_QUIT: u32 = 0x0012;
/// `WM_NCHITTEST` answers: mine, or "I am not here — keep looking beneath".
const HTTRANSPARENT: LRESULT = -1;
const HTCLIENT: LRESULT = 1;
const VK_LBUTTON: u32 = 0x01;
const VK_RBUTTON: u32 = 0x02;
const VK_MBUTTON: u32 = 0x04;
const VK_BACK: u32 = 0x08;
const VK_TAB: u32 = 0x09;
const VK_RETURN: u32 = 0x0D;
const VK_SHIFT: u32 = 0x10;
const VK_CONTROL: u32 = 0x11;
const VK_MENU: u32 = 0x12;
const VK_PAUSE: u32 = 0x13;
const VK_CAPITAL: u32 = 0x14;
const VK_NUMLOCK: u32 = 0x90;
const VK_SCROLL: u32 = 0x91;
const VK_ESCAPE: u32 = 0x1B;
const VK_SPACE: u32 = 0x20;
const VK_PRIOR: u32 = 0x21;
const VK_NEXT: u32 = 0x22;
const VK_END: u32 = 0x23;
const VK_HOME: u32 = 0x24;
const VK_LEFT: u32 = 0x25;
const VK_UP: u32 = 0x26;
const VK_RIGHT: u32 = 0x27;
const VK_DOWN: u32 = 0x28;
const VK_SNAPSHOT: u32 = 0x2C;
const VK_INSERT: u32 = 0x2D;
const VK_DELETE: u32 = 0x2E;
const VK_LWIN: u32 = 0x5B;
const VK_RWIN: u32 = 0x5C;
const VK_APPS: u32 = 0x5D;
const VK_SLEEP: u32 = 0x5F;
const VK_F1: u32 = 0x70;
/// F13–F24: no keyboard on a desk has them; macro pads and push-to-talk do.
const VK_F13: u32 = 0x7C;
const VK_F24: u32 = 0x87;
const VK_LSHIFT: u32 = 0xA0;
const VK_RSHIFT: u32 = 0xA1;
const VK_LCONTROL: u32 = 0xA2;
const VK_RCONTROL: u32 = 0xA3;
const VK_LMENU: u32 = 0xA4;
const VK_RMENU: u32 = 0xA5;
/// Browser, volume, media and app-launch keys: `VK_BROWSER_BACK` to `VK_LAUNCH_APP2`.
const VK_BROWSER_BACK: u32 = 0xA6;
const VK_LAUNCH_APP2: u32 = 0xB7;
/// `ToUnicode` flag: translate without touching the keyboard's dead-key state.
const TOUNICODE_NO_STATE_CHANGE: u32 = 0x4;
/// Explorer gets this long to answer an icon hit-test before the hook moves on.
const HIT_TEST_TIMEOUT_MS: u32 = 50;
/// DevTools-protocol modifier bits.
const MOD_ALT: u32 = 1;
const MOD_CTRL: u32 = 2;
const MOD_META: u32 = 4;
const MOD_SHIFT: u32 = 8;
/// Pointer moves faster than the page needs; one forwarded move per frame is plenty.
const MOVE_INTERVAL: Duration = Duration::from_millis(8);
/// Two presses this close (in time and pixels) make a double-click.
const DOUBLE_CLICK: Duration = Duration::from_millis(500);
const DOUBLE_CLICK_SLOP: i32 = 6;
/// How often to check that Explorer (and with it the layer we live in) is still there.
const WATCHDOG: Duration = Duration::from_secs(3);
/// How often to look at what covers each monitor, the lock screen and the power source.
const POWER_CHECK: Duration = Duration::from_secs(1);
/// Covered this long, a frozen page is suspended outright (hidden, memory
/// trimmed) — only with `PowerPolicy::unload_when_covered`.
const DEEP_SUSPEND_AFTER: Duration = Duration::from_secs(300);
/// How often an uncovered room is asked whether it is still there.
const HEARTBEAT_EVERY: Duration = Duration::from_secs(5);
/// Quiet this long and it is woken; still quiet this long and it is reloaded.
const QUIET_BEFORE_WAKE: Duration = Duration::from_secs(12);
const QUIET_BEFORE_RELOAD: Duration = Duration::from_secs(30);

/// MYROOM_DEEP_AFTER_SECS overrides the deep-suspend delay — a diagnostic,
/// like MYROOM_DEVTOOLS_PORT, for watching the whole pause cycle quickly.
fn deep_suspend_after() -> Duration {
    std::env::var("MYROOM_DEEP_AFTER_SECS").ok().and_then(|v| v.parse().ok()).map(Duration::from_secs).unwrap_or(DEEP_SUSPEND_AFTER)
}

/// What the user chose under tray → Performance (companion.json `wallpaperPower`).
#[derive(Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(default)]
pub struct PowerPolicy {
    /// Pause a monitor's room while a fullscreen app is in front on it.
    pub pause_fullscreen: bool,
    /// Pause a monitor's room while a maximized window covers it.
    pub pause_maximized: bool,
    /// Drop weather and glow animations while on battery.
    pub battery_reduces_motion: bool,
    /// Covered for `DEEP_SUSPEND_AFTER`, unload the page too (its memory
    /// goes; the room repaints from scratch when uncovered). Off unless
    /// asked for: the point of a pause is that the room is still there.
    pub unload_when_covered: bool,
}

impl Default for PowerPolicy {
    fn default() -> Self {
        PowerPolicy { pause_fullscreen: true, pause_maximized: true, battery_reduces_motion: true, unload_when_covered: false }
    }
}

/// What, if anything, hides a monitor's wallpaper.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Cover {
    None,
    Maximized,
    Fullscreen,
}

/// The app has no console, so the wallpaper machinery keeps a short diary
/// in `%APPDATA%\MyRoom\desktop.log` — the first place to look when the
/// room doesn't show up behind the icons.
pub fn log(message: &str) {
    use windows_sys::Win32::System::SystemInformation::GetLocalTime;
    if let Ok(appdata) = std::env::var("APPDATA") {
        let path = std::path::Path::new(&appdata).join("MyRoom").join("desktop.log");
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
            // The time of day: which click came before which key is most of a diagnosis.
            let now = unsafe {
                let mut now = mem::zeroed();
                GetLocalTime(&mut now);
                now
            };
            let _ = writeln!(
                file,
                "[wallpaper] {:02}:{:02}:{:02}.{:03} {message}",
                now.wHour, now.wMinute, now.wSecond, now.wMilliseconds
            );
        }
    }
}

/// `LVHITTESTINFO`, laid out for the desktop's list view (in Explorer's process).
#[repr(C)]
struct HitTest {
    pt: POINT,
    flags: u32,
    item: i32,
    sub_item: i32,
    group: i32,
}

/// One monitor's wallpaper window.
struct Layer {
    window: WebviewWindow,
    /// The Tauri window, now a child of the WorkerW layer.
    hwnd: isize,
    /// Screen rectangle (physical pixels) this layer covers.
    rect: RECT,
    /// The part of it not under the taskbar or app bars.
    work: RECT,
    /// Physical pixels per CSS pixel on this monitor.
    scale: f64,
    /// Frozen because nobody can see it (see `Cover`, the lock screen), since when,
    /// and whether it has gone on to the deep suspend.
    paused: bool,
    paused_since: Option<Instant>,
    deep: bool,
}

/// Explorer's process, opened once so icon hit-tests don't reopen it per mouse move.
struct Explorer {
    pid: u32,
    process: HANDLE,
    /// A `HitTest` buffer inside Explorer's address space.
    buffer: *mut c_void,
}

impl Drop for Explorer {
    fn drop(&mut self) {
        unsafe {
            VirtualFreeEx(self.process, self.buffer, 0, MEM_RELEASE);
            CloseHandle(self.process);
        }
    }
}

struct State {
    worker: isize,
    layers: Vec<Layer>,
    /// The last icon hit-test: where, when, and what it said.
    icon_probe: Option<(POINT, Instant, bool)>,
    policy: PowerPolicy,
    generation: u32,
    /// The layer the last left press went to; keystrokes go there.
    key_layer: usize,
    last_move: Option<Instant>,
    /// Last press, for double-click counting: when, where, and how many so far.
    last_press: Option<(Instant, POINT, u32)>,
    explorer: Option<Explorer>,
}

// The hook callbacks are plain C functions, so the state they need is global.
// They only `try_lock`: a busy lock (attach/detach in progress) means "skip".
static STATE: Mutex<Option<State>> = Mutex::new(None);
/// Whether the room has the keyboard: a left press went to a page, and no
/// press elsewhere or other window in front has taken it away since. While
/// it has, keystrokes go to that page and are kept from Explorer (see
/// `keep_from_explorer`) — a focused app's keys are its own, and a letter
/// reaching the icon view would select an icon by name, Enter open it.
static ROOM_HAS_KEYS: AtomicBool = AtomicBool::new(false);
/// Which virtual keys are down, as the hook saw them: a key-down for a key
/// already down is the keyboard's auto-repeat.
static KEYS_DOWN: [AtomicU64; 4] = [AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0)];
/// Which held keys were kept from Explorer at their key-down: the key-up
/// and the auto-repeats get the same verdict. Deciding each event alone
/// would swallow the D of Win+D on its way up (Win already let go) after
/// its way down reached Windows — and leave D held down there.
static KEYS_KEPT: [AtomicU64; 4] = [AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0)];
/// Caps Lock, tracked from the hook: this thread never receives key
/// messages while the desktop is foreground, so its own view of the
/// toggle (`GetKeyState`) goes stale. Seeded at attach, flipped on every
/// press of the key.
static CAPS_LOCK: AtomicBool = AtomicBool::new(false);
static CAPS_KEY_DOWN: AtomicBool = AtomicBool::new(false);
/// Reduced motion currently in force (battery); re-applied on every page load.
static REDUCED: AtomicBool = AtomicBool::new(false);
/// Input diagnostics in desktop.log, on when MYROOM_DEVTOOLS_PORT is set.
static DEBUG_INPUT: AtomicBool = AtomicBool::new(false);
/// A monitor changed shape (resolution, DPI, position) under a layer; the
/// app re-attaches when it sees this.
pub static NEEDS_REATTACH: AtomicBool = AtomicBool::new(false);
/// Each attach is a generation: window labels carry it (a re-attach right
/// after a detach must not reuse labels of windows still being torn down),
/// and the helper threads of an older generation stop themselves.
static GENERATION: AtomicU32 = AtomicU32::new(0);

/// Class of the transparent scroll catchers (see the module docs).
const CATCHER_CLASS: &str = "MyRoomWheelCatcher";
/// A wheel the hook saw this recently came from a real mouse and is
/// already on its way to the page; the catcher lets that one go by.
const HOOK_WHEEL_ECHO: Duration = Duration::from_millis(150);
/// An icon hit-test is a cross-process call; a hover holds still long
/// enough that repeating it for every pixel of a drift is waste.
const ICON_PROBE_REUSE: Duration = Duration::from_millis(120);
static LAST_HOOK_WHEEL: Mutex<Option<Instant>> = Mutex::new(None);
/// Which buttons are down, as the hook saw them. The catcher cannot ask
/// the system this: the hook runs while the press is still being routed,
/// and `GetAsyncKeyState` does not know about it yet when the hit-test
/// arrives — the catcher would answer "I am here" and swallow the click.
static BUTTONS: AtomicU32 = AtomicU32::new(0);
/// What each layer's page last said about itself. A room can go dark
/// without anyone asking it to — a lost graphics surface, a renderer that
/// stopped, a page left hidden by something outside this module — and the
/// picture that stays on screen looks exactly like a frozen one. Asking
/// is the only way to tell the difference.
#[derive(Clone, Copy)]
struct Heartbeat {
    /// When the page last answered, and what it said about being visible.
    answered: Instant,
    visible: bool,
    /// When it was last asked, and how far recovery has gone (0 none, 1
    /// woken, 2 reloaded).
    asked: Option<Instant>,
    recovery: u8,
}

static HEARTBEATS: Mutex<Vec<Heartbeat>> = Mutex::new(Vec::new());

/// The catcher windows, and the thread whose message loop owns them.
static CATCHERS: Mutex<Vec<isize>> = Mutex::new(Vec::new());
static CATCHER_THREAD: AtomicU32 = AtomicU32::new(0);
/// The attach a catcher thread belongs to, so one that was still starting
/// up when the wallpaper came down finds out and closes itself.
static CATCHER_GEN: AtomicU32 = AtomicU32::new(u32::MAX);

unsafe impl Send for State {}

pub fn is_running() -> bool {
    STATE.lock().map(|state| state.is_some()).unwrap_or(false)
}

/// Change the power policy of a running wallpaper (persisting it is the caller's job).
pub fn set_policy(policy: PowerPolicy) {
    if let Ok(mut guard) = STATE.lock() {
        if let Some(state) = guard.as_mut() {
            state.policy = policy;
        }
    }
}

/// Put the room behind the desktop icons of the chosen monitors —
/// `None` means all of them; a list names them by `Monitor::name`, so
/// the rest can stay with Wallpaper Engine or a plain picture.
pub fn attach(app: &AppHandle, chosen: Option<&[String]>, policy: PowerPolicy) -> Result<(), String> {
    if is_running() {
        return Ok(());
    }
    let worker = unsafe { find_worker_w() }.ok_or("could not find the desktop's WorkerW layer")?;
    let monitors = app.available_monitors().map_err(|error| error.to_string())?;
    let wanted = |monitor: &tauri::Monitor| match chosen {
        None => true,
        Some(names) => monitor.name().is_some_and(|name| monitor_chosen(names, name)),
    };
    let monitors: Vec<_> = monitors.into_iter().filter(wanted).collect();
    log(&format!("attaching {} monitor(s) to WorkerW {worker:#x}", monitors.len()));
    let generation = GENERATION.fetch_add(1, Ordering::SeqCst);
    let mut layers = Vec::new();
    for (index, monitor) in monitors.iter().enumerate() {
        let position = *monitor.position();
        let size = *monitor.size();
        let work = monitor.work_area();
        let scale = monitor.scale_factor();
        // Strips covered by the taskbar and app bars on each edge, in CSS
        // pixels, so the app letterboxes into the visible band the way the
        // Wallpaper Engine inset properties do.
        let monitor_rect = RECT {
            left: position.x,
            top: position.y,
            right: position.x + size.width as i32,
            bottom: position.y + size.height as i32,
        };
        let work_rect = RECT {
            left: work.position.x,
            top: work.position.y,
            right: work.position.x + work.size.width as i32,
            bottom: work.position.y + work.size.height as i32,
        };
        let insets = insets_push(&monitor_rect, &work_rect, scale);

        let label = format!("wallpaper-{generation}-{index}");
        let url = format!("{}/#/room", crate::APP_URL).parse::<tauri::Url>().map_err(|error| error.to_string())?;
        let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(url))
            .title("MyRoom wallpaper")
            .decorations(false)
            .shadow(false)
            .skip_taskbar(true)
            .focused(false)
            .resizable(false)
            .visible(false)
            // Whatever the page hasn't painted yet is dark, not white.
            .background_color(tauri::window::Color(24, 20, 15, 255))
            .additional_browser_args(&crate::browser_args())
            .on_page_load(move |window, payload| {
                if payload.event() == PageLoadEvent::Finished {
                    let _ = window.eval(&insets);
                    // Battery state is pushed on change; a page that (re)loads
                    // afterwards must still hear it.
                    let _ = window.eval(&performance_push(REDUCED.load(Ordering::SeqCst)));
                    // The browser's own context menu has no place on a desktop;
                    // right-clicks go to Explorer's menu instead (see forward_mouse).
                    let _ = window.eval("document.addEventListener('contextmenu', (event) => event.preventDefault(), true)");
                }
            })
            .build()
            .map_err(|error| error.to_string())?;
        let hwnd = window.hwnd().map_err(|error| error.to_string())?.0 as isize;
        unsafe {
            SetParent(hwnd as HWND, worker as HWND);
            place(hwnd, worker, position.x, position.y, size.width as i32, size.height as i32);
        }
        log(&format!(
            "{label} ({}): window {hwnd:#x} at ({},{}) {}x{} insets {}/{}/{}/{}",
            monitor.name().map(String::as_str).unwrap_or("?"),
            position.x,
            position.y,
            size.width,
            size.height,
            work_rect.top - monitor_rect.top,
            monitor_rect.right - work_rect.right,
            monitor_rect.bottom - work_rect.bottom,
            work_rect.left - monitor_rect.left
        ));
        layers.push(Layer {
            window,
            hwnd,
            rect: monitor_rect,
            work: work_rect,
            scale,
            paused: false,
            paused_since: None,
            deep: false,
        });
    }
    let catcher_rects: Vec<RECT> = layers.iter().map(|layer| layer.rect).collect();
    *HEARTBEATS.lock().unwrap() =
        vec![Heartbeat { answered: Instant::now(), visible: true, asked: None, recovery: 0 }; layers.len()];
    // No monitor chosen is a valid choice: wallpaper mode stays on, idle,
    // and picks up again the moment a monitor is ticked or plugged in.

    CAPS_LOCK.store(unsafe { GetKeyState(VK_CAPITAL as i32) } & 1 != 0, Ordering::SeqCst);
    DEBUG_INPUT.store(std::env::var_os("MYROOM_DEVTOOLS_PORT").is_some(), Ordering::SeqCst);
    *STATE.lock().unwrap() = Some(State {
        worker,
        layers,
        icon_probe: None,
        policy,
        generation,
        key_layer: 0,
        last_move: None,
        last_press: None,
        explorer: None,
    });

    CATCHER_GEN.store(generation, Ordering::SeqCst);
    start_catchers(catcher_rects, generation);

    // Pause what nobody can see; quiet the room on battery. Threads of an
    // earlier attach notice the generation moved on and stop.
    thread::spawn(move || loop {
        thread::sleep(POWER_CHECK);
        let Ok(mut guard) = STATE.lock() else { return };
        let Some(state) = guard.as_mut().filter(|state| state.generation == generation) else { return };
        let locked = unsafe { session_locked() };
        if locked {
            // The hook sees nothing on the lock screen, so a key let go
            // there (the L of Win+L) would count as still held.
            forget_keys_down();
        }
        let mut beats = HEARTBEATS.lock().ok();
        for (index, layer) in state.layers.iter_mut().enumerate() {
            // Bars come and go (a dock that isn't running yet, an auto-hide
            // taskbar): keep the insets true to the current work area.
            if let Some((rect, work)) = unsafe { monitor_of(layer.hwnd) } {
                if rect.left != layer.rect.left || rect.top != layer.rect.top || rect.right != layer.rect.right || rect.bottom != layer.rect.bottom {
                    NEEDS_REATTACH.store(true, Ordering::SeqCst);
                } else if work.left != layer.work.left || work.top != layer.work.top || work.right != layer.work.right || work.bottom != layer.work.bottom {
                    layer.work = work;
                    let _ = layer.window.eval(&insets_push(&rect, &work, layer.scale));
                    log(&format!("{}: insets now {}/{}/{}/{}", layer.window.label(), work.top - rect.top, rect.right - work.right, rect.bottom - work.bottom, work.left - rect.left));
                }
            }
            let cover = if locked { Cover::Fullscreen } else { unsafe { cover_of(&layer.rect, &layer.work, layer.hwnd) } };
            let pause = match cover {
                Cover::Fullscreen => locked || state.policy.pause_fullscreen,
                Cover::Maximized => state.policy.pause_maximized,
                Cover::None => false,
            };
            if pause != layer.paused {
                layer.paused = pause;
                layer.paused_since = pause.then(Instant::now);
                log(&format!("{}: {}", layer.window.label(), if pause { format!("frozen ({cover:?}{})", if locked { ", locked" } else { "" }) } else { "resumed".into() }));
                if pause {
                    set_frozen(&layer.window, true);
                } else {
                    // Wake in the reverse order: resumed and visible first,
                    // then its animations set going again.
                    if layer.deep {
                        layer.deep = false;
                        set_suspended(&layer.window, false);
                    }
                    set_frozen(&layer.window, false);
                }
            } else if pause && !layer.deep && state.policy.unload_when_covered && layer.paused_since.is_some_and(|since| since.elapsed() >= deep_suspend_after()) {
                layer.deep = true;
                log(&format!("{}: suspended (covered for {} s)", layer.window.label(), deep_suspend_after().as_secs()));
                set_suspended(&layer.window, true);
            }
            if let Some(beat) = beats.as_mut().and_then(|beats| beats.get_mut(index)) {
                if pause {
                    // A paused page cannot answer; its clock starts on waking.
                    beat.answered = Instant::now();
                    beat.asked = None;
                } else {
                    watch_alive(index, layer, beat);
                }
            }
        }
        drop(beats);
        // Explorer raises its icon view from time to time; a catcher under
        // it would stop seeing the scrolls it exists for.
        unsafe { raise_catchers() };
        let reduced = state.policy.battery_reduces_motion && unsafe { on_battery() };
        if reduced != REDUCED.swap(reduced, Ordering::SeqCst) {
            log(&format!("motion: {}", if reduced { "reduced (battery)" } else { "full" }));
            for layer in &state.layers {
                let _ = layer.window.eval(&performance_push(reduced));
            }
        }
    });

    // Explorer restarts (crash, "Restart Explorer") take the WorkerW with
    // them; re-home the layers in the fresh one.
    let handle = app.clone();
    thread::spawn(move || loop {
        thread::sleep(WATCHDOG);
        let Ok(mut guard) = STATE.lock() else { return };
        let Some(state) = guard.as_mut().filter(|state| state.generation == generation) else { return };
        if unsafe { IsWindow(state.worker as HWND) } != 0 {
            continue;
        }
        let Some(worker) = (unsafe { find_worker_w() }) else { continue };
        state.worker = worker;
        for layer in &mut state.layers {
            let (hwnd, rect) = (layer.hwnd, layer.rect);
            let _ = handle.run_on_main_thread(move || unsafe {
                // Hidden while it moves: a window between parents flashes at
                // its own coordinates over the desktop otherwise.
                ShowWindow(hwnd as HWND, SW_HIDE);
                SetParent(hwnd as HWND, worker as HWND);
                place(hwnd, worker, rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
            });
        }
    });
    Ok(())
}

/// Take the room off the desktop and let the static wallpaper show again.
pub fn detach() {
    CATCHER_GEN.store(u32::MAX, Ordering::SeqCst);
    stop_catchers();
    let Some(state) = STATE.lock().ok().and_then(|mut guard| guard.take()) else { return };
    for layer in &state.layers {
        let _ = layer.window.destroy();
    }
    ROOM_HAS_KEYS.store(false, Ordering::SeqCst);
    // The WorkerW we drew in stays; re-applying the wallpaper repaints it.
    unsafe {
        let mut path = [0u16; 260];
        SystemParametersInfoW(SPI_GETDESKWALLPAPER, path.len() as u32, path.as_mut_ptr() as *mut c_void, 0);
        SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, path.as_mut_ptr() as *mut c_void, SPIF_SENDCHANGE);
    }
}

/// The input thread: it owns the low-level hooks and the catcher windows,
/// and does nothing else.
///
/// Both have to be here rather than on Tauri's thread. A low-level hook is
/// called on the thread that installed it, and Windows quietly stops
/// calling one whose thread does not answer within `LowLevelHooksTimeout`
/// — on the main thread, between WebView2's work and the protocol calls
/// the hooks themselves make, the keyboard hook stopped being called at
/// all (the mouse hook, cheaper per event, kept going, so clicking the
/// room worked while typing into it did nothing). A thread whose only job
/// is to answer the system keeps both alive. The catcher windows belong
/// to the thread that creates them, and want the same promptness.
fn start_catchers(rects: Vec<RECT>, generation: u32) {
    thread::spawn(move || unsafe {
        let module = GetModuleHandleW(ptr::null());
        let mouse_hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), module, 0);
        let key_hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(key_proc), module, 0);
        log(&format!("hooks: mouse {mouse_hook:?} keyboard {key_hook:?}"));
        let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
        if progman.is_null() {
            log("no Progman: touchpad scrolling stays with Explorer");
        }
        let instance = module;
        let class = wide(CATCHER_CLASS);
        let mut template: WNDCLASSW = mem::zeroed();
        template.lpfnWndProc = Some(catcher_proc);
        template.hInstance = instance;
        template.lpszClassName = class.as_ptr();
        // Painted black, then composited at 1/255: what shows is the room.
        template.hbrBackground = GetStockObject(BLACK_BRUSH) as _;
        RegisterClassW(&template); // already registered on a re-attach: fine

        let mut created = Vec::new();
        for rect in rects.iter().filter(|_| !progman.is_null()) {
            let hwnd = CreateWindowExW(
                // Activatable on purpose: a no-activate window swallows the
                // activation a click on the desktop would have carried, and
                // the keyboard hook gives the room its keys only while no
                // other app is in front. This window's root *is* the desktop.
                WS_EX_LAYERED | WS_EX_TOOLWINDOW,
                class.as_ptr(),
                ptr::null(),
                WS_POPUP,
                rect.left,
                rect.top,
                rect.right - rect.left,
                rect.bottom - rect.top,
                ptr::null_mut(),
                ptr::null_mut(),
                instance,
                ptr::null(),
            );
            if hwnd.is_null() {
                continue;
            }
            // As close to invisible as a window may be and still be there:
            // at alpha 0 Windows hit-tests straight through a layered window,
            // and the catcher would never be asked about anything.
            SetLayeredWindowAttributes(hwnd, 0, 1, LWA_ALPHA);
            SetParent(hwnd, progman);
            place(hwnd as isize, progman as isize, rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
            ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            SetWindowPos(hwnd, ptr::null_mut(), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            created.push(hwnd as isize);
        }
        log(&format!("{} scroll catcher(s) over the icon view", created.len()));
        *CATCHERS.lock().unwrap() = created.clone();
        CATCHER_THREAD.store(GetCurrentThreadId(), Ordering::SeqCst);

        // Detaching while this thread was still starting up would have had
        // no one to tell; the generation says whether that happened.
        if CATCHER_GEN.load(Ordering::SeqCst) == generation {
            let mut message: MSG = mem::zeroed();
            while GetMessageW(&mut message, ptr::null_mut(), 0, 0) > 0 {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }

        for hwnd in created {
            DestroyWindow(hwnd as HWND);
        }
        UnhookWindowsHookEx(mouse_hook);
        UnhookWindowsHookEx(key_hook);
        CATCHERS.lock().unwrap().clear();
        CATCHER_THREAD.store(0, Ordering::SeqCst);
    });
}

/// Ask the catcher thread to close its windows and finish.
fn stop_catchers() {
    let thread = CATCHER_THREAD.swap(0, Ordering::SeqCst);
    if thread != 0 {
        unsafe { PostThreadMessageW(thread, WM_QUIT, 0, 0) };
    }
}

/// Back to the top of Progman's children — above `SHELLDLL_DefView`.
unsafe fn raise_catchers() {
    let Ok(catchers) = CATCHERS.try_lock() else { return };
    for &hwnd in catchers.iter() {
        SetWindowPos(hwnd as HWND, ptr::null_mut(), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        // Re-stated every tick: a catcher that lost its alpha would be a
        // black sheet over the room, which is exactly what it must never be.
        SetLayeredWindowAttributes(hwnd as HWND, 0, 1, LWA_ALPHA);
    }
}

/// Screen coordinates out of a message's `lParam`.
fn point_of(lparam: LPARAM) -> POINT {
    POINT { x: (lparam & 0xFFFF) as u16 as i16 as i32, y: ((lparam >> 16) & 0xFFFF) as u16 as i16 as i32 }
}

unsafe extern "system" fn catcher_proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    match msg {
        // The whole point: present for a scroll, absent for everything else.
        WM_NCHITTEST => {
            if catcher_wants(point_of(lparam)) {
                HTCLIENT
            } else {
                HTTRANSPARENT
            }
        }
        WM_MOUSEWHEEL | WM_MOUSEHWHEEL => {
            let delta = ((wparam >> 16) & 0xFFFF) as u16 as i16;
            catcher_wheel(point_of(lparam), delta, msg == WM_MOUSEHWHEEL);
            0
        }
        // Windows routes a press to whatever the pointer was last hit-tested
        // over, which is sometimes this window however promptly it says "not
        // here" — the hit-test for the press can be the one from the last
        // move. The click itself is not lost (the hook forwards every click
        // to the page), but nothing takes the front from the app that had
        // it, and the keyboard hook leaves the keys with whatever is in
        // front. So hand the desktop the focus the click would have given it.
        WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN => {
            desktop_takes_focus(msg == WM_RBUTTONDOWN, point_of(lparam));
            0
        }
        WM_SETCURSOR => {
            SetCursor(LoadCursorW(ptr::null_mut(), IDC_ARROW));
            1
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

/// Give Explorer's desktop the focus and, for a right-click, its menu —
/// what the press would have done had it been routed there.
unsafe fn desktop_takes_focus(menu: bool, pt: POINT) {
    let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
    if progman.is_null() {
        return;
    }
    SetForegroundWindow(progman);
    if menu {
        let def_view = FindWindowExW(progman, ptr::null_mut(), wide("SHELLDLL_DefView").as_ptr(), ptr::null());
        if !def_view.is_null() {
            let packed = (((pt.y as i16 as u16 as u32) << 16) | (pt.x as i16 as u16 as u32)) as LPARAM;
            PostMessageW(def_view, WM_CONTEXTMENU, def_view as WPARAM, packed);
        }
    }
    if DEBUG_INPUT.load(Ordering::SeqCst) {
        log(&format!("catcher took a press at ({},{}); desktop given the focus", pt.x, pt.y));
    }
}

/// Whether the catcher should take the point at all. It steps aside for
/// anything held down (clicks belong to Explorer and to the hook that
/// forwards them), for an icon, and for a room nobody can see.
unsafe fn catcher_wants(pt: POINT) -> bool {
    if BUTTONS.load(Ordering::SeqCst) != 0 {
        return false;
    }
    let Ok(mut guard) = STATE.try_lock() else { return false };
    let Some(state) = guard.as_mut() else { return false };
    let Some(index) = state.layers.iter().position(|layer| contains(&layer.rect, pt)) else { return false };
    !state.layers[index].paused && !state.over_icon(pt)
}

/// A scroll the hook never saw: a touchpad gesture. Replay it into the
/// layer under the pointer, exactly as the hook replays a mouse wheel.
unsafe fn catcher_wheel(pt: POINT, delta: i16, horizontal: bool) {
    if LAST_HOOK_WHEEL.lock().ok().and_then(|last| *last).is_some_and(|last| last.elapsed() < HOOK_WHEEL_ECHO) {
        return; // a real mouse wheel; the hook has it
    }
    let Ok(mut guard) = STATE.try_lock() else { return };
    let Some(state) = guard.as_mut() else { return };
    let Some(index) = state.layers.iter().position(|layer| contains(&layer.rect, pt)) else { return };
    if state.layers[index].paused {
        return;
    }
    let layer = &state.layers[index];
    let (dx, dy) = if horizontal { (delta as f64, 0.0) } else { (0.0, -(delta as f64)) };
    if DEBUG_INPUT.load(Ordering::SeqCst) {
        log(&format!("touchpad scroll {dx},{dy} at ({},{})", pt.x, pt.y));
    }
    protocol(
        &layer.window,
        "Input.dispatchMouseEvent",
        json!({
            "type": "mouseWheel",
            "x": (pt.x - layer.rect.left) as f64 / layer.scale,
            "y": (pt.y - layer.rect.top) as f64 / layer.scale,
            "button": "none",
            "buttons": 0,
            "clickCount": 0,
            "modifiers": modifiers(),
            "deltaX": dx,
            "deltaY": dy,
        }),
    );
}

/// `EnumDisplayDevices` flag: give the monitor's interface name, which
/// carries its hardware id.
const EDD_GET_DEVICE_INTERFACE_NAME: u32 = 0x1;

/// A monitor's identity, as opposed to its position in Windows' current
/// numbering. `\\.\DISPLAY2` is a slot: turn a monitor off and on and the
/// slots are handed out again, so a remembered `DISPLAY2` can come back
/// as the other screen — the wallpaper appearing on the wrong monitor.
/// The device id (`\\?\DISPLAY#DEL41A8#5&...`) belongs to the panel.
pub fn monitor_id(device: &str) -> Option<String> {
    unsafe {
        let name = wide(device);
        let mut display: DISPLAY_DEVICEW = mem::zeroed();
        display.cb = mem::size_of::<DISPLAY_DEVICEW>() as u32;
        if EnumDisplayDevicesW(name.as_ptr(), 0, &mut display, EDD_GET_DEVICE_INTERFACE_NAME) == 0 {
            return None;
        }
        let end = display.DeviceID.iter().position(|&c| c == 0).unwrap_or(display.DeviceID.len());
        let id = String::from_utf16_lossy(&display.DeviceID[..end]);
        (!id.is_empty()).then_some(id)
    }
}

/// How a monitor is written down: its identity when Windows offers one,
/// otherwise the slot name (which is all older versions saved).
pub fn monitor_key(device: &str) -> String {
    monitor_id(device).unwrap_or_else(|| device.to_string())
}

/// Whether a remembered list names this monitor — by identity, or by the
/// slot name that a list written before identities would hold.
pub fn monitor_chosen(list: &[String], device: &str) -> bool {
    let id = monitor_id(device);
    list.iter().any(|item| item == device || Some(item.as_str()) == id.as_deref())
}

/// The monitor a layer lives on: its full rectangle and its work area.
unsafe fn monitor_of(hwnd: isize) -> Option<(RECT, RECT)> {
    let monitor = MonitorFromWindow(hwnd as HWND, MONITOR_DEFAULTTONEAREST);
    if monitor.is_null() {
        return None;
    }
    let mut info: MONITORINFO = mem::zeroed();
    info.cbSize = mem::size_of::<MONITORINFO>() as u32;
    (GetMonitorInfoW(monitor, &mut info) != 0).then_some((info.rcMonitor, info.rcWork))
}

/// The page-side inset push (the Wallpaper Engine property bridge), in CSS pixels.
fn insets_push(rect: &RECT, work: &RECT, scale: f64) -> String {
    let css = |pixels: i32| (pixels as f64 / scale).round().max(0.0);
    format!(
        "window.wallpaperPropertyListener && window.wallpaperPropertyListener.applyUserProperties({{ insettop: {{ value: {} }}, insetright: {{ value: {} }}, insetbottom: {{ value: {} }}, insetleft: {{ value: {} }} }})",
        css(work.top - rect.top),
        css(rect.right - work.right),
        css(rect.bottom - work.bottom),
        css(work.left - rect.left)
    )
}

/// Size and position a layer inside the WorkerW (child coordinates are relative to its client area).
unsafe fn place(hwnd: isize, worker: isize, x: i32, y: i32, width: i32, height: i32) {
    let mut origin = POINT { x, y };
    ScreenToClient(worker as HWND, &mut origin);
    SetWindowPos(hwnd as HWND, ptr::null_mut(), origin.x, origin.y, width, height, SWP_NOACTIVATE | SWP_NOZORDER | SWP_SHOWWINDOW);
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

fn class_name(hwnd: HWND) -> String {
    let mut buffer = [0u16; 64];
    let length = unsafe { GetClassNameW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32) } as usize;
    String::from_utf16_lossy(&buffer[..length])
}

/// The WorkerW that sits behind the desktop icons, spawning it if needed.
unsafe fn find_worker_w() -> Option<isize> {
    let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
    if progman.is_null() {
        log("no Progman window - is Explorer running?");
        return None;
    }
    SendMessageTimeoutW(progman, PROGMAN_SPAWN_WORKERW, 0xD, 0x1, SMTO_NORMAL, 1000, ptr::null_mut());
    // Windows 11 24H2 and later: the new WorkerW is a child of Progman. It
    // shows up a beat after the message returns, so look a few times.
    for _ in 0..20 {
        let child = FindWindowExW(progman, ptr::null_mut(), wide("WorkerW").as_ptr(), ptr::null());
        if !child.is_null() {
            return Some(child as isize);
        }
        thread::sleep(Duration::from_millis(50));
    }
    // Earlier: a top-level WorkerW right behind the one that holds the icon view.
    let mut found: isize = 0;
    unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> i32 {
        let def_view = FindWindowExW(hwnd, ptr::null_mut(), wide("SHELLDLL_DefView").as_ptr(), ptr::null());
        if def_view.is_null() {
            return 1;
        }
        let next = GetWindow(hwnd, GW_HWNDNEXT);
        if !next.is_null() && class_name(next) == "WorkerW" {
            *(lparam as *mut isize) = next as isize;
            return 0;
        }
        1
    }
    EnumWindows(Some(visit), &mut found as *mut isize as LPARAM);
    if found == 0 {
        log("Progman spawned no WorkerW (neither as a child nor behind the icon view)");
    }
    (found != 0).then_some(found)
}

/// The page-side switch for reduced motion (the same bridge Wallpaper Engine's panel uses).
fn performance_push(reduced: bool) -> String {
    format!(
        "window.wallpaperPropertyListener && window.wallpaperPropertyListener.applyUserProperties({{ performance: {{ value: '{}' }} }})",
        if reduced { "reduced" } else { "full" }
    )
}

/// Protocol `buttons` bitmask straight from the system, so a release the
/// hook happened to skip can never leave a phantom drag behind.
fn buttons_held() -> u32 {
    let mut bits = 0;
    if key_held(VK_LBUTTON) {
        bits |= 1;
    }
    if key_held(VK_RBUTTON) {
        bits |= 2;
    }
    if key_held(VK_MBUTTON) {
        bits |= 4;
    }
    bits
}

fn contains(rect: &RECT, pt: POINT) -> bool {
    pt.x >= rect.left && pt.x < rect.right && pt.y >= rect.top && pt.y < rect.bottom
}

fn encloses(outer: &RECT, inner: &RECT) -> bool {
    outer.left <= inner.left && outer.top <= inner.top && outer.right >= inner.right && outer.bottom >= inner.bottom
}

/// Freeze a layer's page in place or thaw it: timers, scripts and every
/// animation stop while the last frame stays on screen, so the room is
/// back the instant it is uncovered.
///
/// The page is parked at a debugger breakpoint, not put through the
/// lifecycle's `frozen` state: that one hides the page as a side effect,
/// and `active` never shows it again — the room stayed a blank window
/// after the first cover. A paused script costs nothing, the compositor
/// keeps the last frame, and `Debugger.disable` lets it run on.
fn set_frozen(window: &WebviewWindow, frozen: bool) {
    protocol_chain(window, if frozen { FREEZE } else { THAW });
}

/// Each of these is refused unless the one before it has landed — a
/// `Debugger.pause` sent alongside its `Debugger.enable` is answered
/// "Debugger agent is not enabled" and the room keeps running while
/// nobody is looking at it. They go one at a time.
type ProtocolStep = (&'static str, &'static str);
const FREEZE: &[ProtocolStep] = &[
    ("Animation.enable", "{}"),
    ("Animation.setPlaybackRate", r#"{"playbackRate":0}"#),
    ("Debugger.enable", "{}"),
    ("Debugger.pause", "{}"),
];
const THAW: &[ProtocolStep] = &[
    // Disabling the debugger is what resumes the page.
    ("Debugger.disable", "{}"),
    ("Animation.setPlaybackRate", r#"{"playbackRate":1}"#),
];

/// Fire protocol calls in order, each from the answer to the one before.
fn protocol_chain(window: &WebviewWindow, steps: &'static [ProtocolStep]) {
    let Some(((method, params), rest)) = steps.split_first() else { return };
    let (method, params) = (*method, *params);
    let follow = window.clone();
    let _ = window.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result, answer| {
            if result.is_err() || answer.contains("\"error\"") {
                log(&format!("{method} failed: {result:?} {answer}"));
            }
            protocol_chain(&follow, rest);
            Ok(())
        }));
        if let Err(error) = core.CallDevToolsProtocolMethod(&HSTRING::from(method), &HSTRING::from(params), &done) {
            log(&format!("{method}: {error}"));
        }
    });
}

/// The deep pause: hidden first, then suspended — WebView2 only suspends
/// an invisible controller, and a suspended page renders nothing and
/// trims its memory. Waking reverses the order (and repaints from scratch,
/// which is why it is opt-in and reserved for long covers). The script
/// must be running for the page to take the suspend, so the breakpoint is
/// lifted first.
fn set_suspended(window: &WebviewWindow, paused: bool) {
    if paused {
        protocol(window, "Debugger.disable", json!({}));
    }
    let page = window.clone();
    let _ = window.with_webview(move |webview| unsafe {
        let controller = webview.controller();
        let Ok(core) = controller.CoreWebView2() else { return };
        let Ok(core3) = core.cast::<ICoreWebView2_3>() else { return };
        if paused {
            let _ = controller.SetIsVisible(false);
            let shown = controller.clone();
            let _ = core3.TrySuspend(&TrySuspendCompletedHandler::create(Box::new(move |result, suspended| {
                // Declined (a navigation or dialog in flight): back to the
                // plain pause rather than a hidden page left running.
                if result.is_err() || !suspended {
                    log(&format!("{}: suspend declined ({result:?}, {suspended}); staying frozen", page.label()));
                    let _ = shown.SetIsVisible(true);
                    set_frozen(&page, true);
                }
                Ok(())
            })));
        } else {
            let _ = core3.Resume();
            let _ = controller.SetIsVisible(true);
        }
    });
}

/// Keep one uncovered layer honest: ask whether it is still there, and if
/// it stops answering, wake it, then reload it. A page that has gone dark
/// answers nothing at all, so silence is the signal; a page that answers
/// "hidden" while nothing covers it is shown again.
fn watch_alive(index: usize, layer: &Layer, beat: &mut Heartbeat) {
    if beat.asked.is_none_or(|asked| asked.elapsed() >= HEARTBEAT_EVERY) {
        beat.asked = Some(Instant::now());
        let _ = layer.window.eval_with_callback("document.visibilityState", move |answer| {
            if let Ok(mut beats) = HEARTBEATS.lock() {
                if let Some(beat) = beats.get_mut(index) {
                    beat.answered = Instant::now();
                    beat.visible = answer.contains("visible");
                    if beat.visible {
                        beat.recovery = 0;
                    }
                }
            }
        });
    }
    let quiet = beat.answered.elapsed();
    if quiet < QUIET_BEFORE_WAKE {
        // It answered recently; the only thing left to put right is a page
        // that is hidden while nothing covers it.
        if !beat.visible && beat.recovery == 0 {
            beat.recovery = 1;
            log(&format!("{}: hidden with nothing over it; showing it again", layer.window.label()));
            set_suspended(&layer.window, false);
            set_frozen(&layer.window, false);
        }
        return;
    }
    match beat.recovery {
        0 => {
            beat.recovery = 1;
            log(&format!("{}: no answer for {} s; waking it", layer.window.label(), quiet.as_secs()));
            set_suspended(&layer.window, false);
            set_frozen(&layer.window, false);
        }
        1 if quiet >= QUIET_BEFORE_RELOAD => {
            beat.recovery = 2;
            log(&format!("{}: still nothing after {} s; reloading the room", layer.window.label(), quiet.as_secs()));
            reload(&layer.window);
        }
        // Reloaded and still silent: try again, but not in a tight loop.
        2 if quiet >= QUIET_BEFORE_RELOAD * 3 => {
            beat.answered = Instant::now();
            beat.recovery = 1;
        }
        _ => {}
    }
}

/// Send a layer's page back to the room, whatever state it got into.
fn reload(window: &WebviewWindow) {
    if let Ok(url) = format!("{}/#/room", crate::APP_URL).parse() {
        let _ = window.navigate(url);
    }
}

/// The lock screen (or another secure desktop) is up: nobody sees the wallpaper.
unsafe fn session_locked() -> bool {
    let desktop = OpenInputDesktop(0, 0, DESKTOP_READOBJECTS);
    if desktop.is_null() {
        return true;
    }
    CloseDesktop(desktop);
    false
}

unsafe fn on_battery() -> bool {
    let mut status: SYSTEM_POWER_STATUS = mem::zeroed();
    GetSystemPowerStatus(&mut status) != 0 && status.ACLineStatus == 0
}

/// What hides this monitor's wallpaper: the foreground window when it
/// fills the whole monitor, or any maximized window on it (a maximized
/// window behind a small dialog still hides the room). Overlays — tool
/// windows, click-through layers, cloaked windows from other virtual
/// desktops — are ignored, and so is the layer itself.
unsafe fn cover_of(monitor: &RECT, work: &RECT, layer: isize) -> Cover {
    struct Scan {
        monitor: RECT,
        work: RECT,
        foreground: HWND,
        layer: isize,
        cover: Cover,
    }
    unsafe fn opaque_app_window(hwnd: HWND, layer: isize) -> bool {
        if hwnd as isize == layer || IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
            return false;
        }
        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        if ex_style & (WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT) != 0 {
            return false;
        }
        let mut cloaked = 0u32;
        if DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED as u32, &mut cloaked as *mut u32 as *mut c_void, 4) == 0 && cloaked != 0 {
            return false;
        }
        !matches!(class_name(hwnd).as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd")
    }
    unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> i32 {
        let scan = &mut *(lparam as *mut Scan);
        if !opaque_app_window(hwnd, scan.layer) {
            return 1;
        }
        let mut rect: RECT = mem::zeroed();
        if GetWindowRect(hwnd, &mut rect) == 0 {
            return 1;
        }
        // A maximized window's frame overhangs the work area by its invisible
        // borders — and on a monitor without a taskbar it fills the monitor,
        // so zoomed is decided first; only a non-maximized foreground window
        // filling the monitor counts as fullscreen.
        if IsZoomed(hwnd) != 0 {
            if encloses(&rect, &scan.work) {
                scan.cover = Cover::Maximized;
            }
            return 1;
        }
        if hwnd == scan.foreground && encloses(&rect, &scan.monitor) {
            scan.cover = Cover::Fullscreen;
            return 0;
        }
        1
    }
    let mut scan = Scan { monitor: *monitor, work: *work, foreground: GetForegroundWindow(), layer, cover: Cover::None };
    EnumWindows(Some(visit), &mut scan as *mut Scan as LPARAM);
    scan.cover
}

/// Fire a DevTools-protocol method at a layer's page. Runs on the webview's
/// thread; the answer is not needed.
fn protocol(window: &WebviewWindow, method: &'static str, params: serde_json::Value) {
    let params = params.to_string();
    let _ = window.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result, answer| {
            if result.is_err() || answer.contains("\"error\"") {
                log(&format!("{method} failed: {result:?} {answer}"));
            }
            Ok(())
        }));
        if let Err(error) = core.CallDevToolsProtocolMethod(&HSTRING::from(method), &HSTRING::from(params), &done) {
            log(&format!("{method}: {error}"));
        }
    });
}

fn key_held(vk: u32) -> bool {
    unsafe { GetAsyncKeyState(vk as i32) as u16 & 0x8000 != 0 }
}

/// AltGr is the right Alt; Windows models it as Ctrl+Alt held together.
/// It types characters (@ € { [ ] } on most non-US layouts), it is not a shortcut.
fn altgr_held() -> bool {
    key_held(VK_RMENU) && key_held(VK_CONTROL)
}

fn modifiers() -> u32 {
    let mut bits = 0;
    let altgr = altgr_held();
    if key_held(VK_MENU) && !altgr {
        bits |= MOD_ALT;
    }
    if key_held(VK_CONTROL) && !altgr {
        bits |= MOD_CTRL;
    }
    if key_held(VK_LWIN) || key_held(VK_RWIN) {
        bits |= MOD_META;
    }
    if key_held(VK_SHIFT) {
        bits |= MOD_SHIFT;
    }
    bits
}

/// The character a key produces under the current layout with Shift, Caps
/// and AltGr applied (plain Ctrl and Alt deliberately left out: shortcuts
/// carry no text). `peek` translates without disturbing a pending dead key.
fn character(vk: u32, scan: u32, peek: bool) -> Option<String> {
    let mut state = [0u8; 256];
    if key_held(VK_SHIFT) {
        state[VK_SHIFT as usize] = 0x80;
    }
    if CAPS_LOCK.load(Ordering::SeqCst) {
        state[VK_CAPITAL as usize] = 0x01;
    }
    if altgr_held() {
        state[VK_CONTROL as usize] = 0x80;
        state[VK_MENU as usize] = 0x80;
    }
    let mut buffer = [0u16; 8];
    let flags = if peek { TOUNICODE_NO_STATE_CHANGE } else { 0 };
    let written = unsafe { ToUnicode(vk, scan, state.as_ptr(), buffer.as_mut_ptr(), buffer.len() as i32, flags) };
    if written <= 0 {
        return None; // nothing, or a dead key waiting for its partner
    }
    let text = String::from_utf16_lossy(&buffer[..written as usize]);
    // Control characters are what Ctrl+letter would produce; not text.
    (!text.chars().any(char::is_control)).then_some(text)
}

/// The DOM `key` value for a virtual key, and the text it types if any.
fn key_name(vk: u32, scan: u32, peek: bool) -> (String, String) {
    match vk {
        VK_RETURN => return ("Enter".into(), "\r".into()),
        VK_SPACE => return (" ".into(), " ".into()),
        _ => {}
    }
    if let Some(named) = named_key(vk) {
        return (named, String::new());
    }
    match character(vk, scan, peek) {
        Some(text) => (text.clone(), text),
        None => ("Dead".into(), String::new()),
    }
}

/// The DOM `key` value of a key that types nothing — none for one that
/// types (or composes) a character, which the keyboard layout decides.
fn named_key(vk: u32) -> Option<String> {
    let named = match vk {
        VK_BACK => "Backspace",
        VK_TAB => "Tab",
        VK_SHIFT | VK_LSHIFT | VK_RSHIFT => "Shift",
        VK_CONTROL | VK_LCONTROL | VK_RCONTROL => "Control",
        VK_MENU | VK_LMENU | VK_RMENU => "Alt",
        VK_PAUSE => "Pause",
        VK_CAPITAL => "CapsLock",
        VK_NUMLOCK => "NumLock",
        VK_SCROLL => "ScrollLock",
        VK_ESCAPE => "Escape",
        VK_PRIOR => "PageUp",
        VK_NEXT => "PageDown",
        VK_END => "End",
        VK_HOME => "Home",
        VK_LEFT => "ArrowLeft",
        VK_UP => "ArrowUp",
        VK_RIGHT => "ArrowRight",
        VK_DOWN => "ArrowDown",
        VK_SNAPSHOT => "PrintScreen",
        VK_INSERT => "Insert",
        VK_DELETE => "Delete",
        VK_LWIN | VK_RWIN => "Meta",
        VK_APPS => "ContextMenu",
        VK_F1..=VK_F24 => return Some(format!("F{}", vk - VK_F1 + 1)),
        _ => return None,
    };
    Some(named.into())
}

impl State {
    /// True when the pointer is over bare desktop. With icons shown that is
    /// the icon list minus the icons themselves; with icons hidden Explorer
    /// hides only the list, and its host `SHELLDLL_DefView` keeps covering
    /// the desktop (still above our layer), so a hit on it counts too.
    unsafe fn over_bare_desktop(&mut self, pt: POINT) -> bool {
        let hit = WindowFromPoint(pt);
        if hit.is_null() {
            return false;
        }
        match class_name(hit).as_str() {
            "SysListView32" => {
                let parent = GetParent(hit);
                !parent.is_null() && class_name(parent) == "SHELLDLL_DefView" && !self.icon_at(hit, pt)
            }
            // A catcher answers the hit-test only where the desktop is bare
            // (see `catcher_wants`), so finding one there says so too.
            "SHELLDLL_DefView" | "WorkerW" | "Progman" | CATCHER_CLASS => true,
            _ => false,
        }
    }

    /// Whether a desktop icon is under the point — false when the icons
    /// are hidden. Answers from the last probe while the pointer has
    /// barely moved: each real one is a call into Explorer.
    unsafe fn over_icon(&mut self, pt: POINT) -> bool {
        if let Some((at, when, hit)) = self.icon_probe {
            if at.x == pt.x && at.y == pt.y && when.elapsed() < ICON_PROBE_REUSE {
                return hit;
            }
        }
        let list_view = Self::icon_list_window();
        let shown = !list_view.is_null() && IsWindowVisible(list_view) != 0;
        let hit = shown && self.icon_at(list_view, pt);
        self.icon_probe = Some((pt, Instant::now(), hit));
        hit
    }

    /// The room loses the keyboard (a press went elsewhere, another window
    /// came to the front): keys go back to Windows, and the page drops its
    /// focus so no field is left looking as if it were still being typed in.
    fn release_keys(&self, why: &str) {
        if ROOM_HAS_KEYS.swap(false, Ordering::SeqCst) {
            if DEBUG_INPUT.load(Ordering::SeqCst) {
                log(&format!("keyboard back to Windows: {why}"));
            }
            if let Some(layer) = self.layers.get(self.key_layer) {
                let _ = layer.window.eval("document.activeElement && document.activeElement.blur()");
            }
        }
    }

    /// Explorer's icon list (`Progman` → `SHELLDLL_DefView` → `SysListView32`),
/// or null while the desktop has no icon view at all.
unsafe fn icon_list_window() -> HWND {
    let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
    if progman.is_null() {
        return ptr::null_mut();
    }
    let def_view = FindWindowExW(progman, ptr::null_mut(), wide("SHELLDLL_DefView").as_ptr(), ptr::null());
    if def_view.is_null() {
        return ptr::null_mut();
    }
    FindWindowExW(def_view, ptr::null_mut(), wide("SysListView32").as_ptr(), ptr::null())
}

/// Ask the desktop list view (cross-process) whether an icon is at the point.
    unsafe fn icon_at(&mut self, list_view: HWND, pt: POINT) -> bool {
        let mut pid = 0u32;
        GetWindowThreadProcessId(list_view, &mut pid);
        if self.explorer.as_ref().map(|explorer| explorer.pid) != Some(pid) {
            self.explorer = None;
            let process = OpenProcess(PROCESS_VM_OPERATION | PROCESS_VM_READ | PROCESS_VM_WRITE, 0, pid);
            if process.is_null() {
                return false;
            }
            let buffer = VirtualAllocEx(process, ptr::null(), mem::size_of::<HitTest>(), MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
            if buffer.is_null() {
                CloseHandle(process);
                return false;
            }
            self.explorer = Some(Explorer { pid, process, buffer });
        }
        let explorer = self.explorer.as_ref().unwrap();
        let mut client = pt;
        ScreenToClient(list_view, &mut client);
        let probe = HitTest { pt: client, flags: 0, item: -1, sub_item: 0, group: 0 };
        WriteProcessMemory(
            explorer.process,
            explorer.buffer,
            &probe as *const HitTest as *const c_void,
            mem::size_of::<HitTest>(),
            ptr::null_mut(),
        );
        // Explorer may be busy (a stalled shell extension, a restart); a hook
        // that waits on it stalls every mouse in the system and gets evicted.
        let mut item: usize = 0;
        let answered = SendMessageTimeoutW(
            list_view,
            LVM_HITTEST,
            0,
            explorer.buffer as LPARAM,
            SMTO_ABORTIFHUNG,
            HIT_TEST_TIMEOUT_MS,
            &mut item,
        );
        answered != 0 && (item as isize) >= 0
    }
}

unsafe extern "system" fn mouse_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        // Before anything that might bail out: the catcher reads this.
        match wparam as u32 {
            WM_LBUTTONDOWN => BUTTONS.fetch_or(1, Ordering::SeqCst),
            WM_LBUTTONUP => BUTTONS.fetch_and(!1, Ordering::SeqCst),
            WM_RBUTTONDOWN => BUTTONS.fetch_or(2, Ordering::SeqCst),
            WM_RBUTTONUP => BUTTONS.fetch_and(!2, Ordering::SeqCst),
            WM_MBUTTONDOWN => BUTTONS.fetch_or(4, Ordering::SeqCst),
            WM_MBUTTONUP => BUTTONS.fetch_and(!4, Ordering::SeqCst),
            _ => 0,
        };
        forward_mouse(wparam as u32, &*(lparam as *const MSLLHOOKSTRUCT));
    }
    CallNextHookEx(ptr::null_mut(), code, wparam, lparam)
}

unsafe fn forward_mouse(msg: u32, info: &MSLLHOOKSTRUCT) {
    let Ok(mut guard) = STATE.try_lock() else {
        // Busy for a moment (the power check): this press reaches no page,
        // so it can't leave the room holding the keyboard — the next Enter
        // may be meant for the icon it landed on.
        if matches!(msg, WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN) {
            ROOM_HAS_KEYS.store(false, Ordering::SeqCst);
        }
        return;
    };
    let Some(state) = guard.as_mut() else { return };
    // Only the left button, moves and the wheel go through: a forwarded
    // right-click would raise the browser's own context menu on top of
    // Explorer's, and the room has no use for either.
    let (kind, button, bit) = match msg {
        WM_MOUSEMOVE => ("mouseMoved", "none", 0),
        WM_LBUTTONDOWN => ("mousePressed", "left", 1),
        WM_LBUTTONUP => ("mouseReleased", "left", 1),
        WM_MOUSEWHEEL | WM_MOUSEHWHEEL => ("mouseWheel", "none", 0),
        WM_RBUTTONDOWN | WM_MBUTTONDOWN => {
            state.release_keys("a right or middle press");
            return;
        }
        _ => return,
    };
    let _ = bit;
    let pt = info.pt;
    let now = Instant::now();
    // Moves are throttled to a frame before the (cross-process) hit-test
    // below, so the hook stays cheap at any polling rate.
    if kind == "mouseMoved" {
        if state.last_move.is_some_and(|last| now.duration_since(last) < MOVE_INTERVAL) {
            return;
        }
        state.last_move = Some(now);
    }
    let over_layer = state.layers.iter().position(|layer| contains(&layer.rect, pt));
    let forwarded = over_layer.is_some() && state.over_bare_desktop(pt);
    if kind == "mouseWheel" {
        // Tells the catcher this one came from a mouse: whatever Windows
        // sends its window for the same scroll is the echo, not a gesture.
        if let Ok(mut last) = LAST_HOOK_WHEEL.lock() {
            *last = Some(now);
        }
    }
    if kind == "mouseWheel" && DEBUG_INPUT.load(Ordering::SeqCst) {
        log(&format!("wheel data={:#x} at ({},{}) forwarded={forwarded}", info.mouseData, pt.x, pt.y));
    }
    if !forwarded {
        // A press on an icon or another window takes the keyboard from the
        // room: the keys that follow are for whatever was clicked.
        if kind == "mousePressed" {
            state.release_keys("a press elsewhere");
        }
        return;
    }
    let index = over_layer.unwrap();
    if state.layers[index].paused {
        // Covered or locked: nothing to see, nothing to forward — and no
        // keyboard for a room nobody can see.
        if kind == "mousePressed" {
            state.release_keys("a press on a paused room");
        }
        return;
    }
    let click_count = match kind {
        "mousePressed" => {
            let count = match state.last_press {
                Some((when, at, count))
                    if now.duration_since(when) < DOUBLE_CLICK
                        && (at.x - pt.x).abs() <= DOUBLE_CLICK_SLOP
                        && (at.y - pt.y).abs() <= DOUBLE_CLICK_SLOP =>
                {
                    count + 1
                }
                _ => 1,
            };
            state.last_press = Some((now, pt, count));
            // The room has the keyboard now, the way a clicked app does —
            // this layer's page, that is: another monitor's lets go of it.
            if state.key_layer != index {
                state.release_keys("a press on another monitor's room");
                state.key_layer = index;
            }
            if !ROOM_HAS_KEYS.swap(true, Ordering::SeqCst) && DEBUG_INPUT.load(Ordering::SeqCst) {
                log(&format!("keyboard to the room ({})", state.layers[index].window.label()));
            }
            count
        }
        "mouseReleased" => state.last_press.map(|(_, _, count)| count).unwrap_or(1),
        _ => 0,
    };
    let layer = &state.layers[index];
    let x = (pt.x - layer.rect.left) as f64 / layer.scale;
    let y = (pt.y - layer.rect.top) as f64 / layer.scale;
    let mut params = json!({
        "type": kind,
        "x": x,
        "y": y,
        "button": button,
        "buttons": buttons_held(),
        "clickCount": click_count,
        "modifiers": modifiers(),
    });
    if kind == "mouseWheel" {
        // Wheel data: signed notches ×120 in the high word; forward = scroll up.
        let delta = (info.mouseData >> 16) as u16 as i16 as f64;
        let (dx, dy) = if msg == WM_MOUSEHWHEEL { (delta, 0.0) } else { (0.0, -delta) };
        params["deltaX"] = json!(dx);
        params["deltaY"] = json!(dy);
    }
    protocol(&layer.window, "Input.dispatchMouseEvent", params);
    if kind == "mouseReleased" && ROOM_HAS_KEYS.load(Ordering::SeqCst) {
        desktop_takes_keyboard();
    }
}

/// After a click on the room Windows usually has no foreground window, and
/// keystrokes with nowhere to go never reach a low-level hook — typing
/// silently did nothing, though the click worked. With nothing in front
/// any process may set the foreground, so hand it to Explorer's desktop:
/// keys then pass through the hook again (and `keep_from_explorer` keeps
/// them off the icons). The press has been processed by the time its
/// release arrives, so this runs on the release.
unsafe fn desktop_takes_keyboard() {
    if !GetForegroundWindow().is_null() {
        return;
    }
    let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
    if progman.is_null() {
        return;
    }
    let taken = SetForegroundWindow(progman) != 0;
    if DEBUG_INPUT.load(Ordering::SeqCst) {
        log(&format!("nothing in front after the click; desktop given the keyboard: {taken}"));
    }
}

unsafe extern "system" fn key_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && forward_key(wparam as u32, &*(lparam as *const KBDLLHOOKSTRUCT)) {
        // Swallowed: the room has the keyboard, the desktop must not act on it.
        return 1;
    }
    CallNextHookEx(ptr::null_mut(), code, wparam, lparam)
}

/// Keystrokes go to the room while it has the keyboard (see
/// `ROOM_HAS_KEYS`) and nothing else is in front: to the layer the last
/// left press went to. Returns true when the key should be kept from
/// Explorer — decided at a fresh key-down, and the same answer for that
/// key's repeats and its key-up (see `KEYS_KEPT`).
unsafe fn forward_key(msg: u32, info: &KBDLLHOOKSTRUCT) -> bool {
    if !matches!(msg, WM_KEYDOWN | WM_KEYUP | WM_SYSKEYDOWN | WM_SYSKEYUP) {
        return false;
    }
    let down = matches!(msg, WM_KEYDOWN | WM_SYSKEYDOWN);
    let vk = info.vkCode;
    // Every key is tracked wherever it goes — the hook sees them all — so
    // a key-down can be told apart from the keyboard's auto-repeat, and a
    // Caps Lock toggled in another app still counts here.
    let repeat = note_key(vk, down);
    if vk == VK_CAPITAL {
        // Repeats arrive as more key-downs; only the first one toggles.
        if down && !CAPS_KEY_DOWN.swap(true, Ordering::SeqCst) {
            CAPS_LOCK.fetch_xor(true, Ordering::SeqCst);
        } else if !down {
            CAPS_KEY_DOWN.store(false, Ordering::SeqCst);
        }
    }
    let fresh = route_key(vk, down, repeat, info.scanCode);
    if !down {
        return take_kept(vk);
    }
    if repeat {
        return was_kept(vk);
    }
    set_kept(vk, fresh);
    fresh
}

/// Send a key to the room if it has the keyboard; the keep-from-Explorer
/// verdict a fresh key-down would get (`forward_key` decides what counts).
unsafe fn route_key(vk: u32, down: bool, repeat: bool, scan: u32) -> bool {
    let debug = DEBUG_INPUT.load(Ordering::SeqCst) && down;
    let skip = |why: &str| {
        if debug {
            log(&format!("key {vk:#x} not forwarded: {why}"));
        }
        false
    };
    let foreground = GetAncestor(GetForegroundWindow(), GA_ROOT);
    let in_front = desktop_in_front(foreground);
    let Ok(guard) = STATE.try_lock() else {
        // Busy for a moment (the power check, a re-attach). The page misses
        // this key, but a key the room has must still not reach the icon
        // view — Delete there recycles whichever icon is selected.
        let ours = in_front && ROOM_HAS_KEYS.load(Ordering::SeqCst);
        if ours {
            skip("state busy");
        }
        return ours && explorer_in_front(foreground) && keep_from_explorer(vk, modifiers(), altgr_held());
    };
    let Some(state) = guard.as_ref() else { return false };
    if !in_front {
        // Another window came to the front (Alt+Tab, a click the hook did
        // not see, an app raising itself): the keys are its now. Not logged
        // key by key — what is typed into other apps is none of the log's.
        if ROOM_HAS_KEYS.load(Ordering::SeqCst) {
            state.release_keys(&format!("{} came to the front", window_name(foreground)));
        }
        return false;
    }
    if !ROOM_HAS_KEYS.load(Ordering::SeqCst) {
        // Not logged: these are keys typed on the desktop itself (an icon's
        // rename, type-to-select), and they are none of the log's business.
        return false;
    }
    if is_system_key(vk) {
        return skip("a system key");
    }
    let Some(layer) = state.layers.get(state.key_layer) else {
        return skip(&format!("no layer {}", state.key_layer));
    };
    if layer.paused {
        // Covered or locked: nothing to see, nothing to type into.
        return skip(&format!("{} is paused", layer.window.label()));
    }
    let modifiers = dispatch_key(&layer.window, down, repeat, vk, scan);
    // Only Explorer itself needs keeping from: with nothing in front no
    // window would get the key, and passing it on lets other apps' global
    // hotkeys (a push-to-talk, a clipboard manager) keep working.
    let keep = explorer_in_front(foreground) && keep_from_explorer(vk, modifiers, altgr_held());
    if debug {
        log(&format!(
            "key {vk:#x} -> {} (in front: {}){}",
            layer.window.label(),
            window_name(foreground),
            if keep { ", kept from Explorer" } else { ", passed on" }
        ));
    }
    keep
}

/// Whether the desktop is what is in front: Explorer's desktop windows, a
/// catcher — or no window at all, which is what a click on the room
/// leaves behind (the press lands in Explorer's desktop, and Windows
/// activates nothing).
fn desktop_in_front(root: HWND) -> bool {
    root.is_null() || matches!(class_name(root).as_str(), "Progman" | "WorkerW" | CATCHER_CLASS)
}

/// Whether Explorer's desktop itself is in front — the window that would
/// act on a key (select an icon, open it). Not when nothing is in front,
/// and not a catcher: keys sent to it go nowhere.
fn explorer_in_front(root: HWND) -> bool {
    !root.is_null() && matches!(class_name(root).as_str(), "Progman" | "WorkerW")
}

/// A window's class for the diagnostics, "no window" for none.
fn window_name(hwnd: HWND) -> String {
    if hwnd.is_null() {
        "no window".into()
    } else {
        class_name(hwnd)
    }
}

/// Record a key going down or up; true when it was down already — the
/// keyboard's auto-repeat.
fn note_key(vk: u32, down: bool) -> bool {
    let (word, bit) = key_bit(&KEYS_DOWN, vk);
    let before = if down { word.fetch_or(bit, Ordering::SeqCst) } else { word.fetch_and(!bit, Ordering::SeqCst) };
    down && before & bit != 0
}

/// A virtual key's word and bit in one of the 256-key sets.
fn key_bit(set: &[AtomicU64; 4], vk: u32) -> (&AtomicU64, u64) {
    (&set[(vk as usize / 64) & 3], 1u64 << (vk % 64))
}

/// Remember a fresh key-down's verdict for its repeats and its key-up.
fn set_kept(vk: u32, kept: bool) {
    let (word, bit) = key_bit(&KEYS_KEPT, vk);
    if kept {
        word.fetch_or(bit, Ordering::SeqCst);
    } else {
        word.fetch_and(!bit, Ordering::SeqCst);
    }
}

fn was_kept(vk: u32) -> bool {
    let (word, bit) = key_bit(&KEYS_KEPT, vk);
    word.load(Ordering::SeqCst) & bit != 0
}

/// A key-up: the verdict its key-down got, and the key is no longer held.
fn take_kept(vk: u32) -> bool {
    let (word, bit) = key_bit(&KEYS_KEPT, vk);
    word.fetch_and(!bit, Ordering::SeqCst) & bit != 0
}

fn forget_keys_down() {
    for word in KEYS_DOWN.iter().chain(&KEYS_KEPT) {
        word.store(0, Ordering::SeqCst);
    }
}

/// Modifier and lock keys. Never kept from Windows: a key swallowed in a
/// low-level hook never reaches its key state, so Shift, Ctrl and Caps
/// Lock would stop meaning anything.
fn is_modifier_key(vk: u32) -> bool {
    matches!(
        vk,
        VK_SHIFT | VK_LSHIFT | VK_RSHIFT | VK_CONTROL | VK_LCONTROL | VK_RCONTROL | VK_MENU | VK_LMENU | VK_RMENU
            | VK_LWIN | VK_RWIN | VK_CAPITAL | VK_NUMLOCK | VK_SCROLL
    )
}

/// Keys Windows acts on itself: Sleep, and the browser, volume, media and
/// app-launch keys. The page has no use for them and is not sent them.
fn is_system_key(vk: u32) -> bool {
    vk == VK_SLEEP || (VK_BROWSER_BACK..=VK_LAUNCH_APP2).contains(&vk)
}

/// Whether a key the room has taken is also kept from Explorer. Nearly
/// all are — the keys of a focused app are its own — but not what belongs
/// to Windows: modifier, lock and system keys, Print Screen, F13–F24
/// (meaningless to Explorer, the usual global-hotkey keys), every chord
/// with Win, chords with Alt (Alt+Tab, Alt+F4 — AltGr is typing, not a
/// chord), and Ctrl+Esc / Ctrl+Shift+Esc (Start, Task Manager).
/// `modifiers` are the protocol bits the key was sent with.
fn keep_from_explorer(vk: u32, modifiers: u32, altgr: bool) -> bool {
    if is_modifier_key(vk) || is_system_key(vk) || vk == VK_SNAPSHOT || (VK_F13..=VK_F24).contains(&vk) {
        return false;
    }
    let win_chord = modifiers & MOD_META != 0;
    let alt_chord = modifiers & MOD_ALT != 0 && !altgr;
    let ctrl_escape = vk == VK_ESCAPE && modifiers & MOD_CTRL != 0;
    !(win_chord || alt_chord || ctrl_escape)
}

/// Send one key transition to a layer's page; returns the modifier bits it carried.
fn dispatch_key(window: &WebviewWindow, down: bool, repeat: bool, vk: u32, scan: u32) -> u32 {
    let modifiers = modifiers();
    // Only the press translates for real: a key-up translating too would
    // consume a dead key (´ then e must still make é).
    let (key, mut text) = key_name(vk, scan, !down);
    if !down || modifiers & (MOD_CTRL | MOD_ALT | MOD_META) != 0 {
        text.clear(); // a release, or a shortcut rather than typing
    }
    let kind = match (down, text.is_empty()) {
        (true, false) => "keyDown",
        (true, true) => "rawKeyDown",
        (false, _) => "keyUp",
    };
    protocol(
        window,
        "Input.dispatchKeyEvent",
        json!({
            "type": kind,
            "key": key,
            "windowsVirtualKeyCode": vk,
            "nativeVirtualKeyCode": vk,
            "text": text,
            "unmodifiedText": text,
            "modifiers": modifiers,
            "autoRepeat": repeat,
        }),
    );
    modifiers
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rect(left: i32, top: i32, right: i32, bottom: i32) -> RECT {
        RECT { left, top, right, bottom }
    }

    #[test]
    fn a_maximized_frame_overhanging_the_work_area_still_encloses_it() {
        let work = rect(0, 38 * 2, 2880, 1800 - 48 * 2);
        // Windows 11 grows a maximized window by its invisible 7px borders.
        assert!(encloses(&rect(-7, 69, 2887, 1711), &work));
        assert!(!encloses(&rect(100, 76, 2880, 1704), &work));
    }

    #[test]
    fn a_window_on_another_monitor_never_covers_this_one() {
        let monitor = rect(0, 0, 2880, 1800);
        assert!(!encloses(&rect(2880, 0, 4800, 1080), &monitor));
        assert!(encloses(&rect(0, 0, 2880, 1800), &monitor));
    }

    // Named keys answer before the layout is consulted: no `ToUnicode` here.
    #[test]
    fn keys_that_type_nothing_carry_their_dom_names() {
        for (index, vk) in (VK_F1..=VK_F24).enumerate() {
            assert_eq!(key_name(vk, 0, false), (format!("F{}", index + 1), String::new()));
        }
        assert_eq!(key_name(VK_INSERT, 0, false), ("Insert".into(), String::new()));
        assert_eq!(key_name(VK_APPS, 0, false), ("ContextMenu".into(), String::new()));
        assert_eq!(key_name(VK_ESCAPE, 0, false), ("Escape".into(), String::new()));
        assert_eq!(key_name(VK_RETURN, 0, false), ("Enter".into(), "\r".into()));
        assert_eq!(key_name(VK_SPACE, 0, false), (" ".into(), " ".into()));
        // A letter is the layout's to name.
        assert_eq!(named_key(0x41), None);
    }

    #[test]
    fn the_room_keeps_its_keys_from_explorer() {
        // Typing, editing keys, and the page's own shortcuts.
        for vk in [0x41, 0x4E, 0x31, VK_RETURN, VK_DELETE, VK_BACK, VK_ESCAPE, VK_TAB, VK_F1 + 4, VK_APPS] {
            assert!(keep_from_explorer(vk, 0, false), "{vk:#x}");
        }
        assert!(keep_from_explorer(0x41, MOD_SHIFT, false));
        assert!(keep_from_explorer(0x4B, MOD_CTRL, false)); // Ctrl+K
        // AltGr is Ctrl+Alt to Windows, and it types (@ on a German Q).
        assert!(keep_from_explorer(0x51, MOD_CTRL | MOD_ALT, true));
    }

    #[test]
    fn what_belongs_to_windows_passes_through() {
        let windows_keys = [
            VK_SHIFT, VK_LSHIFT, VK_CONTROL, VK_RCONTROL, VK_MENU, VK_LMENU, VK_RMENU, VK_LWIN, VK_RWIN, VK_CAPITAL,
            VK_NUMLOCK, VK_SCROLL, VK_SNAPSHOT, VK_SLEEP, VK_BROWSER_BACK, 0xAD, 0xAE, 0xAF, 0xB3, VK_LAUNCH_APP2,
        ];
        for vk in windows_keys {
            assert!(!keep_from_explorer(vk, 0, false), "{vk:#x}");
        }
        assert!(!keep_from_explorer(0x44, MOD_META, false)); // Win+D
        assert!(!keep_from_explorer(0x44, MOD_META, true)); // Win+D with AltGr held
        assert!(!keep_from_explorer(VK_TAB, MOD_ALT, false)); // Alt+Tab
        assert!(!keep_from_explorer(VK_F1 + 3, MOD_ALT, false)); // Alt+F4
        assert!(!keep_from_explorer(VK_ESCAPE, MOD_CTRL, false)); // Start
        assert!(!keep_from_explorer(VK_ESCAPE, MOD_CTRL | MOD_SHIFT, false)); // Task Manager
    }

    #[test]
    fn system_keys_are_sleep_and_the_browser_and_media_keys() {
        assert!(is_system_key(VK_SLEEP));
        assert!((0xA6..=0xB7).all(is_system_key));
        for vk in [VK_RMENU, 0xB8, 0x41, VK_ESCAPE, VK_F1] {
            assert!(!is_system_key(vk), "{vk:#x}");
        }
    }

    #[test]
    fn f13_to_f24_pass_through_for_whoever_bound_them() {
        for vk in VK_F13..=VK_F24 {
            assert!(!keep_from_explorer(vk, 0, false), "{vk:#x}");
        }
        assert!(keep_from_explorer(VK_F13 - 1, 0, false)); // F12 is the page's (Explorer would act on F-keys)
    }

    #[test]
    fn a_key_up_gets_its_key_downs_verdict() {
        const VK_OEM_CLEAR: u32 = 0xFE; // no other test touches it
        set_kept(VK_OEM_CLEAR, true);
        assert!(was_kept(VK_OEM_CLEAR));
        assert!(take_kept(VK_OEM_CLEAR), "the up repeats a kept down");
        assert!(!was_kept(VK_OEM_CLEAR), "and the key is no longer held");
        set_kept(VK_OEM_CLEAR, false);
        assert!(!take_kept(VK_OEM_CLEAR), "a passed down's up passes too");
    }

    #[test]
    fn a_key_down_with_no_key_up_between_is_a_repeat() {
        const VK_OEM_ATTN: u32 = 0xF0; // no other test touches it
        assert!(!note_key(VK_OEM_ATTN, true));
        assert!(note_key(VK_OEM_ATTN, true));
        assert!(!note_key(VK_OEM_ATTN, false));
        assert!(!note_key(VK_OEM_ATTN, true));
        note_key(VK_OEM_ATTN, false);
    }
}
