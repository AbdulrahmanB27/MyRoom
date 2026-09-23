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
//! forwards keystrokes while the desktop is the foreground window, so
//! text fields on the wallpaper work — the thing Wallpaper Engine refuses.
//!
//! Two ways to reach the room. With the desktop icons *hidden*, Explorer's
//! icon host is empty, so the layer is raised above it and receives every
//! input natively — hover, clicks, the wheel, touchpad gestures (which
//! never pass through a low-level hook), keyboard focus — while
//! right-clicks are handed back to Explorer for its desktop menu. With
//! icons *shown*, the layer sits behind them and the hooks forward input.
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
//! pointer and keyboard were really there.

use std::{
    ffi::c_void,
    fs::OpenOptions,
    io::Write,
    mem,
    ptr,
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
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
        Gdi::{GetMonitorInfoW, MonitorFromWindow, ScreenToClient, MONITORINFO, MONITOR_DEFAULTTONEAREST},
    },
    System::{
        Diagnostics::Debug::WriteProcessMemory,
        LibraryLoader::GetModuleHandleW,
        Memory::{VirtualAllocEx, VirtualFreeEx, MEM_COMMIT, MEM_RELEASE, MEM_RESERVE, PAGE_READWRITE},
        Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
        StationsAndDesktops::{CloseDesktop, OpenInputDesktop, DESKTOP_READOBJECTS},
        Threading::{OpenProcess, PROCESS_VM_OPERATION, PROCESS_VM_READ, PROCESS_VM_WRITE},
    },
    UI::{
        Input::KeyboardAndMouse::{GetAsyncKeyState, GetKeyState, ToUnicode},
        WindowsAndMessaging::{
            CallNextHookEx, EnumWindows, FindWindowExW, FindWindowW, GetAncestor, GetClassNameW, GetForegroundWindow,
            GetParent, GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindow,
            IsWindowVisible, IsZoomed, PostMessageW, SendMessageTimeoutW, SetParent, SetWindowPos, SetWindowsHookExW,
            ShowWindow, SystemParametersInfoW, UnhookWindowsHookEx, WindowFromPoint, GA_ROOT, GWL_EXSTYLE, GW_HWNDNEXT,
            HHOOK, KBDLLHOOKSTRUCT, MSLLHOOKSTRUCT, SMTO_ABORTIFHUNG, SMTO_NORMAL, SPIF_SENDCHANGE, SPI_GETDESKWALLPAPER,
            SPI_SETDESKWALLPAPER, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW, SW_HIDE, WH_KEYBOARD_LL,
            WH_MOUSE_LL, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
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
const WM_MBUTTONDOWN: u32 = 0x0207;
const WM_MOUSEWHEEL: u32 = 0x020A;
const WM_MOUSEHWHEEL: u32 = 0x020E;
const VK_LBUTTON: u32 = 0x01;
const VK_RBUTTON: u32 = 0x02;
const VK_MBUTTON: u32 = 0x04;
const VK_BACK: u32 = 0x08;
const VK_TAB: u32 = 0x09;
const VK_RETURN: u32 = 0x0D;
const VK_SHIFT: u32 = 0x10;
const VK_CONTROL: u32 = 0x11;
const VK_MENU: u32 = 0x12;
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
const VK_DELETE: u32 = 0x2E;
const VK_LWIN: u32 = 0x5B;
const VK_RWIN: u32 = 0x5C;
const VK_LSHIFT: u32 = 0xA0;
const VK_RSHIFT: u32 = 0xA1;
const VK_LCONTROL: u32 = 0xA2;
const VK_RCONTROL: u32 = 0xA3;
const VK_LMENU: u32 = 0xA4;
const VK_RMENU: u32 = 0xA5;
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

/// MYROOM_DEEP_AFTER_SECS overrides the deep-suspend delay — a diagnostic,
/// like MYROOM_DEVTOOLS_PORT, for watching the whole pause cycle quickly.
fn deep_suspend_after() -> Duration {
    std::env::var("MYROOM_DEEP_AFTER_SECS").ok().and_then(|v| v.parse().ok()).map(Duration::from_secs).unwrap_or(DEEP_SUSPEND_AFTER)
}
const WM_CONTEXTMENU: u32 = 0x007B;
const WM_RBUTTONUP: u32 = 0x0205;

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
    if let Ok(appdata) = std::env::var("APPDATA") {
        let path = std::path::Path::new(&appdata).join("MyRoom").join("desktop.log");
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(file, "[wallpaper] {message}");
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
    /// Raised above Explorer's (empty) icon host: input arrives natively.
    native: bool,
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
    progman: isize,
    /// Explorer's icon host and list, for the icons-hidden switch and the desktop menu.
    def_view: isize,
    icon_list: isize,
    layers: Vec<Layer>,
    policy: PowerPolicy,
    generation: u32,
    mouse_hook: HHOOK,
    key_hook: HHOOK,
    /// The layer the pointer last touched; keystrokes go there.
    last_layer: usize,
    last_move: Option<Instant>,
    /// Last press, for double-click counting: when, where, and how many so far.
    last_press: Option<(Instant, POINT, u32)>,
    explorer: Option<Explorer>,
}

// The hook callbacks are plain C functions, so the state they need is global.
// They only `try_lock`: a busy lock (attach/detach in progress) means "skip".
static STATE: Mutex<Option<State>> = Mutex::new(None);
/// Whether a text field on the wallpaper has focus (the page tells us after
/// every click and key). While it does, keystrokes are swallowed before
/// Explorer sees them — otherwise typing would also select desktop icons,
/// and Enter or Delete would act on them.
static TYPING: AtomicBool = AtomicBool::new(false);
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
    let (progman, def_view, icon_list) = unsafe { desktop_windows() };
    let monitors = app.available_monitors().map_err(|error| error.to_string())?;
    let wanted = |monitor: &tauri::Monitor| match chosen {
        None => true,
        Some(names) => monitor.name().is_some_and(|name| names.iter().any(|wanted| wanted == name)),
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
            native: false,
        });
    }
    // No monitor chosen is a valid choice: wallpaper mode stays on, idle,
    // and picks up again the moment a monitor is ticked or plugged in.

    CAPS_LOCK.store(unsafe { GetKeyState(VK_CAPITAL as i32) } & 1 != 0, Ordering::SeqCst);
    DEBUG_INPUT.store(std::env::var_os("MYROOM_DEVTOOLS_PORT").is_some(), Ordering::SeqCst);
    let (mouse_hook, key_hook) = unsafe {
        let module = GetModuleHandleW(ptr::null());
        (
            SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), module, 0),
            SetWindowsHookExW(WH_KEYBOARD_LL, Some(key_proc), module, 0),
        )
    };
    *STATE.lock().unwrap() = Some(State {
        worker,
        progman,
        def_view,
        icon_list,
        layers,
        policy,
        generation,
        mouse_hook,
        key_hook,
        last_layer: 0,
        last_move: None,
        last_press: None,
        explorer: None,
    });

    // Pause what nobody can see; quiet the room on battery. Threads of an
    // earlier attach notice the generation moved on and stop.
    thread::spawn(move || loop {
        thread::sleep(POWER_CHECK);
        let Ok(mut guard) = STATE.lock() else { return };
        let Some(state) = guard.as_mut().filter(|state| state.generation == generation) else { return };
        let locked = unsafe { session_locked() };
        // Icons hidden → the layer goes above the empty icon host and takes
        // input natively; shown again → back behind them, hooks forward.
        let icons_hidden = state.icon_list != 0 && unsafe { IsWindowVisible(state.icon_list as HWND) } == 0;
        let (worker, progman) = (state.worker, state.progman);
        for layer in &mut state.layers {
            if icons_hidden != layer.native && progman != 0 {
                layer.native = icons_hidden;
                unsafe { set_native(layer, worker, progman) };
                log(&format!("{}: input {}", layer.window.label(), if layer.native { "native (icons hidden)" } else { "forwarded (icons shown)" }));
            }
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
        }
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
        let (progman, _, _) = unsafe { desktop_windows() };
        state.progman = progman;
        for layer in &mut state.layers {
            let (hwnd, rect) = (layer.hwnd, layer.rect);
            layer.native = false; // the power thread re-evaluates the icons on its next tick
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
    let Some(state) = STATE.lock().ok().and_then(|mut guard| guard.take()) else { return };
    unsafe {
        UnhookWindowsHookEx(state.mouse_hook);
        UnhookWindowsHookEx(state.key_hook);
    }
    for layer in &state.layers {
        let _ = layer.window.destroy();
    }
    TYPING.store(false, Ordering::SeqCst);
    // The WorkerW we drew in stays; re-applying the wallpaper repaints it.
    unsafe {
        let mut path = [0u16; 260];
        SystemParametersInfoW(SPI_GETDESKWALLPAPER, path.len() as u32, path.as_mut_ptr() as *mut c_void, 0);
        SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, path.as_mut_ptr() as *mut c_void, SPIF_SENDCHANGE);
    }
}

/// Progman and its icon host + list (0 when not found).
unsafe fn desktop_windows() -> (isize, isize, isize) {
    let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
    if progman.is_null() {
        return (0, 0, 0);
    }
    let def_view = FindWindowExW(progman, ptr::null_mut(), wide("SHELLDLL_DefView").as_ptr(), ptr::null());
    let icon_list = if def_view.is_null() {
        ptr::null_mut()
    } else {
        FindWindowExW(def_view, ptr::null_mut(), wide("SysListView32").as_ptr(), ptr::null())
    };
    (progman as isize, def_view as isize, icon_list as isize)
}

/// Move a layer above the icon host (native input) or back behind it.
unsafe fn set_native(layer: &Layer, worker: isize, progman: isize) {
    let (hwnd, rect) = (layer.hwnd, layer.rect);
    let parent = if layer.native { progman } else { worker };
    ShowWindow(hwnd as HWND, SW_HIDE);
    SetParent(hwnd as HWND, parent as HWND);
    place(hwnd, parent, rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
    if layer.native {
        // Top of Progman's children: above SHELLDLL_DefView.
        SetWindowPos(hwnd as HWND, ptr::null_mut(), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }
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
    if frozen {
        protocol(window, "Animation.enable", json!({}));
        protocol(window, "Animation.setPlaybackRate", json!({ "playbackRate": 0 }));
        protocol(window, "Debugger.enable", json!({}));
        protocol(window, "Debugger.pause", json!({}));
    } else {
        protocol(window, "Debugger.disable", json!({}));
        protocol(window, "Animation.setPlaybackRate", json!({ "playbackRate": 1 }));
    }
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

/// Ask the page whether a text field has focus; the answer lands in TYPING.
fn refresh_typing(window: &WebviewWindow) {
    let _ = window.eval_with_callback(
        "(() => { const el = document.activeElement; return !!el && (el.matches('input, textarea, select') || el.isContentEditable) })()",
        |answer| TYPING.store(answer.trim() == "true", Ordering::SeqCst),
    );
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
    let named = match vk {
        VK_BACK => "Backspace",
        VK_TAB => "Tab",
        VK_RETURN => "Enter",
        VK_SHIFT | VK_LSHIFT | VK_RSHIFT => "Shift",
        VK_CONTROL | VK_LCONTROL | VK_RCONTROL => "Control",
        VK_MENU | VK_LMENU | VK_RMENU => "Alt",
        VK_CAPITAL => "CapsLock",
        VK_ESCAPE => "Escape",
        VK_PRIOR => "PageUp",
        VK_NEXT => "PageDown",
        VK_END => "End",
        VK_HOME => "Home",
        VK_LEFT => "ArrowLeft",
        VK_UP => "ArrowUp",
        VK_RIGHT => "ArrowRight",
        VK_DOWN => "ArrowDown",
        VK_DELETE => "Delete",
        VK_LWIN | VK_RWIN => "Meta",
        VK_SPACE => " ",
        _ => "",
    };
    if vk == VK_RETURN {
        return ("Enter".into(), "\r".into());
    }
    if !named.is_empty() {
        let text = if vk == VK_SPACE { " " } else { "" };
        return (named.into(), text.into());
    }
    match character(vk, scan, peek) {
        Some(text) => (text.clone(), text),
        None => ("Dead".into(), String::new()),
    }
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
            "SHELLDLL_DefView" | "WorkerW" | "Progman" => true,
            _ => false,
        }
    }

    /// The native (raised) layer under a screen point, if the window there is ours.
    unsafe fn native_layer_at(&self, pt: POINT) -> Option<usize> {
        let mut hwnd = WindowFromPoint(pt);
        while !hwnd.is_null() {
            if let Some(index) = self.layers.iter().position(|layer| layer.hwnd == hwnd as isize) {
                return self.layers[index].native.then_some(index);
            }
            hwnd = GetParent(hwnd);
        }
        None
    }

    /// Stop swallowing keys and drop the page's focus; the pointer went elsewhere.
    fn leave_field(&self) {
        if TYPING.swap(false, Ordering::SeqCst) {
            if let Some(layer) = self.layers.get(self.last_layer) {
                let _ = layer.window.eval("document.activeElement && document.activeElement.blur()");
            }
        }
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
        forward_mouse(wparam as u32, &*(lparam as *const MSLLHOOKSTRUCT));
    }
    CallNextHookEx(ptr::null_mut(), code, wparam, lparam)
}

unsafe fn forward_mouse(msg: u32, info: &MSLLHOOKSTRUCT) {
    let Ok(mut guard) = STATE.try_lock() else { return };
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
            state.leave_field();
            return;
        }
        _ => return,
    };
    let _ = bit;
    let pt = info.pt;
    // A native layer (icons hidden) gets everything itself. Its right-click
    // is the one thing handed back: Explorer's desktop menu.
    if let Some(native) = state.native_layer_at(pt) {
        if msg == WM_RBUTTONUP && state.def_view != 0 {
            let lparam = (((pt.y as i16 as u16 as u32) << 16) | (pt.x as i16 as u16 as u32)) as LPARAM;
            PostMessageW(state.def_view as HWND, WM_CONTEXTMENU, state.icon_list as WPARAM, lparam);
        }
        let _ = native;
        return;
    }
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
    if kind == "mouseWheel" && DEBUG_INPUT.load(Ordering::SeqCst) {
        log(&format!("wheel data={:#x} at ({},{}) forwarded={forwarded}", info.mouseData, pt.x, pt.y));
    }
    if !forwarded {
        // A press on an icon or another window ends typing on the wallpaper:
        // the keys that follow are for whatever was clicked.
        if kind == "mousePressed" {
            state.leave_field();
        }
        return;
    }
    let index = over_layer.unwrap();
    if state.layers[index].paused {
        return; // covered or locked: nothing to see, nothing to forward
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
            count
        }
        "mouseReleased" => state.last_press.map(|(_, _, count)| count).unwrap_or(1),
        _ => 0,
    };
    state.last_layer = index;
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
    if kind == "mouseReleased" {
        refresh_typing(&layer.window);
    }
}

unsafe extern "system" fn key_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && forward_key(wparam as u32, &*(lparam as *const KBDLLHOOKSTRUCT)) {
        // Swallowed: a wallpaper text field has it, the desktop must not.
        return 1;
    }
    CallNextHookEx(ptr::null_mut(), code, wparam, lparam)
}

/// Keystrokes follow the desktop: while it is the foreground window (the
/// user clicked bare desktop), they also reach the layer the pointer last
/// touched. Returns true when the key should be kept from Explorer.
unsafe fn forward_key(msg: u32, info: &KBDLLHOOKSTRUCT) -> bool {
    if !matches!(msg, WM_KEYDOWN | WM_KEYUP | WM_SYSKEYDOWN | WM_SYSKEYUP) {
        return false;
    }
    let down = matches!(msg, WM_KEYDOWN | WM_SYSKEYDOWN);
    // Caps Lock is tracked wherever it is pressed — the hook sees every key
    // in the system — so a toggle made in another app still counts here.
    if info.vkCode == VK_CAPITAL {
        // Repeats arrive as more key-downs; only the first one toggles.
        if down && !CAPS_KEY_DOWN.swap(true, Ordering::SeqCst) {
            CAPS_LOCK.fetch_xor(true, Ordering::SeqCst);
        } else if !down {
            CAPS_KEY_DOWN.store(false, Ordering::SeqCst);
        }
    }
    let foreground = GetAncestor(GetForegroundWindow(), GA_ROOT);
    if foreground.is_null() || !matches!(class_name(foreground).as_str(), "Progman" | "WorkerW") {
        return false;
    }
    let Ok(guard) = STATE.try_lock() else { return false };
    let Some(state) = guard.as_ref() else { return false };
    let Some(layer) = state.layers.get(state.last_layer) else { return false };
    if layer.paused || layer.native {
        return false; // nothing to see, or the page has real keyboard focus
    }
    let modifiers = dispatch_key(&layer.window, down, info.vkCode, info.scanCode);
    if !down {
        refresh_typing(&layer.window);
    }
    // Keep typing away from Explorer's icon view — but never the modifier
    // and lock keys (a key swallowed here never reaches Windows' own key
    // state, so Shift, Ctrl and Caps Lock would stop meaning anything),
    // and never system chords (Win, Alt+Tab).
    let modifier_key = matches!(
        info.vkCode,
        VK_SHIFT | VK_LSHIFT | VK_RSHIFT | VK_CONTROL | VK_LCONTROL | VK_RCONTROL | VK_MENU | VK_LMENU | VK_RMENU
            | VK_LWIN | VK_RWIN | VK_CAPITAL | VK_NUMLOCK | VK_SCROLL
    );
    TYPING.load(Ordering::SeqCst) && !modifier_key && (altgr_held() || modifiers & (MOD_META | MOD_ALT) == 0)
}

/// Send one key transition to a layer's page; returns the modifier bits it carried.
fn dispatch_key(window: &WebviewWindow, down: bool, vk: u32, scan: u32) -> u32 {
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
            "autoRepeat": false,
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
}
