//! Live-wallpaper mode: the room rendered behind the desktop icons, the
//! way live-wallpaper apps do it on Windows.
//!
//! Explorer's desktop is `Progman` → `SHELLDLL_DefView` → `SysListView32`
//! (the icons). Asking Progman for a second `WorkerW` (message 0x052C)
//! makes it create one *behind* the icon view; our windows become
//! children of that layer, one per monitor, so the icons draw on top of
//! the room. Because the icon view sits over them, real mouse input never
//! reaches the layers — a low-level mouse hook forwards pointer events
//! that land on bare desktop (not on an icon), and a keyboard hook
//! forwards keystrokes while the room has the keyboard, so text fields
//! and shortcuts on the wallpaper work — the thing other wallpaper hosts
//! refuse web wallpapers.
//!
//! The room has the keyboard the way a clicked app does: from a left
//! click on it until a press anywhere else (an icon, another window, a
//! middle click, a right click off its text fields) or another window
//! comes to the front. It also takes the keyboard, unclicked, whenever the
//! desktop itself comes to the front — windows minimized, Show desktop
//! (Win+D) — unless a click on the desktop just put it there
//! (`desktop_came_to_front`): what is in front is the desktop, and the
//! room is the desktop's app. The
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
//! Right clicks are Explorer's (the desktop menu), except on one of the
//! room's text fields: the page says what is under the pointer through a
//! DevTools binding (`PAGE_SCRIPT`, `watch_page`), and a right press on a
//! field goes to the page and is kept from Explorer, release and all; the
//! field's menu — Windows' spelling suggestions, then WebView2's editing
//! items — is drawn by the page (`src/core/desktop/HostContextMenu.tsx`).
//! With the desktop icons shown, a left press where the room has nothing
//! is the desktop's alone, and one on the room's content is taken by the
//! catcher so the icon view never starts a marquee over it
//! (`press_owner`).
//!
//! Every layer is reached the same way, whether the icons are shown or
//! hidden: through the hooks — kept alive by an input watch that hears raw
//! input and re-installs a hook Windows removed (`start_input_watch`).
//! Raising the layer above Explorer's icon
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
//! not being WebView2, keeps what it is sent). Over bare desktop — where
//! the page says it has nothing — the catchers step aside, click-through
//! (`catchers_follow_pointer`), so the desktop menu, the icons and their
//! marquee are Explorer's own; answering the hit-test with "not here" is
//! not enough, as Windows passes a press on only to windows of the
//! catcher's own thread. Over the room's content they stay, for its
//! touchpad scrolling, and a right-click that lands on one opens the
//! desktop menu all the same.
//!
//! One thing the page cannot see at all: the pointer over another app's
//! window. An app bar holding a screen edge (PowerToys' dock, the taskbar)
//! keeps a pointer pushed against that edge from the room, so an
//! auto-hiding dock there would never come out. The hook tells the page
//! instead — once per arrival at an outer edge, never between two monitors
//! (`pushed_against`, `tell_edges`) — and nothing more: no input for the
//! other window, no change to what is in front.
//!
//! Power: like other live wallpapers, the room pauses when nobody can see it —
//! a fullscreen app or a maximized window over that monitor, the lock
//! screen. The page is frozen in place: its script parked at a debugger
//! breakpoint and its animations stopped, the last frame stays, so it is
//! back the instant it is uncovered. Opting in (tray → Performance), a
//! cover of minutes goes on to hide the controller and suspend the page
//! (no rendering at all, memory trimmed, a repaint on waking). On battery
//! the weather and glows stop. Tray → Performance sets the policy.
//!
//! A frozen page cannot repaint, and its last frame lives in WebView2's
//! GPU process — which standby, a lock or a driver hiccup can take away.
//! So the screen itself is looked at (see `sample_screen`): after every
//! un-pause, after standby, after a GPU-process loss, when the display
//! comes back on, after an attach and once a minute. A monitor that is
//! flat black — a lost frame, the one colour that means failure
//! (`failure_colour`) — walks a repair ladder: make sure the page runs,
//! hide and show it, re-home it, reload it, re-attach. Any other flat
//! colour is the page's own (simple mode, a module opened full screen,
//! the room still loading) and is left alone, and so is a dark stretch of
//! a video wallpaper. Black after standby, and a monitor wholly black on
//! any look (BLANK), go straight to the re-attach (`straight_to_reattach`):
//! only a new window has brought those back; the ladder is for what is
//! only partly black or less sure. The layers are see-through (see
//! `make_layer`): a
//! page with no frame up shows Windows' own wallpaper, as clear mode does
//! on purpose, so no look can tell it — the heartbeat's hidden-page check
//! does. Asking the page whether it is alive (`watch_alive`) cannot see a
//! lost frame: a page with no frame on screen still answers.
//! While the display is off nothing is looked at or repaired at all.
//!
//! No window is on show before its page has painted (`Reveal`): a new one
//! — the first attach, a re-attach — waits hidden for the page to say so
//! through the binding, a reload hides it again until then, and a window
//! the ladder re-attaches is hidden the moment that is decided. Meanwhile
//! the desktop's own picture shows: never the black, never the room's
//! loading background (the brown).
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
    cell::RefCell,
    ffi::c_void,
    fs::OpenOptions,
    io::Write,
    mem,
    ptr,
    sync::{
        atomic::{AtomicBool, AtomicIsize, AtomicU32, AtomicU64, AtomicU8, AtomicUsize, Ordering},
        mpsc::{self, Sender},
        Arc, Condvar, Mutex, Once, OnceLock,
    },
    thread,
    time::{Duration, Instant},
};

use crate::edges::Strips;
use serde_json::json;
use tauri::{webview::PageLoadEvent, AppHandle, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use webview2_com::{
    take_pwstr, CallDevToolsProtocolMethodCompletedHandler, ContextMenuRequestedEventHandler,
    DevToolsProtocolEventReceivedEventHandler,
    Microsoft::Web::WebView2::Win32::{
        ICoreWebView2ContextMenuItemCollection, ICoreWebView2ContextMenuRequestedEventArgs, ICoreWebView2Deferral,
        ICoreWebView2ProcessFailedEventArgs2, ICoreWebView2Settings4, ICoreWebView2_11, ICoreWebView2_3,
        COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND, COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SEPARATOR,
        COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SUBMENU, COREWEBVIEW2_PROCESS_FAILED_KIND,
        COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED,
        COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED,
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE,
        COREWEBVIEW2_PROCESS_FAILED_KIND_SANDBOX_HELPER_PROCESS_EXITED,
        COREWEBVIEW2_PROCESS_FAILED_KIND_UNKNOWN_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_KIND_UTILITY_PROCESS_EXITED,
        COREWEBVIEW2_PROCESS_FAILED_REASON, COREWEBVIEW2_PROCESS_FAILED_REASON_CRASHED,
        COREWEBVIEW2_PROCESS_FAILED_REASON_LAUNCH_FAILED, COREWEBVIEW2_PROCESS_FAILED_REASON_OUT_OF_MEMORY,
        COREWEBVIEW2_PROCESS_FAILED_REASON_PROFILE_DELETED, COREWEBVIEW2_PROCESS_FAILED_REASON_TERMINATED,
        COREWEBVIEW2_PROCESS_FAILED_REASON_UNEXPECTED, COREWEBVIEW2_PROCESS_FAILED_REASON_UNRESPONSIVE,
    },
    ProcessFailedEventHandler, TrySuspendCompletedHandler,
};
use windows::Win32::{
    Globalization::{GetUserDefaultUILanguage, ISpellChecker, ISpellCheckerFactory, LCIDToLocaleName, SpellCheckerFactory},
    System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_INPROC_SERVER},
};
use windows_core::{Interface, BOOL, HSTRING, PCWSTR, PWSTR};
use windows_sys::Win32::{
    Foundation::{CloseHandle, HANDLE, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM},
    Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY},
    Storage::Xps::PrintWindow,
    Graphics::{
        Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED},
        Gdi::{
            CreateCompatibleBitmap, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, EnumDisplayDevicesW,
            GdiFlush, GetDC, HDC,
            GetMonitorInfoW, GetStockObject, MonitorFromWindow, RedrawWindow, ReleaseDC, ScreenToClient, SelectObject,
            SetBrushOrgEx, SetStretchBltMode, StretchBlt, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, BLACK_BRUSH,
            DIB_RGB_COLORS, DISPLAY_DEVICEW, HALFTONE, MONITORINFO, MONITOR_DEFAULTTONEAREST, RDW_ALLCHILDREN,
            RDW_ERASE, RDW_INVALIDATE, RDW_UPDATENOW, SRCCOPY,
        },
    },
    System::{
        Diagnostics::Debug::WriteProcessMemory,
        LibraryLoader::GetModuleHandleW,
        Memory::{VirtualAllocEx, VirtualFreeEx, MEM_COMMIT, MEM_RELEASE, MEM_RESERVE, PAGE_READWRITE},
        Power::{
            GetSystemPowerStatus, PowerSettingRegisterNotification, DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS,
            POWERBROADCAST_SETTING, SYSTEM_POWER_STATUS,
        },
        RemoteDesktop::{
            WTSFreeMemory, WTSQuerySessionInformationW, WTSSessionInfoEx, WTSINFOEXW, WTS_CURRENT_SERVER_HANDLE,
            WTS_CURRENT_SESSION, WTS_SESSIONSTATE_LOCK, WTS_SESSIONSTATE_UNLOCK,
        },
        StationsAndDesktops::{CloseDesktop, OpenInputDesktop, DESKTOP_READOBJECTS},
        SystemServices::GUID_CONSOLE_DISPLAY_STATE,
        SystemInformation::GetTickCount64,
        Threading::{
            GetCurrentThreadId, OpenProcess, OpenProcessToken, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
            PROCESS_VM_OPERATION, PROCESS_VM_READ, PROCESS_VM_WRITE,
        },
    },
    UI::{
        Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK},
        Input::{
            GetRawInputData, RegisterRawInputDevices, HRAWINPUT, KeyboardAndMouse::{GetAsyncKeyState, GetKeyState, SendInput, ToUnicode, INPUT, INPUT_0, INPUT_MOUSE, MOUSEINPUT},
            RAWINPUT, RAWINPUTDEVICE, RAWINPUTHEADER, RIDEV_INPUTSINK, RIDEV_REMOVE, RID_INPUT, RIM_TYPEKEYBOARD,
            RIM_TYPEMOUSE,
        },
        WindowsAndMessaging::{
            CallNextHookEx, CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, EnumChildWindows, EnumWindows,
            DEVICE_NOTIFY_CALLBACK, EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZESTART, PBT_POWERSETTINGCHANGE,
            WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS,
            FindWindowExW, FindWindowW, GetAncestor, GetClassNameW, GetForegroundWindow, GetMessageW, GetParent,
            GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, IsChild, IsIconic, IsWindow,
            IsWindowVisible, IsZoomed, KillTimer, LoadCursorW, PostMessageW, PostThreadMessageW, RegisterClassW, SetTimer,
            SendMessageTimeoutW, SetCursor, SetForegroundWindow, SetLayeredWindowAttributes, SetParent,
            SetWindowLongPtrW, SetWindowPos, SetWindowsHookExW, ShowWindow, ShowWindowAsync, SystemParametersInfoW,
            TranslateMessage, UnhookWindowsHookEx, WindowFromPoint, GA_PARENT, GA_ROOT, GWL_EXSTYLE, GW_HWNDNEXT,
            IDC_ARROW, KBDLLHOOKSTRUCT, LLMHF_INJECTED, LWA_ALPHA, MSG, MSLLHOOKSTRUCT, SMTO_ABORTIFHUNG, SMTO_NORMAL, SPIF_SENDCHANGE,
            SPI_GETDESKWALLPAPER, SPI_SETDESKWALLPAPER, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
            SWP_SHOWWINDOW, SW_HIDE, SW_SHOWNA, SW_SHOWNOACTIVATE, WH_KEYBOARD_LL, WH_MOUSE_LL, WNDCLASSW, WS_EX_LAYERED,
            WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_POPUP, PW_RENDERFULLCONTENT,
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
const WM_INPUT: u32 = 0x00FF;
const WM_TIMER: u32 = 0x0113;
/// To the input thread: re-install the hooks (`wParam`: a `Rehook`).
const WM_REHOOK: u32 = 0x8000 + 1;
/// To the input thread: look at what is in front (`look_at_the_front_soon`).
const WM_LOOK_AT_FRONT: u32 = 0x8000 + 2;
/// Raw input: a key going up (`RAWKEYBOARD::Flags`), and a button going
/// down (`RAWMOUSE` button flags: left, right, middle).
const RI_KEY_BREAK: u16 = 1;
const RI_BUTTONS_DOWN: u16 = 0x0001 | 0x0004 | 0x0010;
/// HID usages for raw input: generic desktop page; mouse; keyboard.
const HID_GENERIC: u16 = 0x01;
const HID_MOUSE: u16 = 0x02;
const HID_KEYBOARD: u16 = 0x06;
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
/// The second early look at the covers after the desktop came to the
/// front (`check_covers_soon`): a minimize's animation is over by then.
const COVER_SETTLES: Duration = Duration::from_millis(500);
/// Early looks at the covers asked for (`check_covers_soon`): when each is
/// due. The power thread waits on `COVER_CHECK_ASKED` between its ticks.
static COVER_CHECKS: Mutex<Vec<Instant>> = Mutex::new(Vec::new());
static COVER_CHECK_ASKED: Condvar = Condvar::new();

/// The desktop came to the front: whatever covered the room may be gone —
/// look at once and again once a minimize has settled, rather than up to a
/// second later, so the room is running (keys, the dock's reveal) when the
/// owner reaches it.
fn check_covers_soon() {
    let now = Instant::now();
    if let Ok(mut due) = COVER_CHECKS.lock() {
        due.extend([now, now + COVER_SETTLES]);
    }
    COVER_CHECK_ASKED.notify_all();
}

/// Wait for the next power tick: the regular one at `next` (false), or an
/// early look asked for before it (true).
fn wait_for_tick(next: Instant) -> bool {
    let Ok(mut due) = COVER_CHECKS.lock() else {
        thread::sleep(next.saturating_duration_since(Instant::now()));
        return false;
    };
    loop {
        let now = Instant::now();
        if due.iter().any(|&at| at <= now) {
            due.retain(|&at| at > now);
            return true;
        }
        if now >= next {
            return false;
        }
        let until = due.iter().copied().fold(next, Instant::min);
        due = match COVER_CHECK_ASKED.wait_timeout(due, until - now) {
            Ok((due, _)) => due,
            Err(_) => return false,
        };
    }
}
/// Covered this long, a frozen page is suspended outright (hidden, memory
/// trimmed) — only with `PowerPolicy::unload_when_covered`.
const DEEP_SUSPEND_AFTER: Duration = Duration::from_secs(300);
/// How often an uncovered room is asked whether it is still there.
const HEARTBEAT_EVERY: Duration = Duration::from_secs(5);
/// Quiet this long and it is woken; still quiet this long and it is reloaded.
const QUIET_BEFORE_WAKE: Duration = Duration::from_secs(12);
const QUIET_BEFORE_RELOAD: Duration = Duration::from_secs(30);
/// A page hidden with nothing over it is hidden and shown again; still
/// hidden, again after a wait that doubles each time, up to this.
const RESHOW_BACKOFF_MAX: Duration = Duration::from_secs(300);
/// How long `reshow` leaves the page hidden before showing it again.
const RESHOW_HIDDEN: Duration = Duration::from_millis(200);
/// Power ticks come a second apart; a gap this long means the machine was
/// asleep (Modern Standby) or held back, not that a page was silent.
const STANDBY_GAP: Duration = Duration::from_secs(5);
/// A monitor that looks another shape for this many ticks in a row has
/// changed: a display waking up passes through other shapes for a moment.
const RESHAPE_TICKS: u8 = 2;
/// The on-screen self-check (`sample_screen`): this long after a layer is
/// uncovered (a thawed page needs a moment to paint), this long after it
/// is put up (a page to load — and a re-attach's result to see), and
/// every `CHECK_EVERY` while it stays uncovered.
const CHECK_AFTER_RESUME: Duration = Duration::from_secs(2);
const CHECK_AFTER_ATTACH: Duration = Duration::from_secs(10);
const CHECK_EVERY: Duration = Duration::from_secs(60);
/// The screen is sampled as a grid of cells, each the average of its patch.
const SAMPLE_COLUMNS: i32 = 48;
const SAMPLE_ROWS: i32 = 30;
/// Blank: this share of the cells within `FLAT_TOLERANCE` (per channel) of
/// one colour. Flatness, not darkness: a night room is dark but never flat.
const FLAT_PERCENT: usize = 85;
const FLAT_TOLERANCE: u8 = 12;
/// A flat colour this close (per channel) to black is a lost frame (see
/// `failure_colour`). Tight on purpose: what the capture reads is exact to
/// a step (#18140f came back as #171410; every lost frame yet as #000000),
/// and a near-black that is not quite black — a dark picture, each cell
/// an average of stars and night — is the room's own, or in clear mode
/// the desktop picture's.
const FAILURE_TOLERANCE: u8 = 2;
/// The repair ladder (see `repair`): five steps, and the mark of a ladder
/// that has run out without the screen coming back.
const LADDER_STEPS: u8 = 5;
const LADDER_SPENT: u8 = u8::MAX;
/// A re-attach the ladder asked for is not asked for again this soon: a
/// screen that stays flat through a fresh attach is beyond what another
/// one would fix (or is not ours to fix — a flat room), and re-attaching
/// on a loop would be worse than a blank wallpaper. A spent ladder starts
/// over once it has passed (see `ladder_restarts`), and a layer that the
/// ladder's own re-attach put up is not climbed again for the failure it
/// was put up to cure (see `reattach_cured_nothing`).
const LADDER_REATTACH_COOLDOWN: Duration = Duration::from_secs(30 * 60);
/// Paused this long, a layer's frame may have gone meanwhile (the GPU
/// process trimmed, a driver reset nobody heard of): uncovering it is
/// reason enough to start a spent ladder over (see `Layer::frame_at_risk`).
/// A window maximized for a moment is not.
const LONG_PAUSE: Duration = Duration::from_secs(60);
/// Re-attach requests are paced (see `Pacing`): the first goes at once,
/// the next waits this long after it, doubling each time up to the
/// maximum; only a request made this long after the last re-attach
/// starts the pace over.
const REATTACH_BACKOFF_FIRST: Duration = Duration::from_secs(10);
const REATTACH_BACKOFF_MAX: Duration = Duration::from_secs(10 * 60);
const REATTACH_QUIET: Duration = Duration::from_secs(10 * 60);

/// A layer still covered when the machine wakes or the display comes on is
/// looked at through its own window this long after (unlocked, display
/// on), and the capture waited for at most `CAPTURE_TIMEOUT`.
const COVERED_LOOK_AFTER: Duration = Duration::from_secs(3);
const CAPTURE_TIMEOUT: Duration = Duration::from_secs(3);
/// And while it stays covered, every so often: a frame can go without a
/// standby to show for it (a graphics driver resetting, Windows Update).
const COVERED_LOOK_EVERY: Duration = Duration::from_secs(10 * 60);

/// A layer's window waits hidden for its page to say it has painted (see
/// `Reveal`), this long at most; then it is shown whatever it holds — a room
/// that cannot load says so on screen rather than staying out of sight.
/// Longer than a follower's first request may take: on waking, a PC that
/// follows another asks that one for the room and gives up on it only after
/// 8 s (server.rs `CONNECT_TIMEOUT`) before answering from its copy — the
/// owner's laptop, whose PC is often still asleep. Until then the room is
/// its loading blank, the brown; meanwhile the desktop's own picture shows.
const REVEAL_TIMEOUT: Duration = Duration::from_secs(15);

/// MYROOM_COVERED_LOOK_SECS looks at every covered layer through its window
/// that often instead, and logs every such look — a diagnostic, like
/// MYROOM_DEEP_AFTER_SECS, for watching `sample_window` at work.
fn covered_look_diagnostic() -> Option<Duration> {
    std::env::var("MYROOM_COVERED_LOOK_SECS").ok().and_then(|v| v.parse().ok()).map(Duration::from_secs)
}

/// MYROOM_FAKE_BLANK_SECS: that long after the app starts, a look is booked
/// for every layer and the first one reads BLANK (100% #000000) whatever is
/// on screen — a diagnostic for watching the re-attach (hide, new window,
/// shown once painted) without waiting for a real lost frame. Once per run.
fn fake_blank_due() -> bool {
    static AT: OnceLock<Option<Instant>> = OnceLock::new();
    let at = AT.get_or_init(|| {
        let secs = std::env::var("MYROOM_FAKE_BLANK_SECS").ok().and_then(|v| v.parse().ok());
        secs.map(|secs| Instant::now() + Duration::from_secs(secs))
    });
    at.is_some_and(|at| Instant::now() >= at) && !FAKE_BLANK_TAKEN.load(Ordering::SeqCst)
}

static FAKE_BLANK_TAKEN: AtomicBool = AtomicBool::new(false);

/// The fake BLANK's one look, taken (see `fake_blank_due`).
fn take_fake_blank() -> bool {
    fake_blank_due() && !FAKE_BLANK_TAKEN.swap(true, Ordering::SeqCst)
}

fn covered_look_every() -> Duration {
    covered_look_diagnostic().unwrap_or(COVERED_LOOK_EVERY)
}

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
    /// The strips its page keeps clear: those of the taskbar and app bars
    /// that can be seen (src/edges.rs).
    strips: Strips,
    /// Physical pixels per CSS pixel on this monitor.
    scale: f64,
    /// Frozen because nobody can see it (see `Cover`, the lock screen), since when,
    /// and whether it has gone on to the deep suspend.
    paused: bool,
    paused_since: Option<Instant>,
    deep: bool,
    /// Its page's freeze and thaw (see `set_frozen`).
    gate: Arc<Gate>,
    /// The next look at the screen over it and why (see `sample_screen`),
    /// and when the last one was.
    check_at: Option<(Instant, Check)>,
    checked_at: Instant,
    /// How far the repair ladder has gone for a blank screen: 0 not at
    /// all, then the step last taken, `LADDER_SPENT` once it has run out —
    /// and since when it has been spent.
    repair: u8,
    spent_at: Option<Instant>,
    /// Since its ladder was spent, something that can take a frame away
    /// has happened — a GPU-process loss, standby, the display off, a
    /// pause of `LONG_PAUSE` or more (see `risks_the_frame`). Only then
    /// does being uncovered start a spent ladder over: a wallpaper that is
    /// mostly pure black would otherwise be thawed, re-shown, re-homed and
    /// reloaded every time a window was un-maximized over it.
    frame_at_risk: bool,
    /// Its GPU process went away (`FRAME_LOST`) and no look has found the
    /// room since: a black screen is then a lost frame even over a video.
    frame_lost: bool,
    /// Standby, or the display off, came since a look last found its room.
    /// A black screen then is a window whose picture went with the graphics
    /// stack's sleep, which only a new window has ever brought back
    /// (2026-10-08, twice: thaw, re-show, re-home and reload all left it
    /// black); the ladder goes straight to the re-attach (`ladder_jump`).
    slept: bool,
    /// What the last look that could tell found: a routine look that
    /// finds the same is not news.
    seen: Finding,
    /// It woke (standby, the display back on) while covered: a look through
    /// its own window is owed (see `sample_window`), booked for when, and
    /// when the last such look was.
    covered_look_owed: bool,
    covered_look_at: Option<Instant>,
    covered_looked_at: Instant,
    /// Key-downs sent to its page (see `watch_alive`'s key check).
    keys_sent: Arc<AtomicU32>,
    /// A monitor rectangle unlike `rect`, and for how many ticks in a row
    /// it has been seen (see `reshape_settled`).
    reshaped: Option<(RECT, u8)>,
    /// The monitor, as its page is told (see `layer_push`).
    screen: Option<Screen>,
    /// Whether its window is on show (see `Reveal`).
    reveal: Arc<Reveal>,
}

/// Whether a layer's window is on show. A window is put up hidden and
/// shown only once its page says it has painted a real frame (`painted`
/// through the binding, see src/core/desktop/firstPaint.ts) — or after
/// `REVEAL_TIMEOUT` at the latest — and a reload hides it again until the
/// new page has: a window shown at once showed the desktop picture, then
/// the room's loading background (`bg-room-bg`, #1e1710: the brown), then
/// the room. A window the repair ladder gives up on is hidden for good
/// until its re-attach replaces it (`retire`): the desktop's own picture
/// shows meanwhile, not the black. Shown and hidden with `ShowWindowAsync`,
/// which waits on no thread — the page's report arrives on the main thread,
/// the timeout on the power thread.
struct Reveal {
    label: String,
    hwnd: AtomicIsize,
    shown: AtomicBool,
    retired: AtomicBool,
    /// Waiting for a paint: since when, and for what (for the log).
    waiting: Mutex<Option<(Instant, &'static str)>>,
}

/// Why a new window waits for its first paint (`Reveal::new`), for the log.
const PUT_UP: &str = "put up";

impl Reveal {
    /// A window about to be made: hidden, waiting for its first paint.
    fn new(label: &str) -> Self {
        Reveal {
            label: label.to_string(),
            hwnd: AtomicIsize::new(0),
            shown: AtomicBool::new(false),
            retired: AtomicBool::new(false),
            waiting: Mutex::new(Some((Instant::now(), PUT_UP))),
        }
    }

    /// Its window is made and placed: the wait for its page's paint starts
    /// now — making the first window takes seconds on a cold start (the
    /// WebView2 browser process with it), which the page never had.
    fn placed(&self, hwnd: isize) {
        self.hwnd.store(hwnd, Ordering::SeqCst);
        if let Ok(mut waiting) = self.waiting.lock() {
            if let Some((since, _)) = waiting.as_mut() {
                *since = Instant::now();
            }
        }
    }

    fn shown(&self) -> bool {
        self.shown.load(Ordering::SeqCst)
    }

    fn retired(&self) -> bool {
        self.retired.load(Ordering::SeqCst)
    }

    /// Waiting for a paint: not shown, and not retired either.
    fn waiting(&self) -> bool {
        self.waiting.lock().is_ok_and(|waiting| waiting.is_some())
    }

    /// Hidden until its page paints again (a reload).
    fn hide_until_painted(&self, why: &'static str) {
        if self.retired() {
            return;
        }
        if let Ok(mut waiting) = self.waiting.lock() {
            *waiting = Some((Instant::now(), why));
        }
        self.shown.store(false, Ordering::SeqCst);
        unsafe { ShowWindowAsync(self.hwnd.load(Ordering::SeqCst) as HWND, SW_HIDE) };
    }

    /// Hidden for good: a re-attach is on its way to replace it, and nothing
    /// shows it again.
    fn retire(&self) {
        self.retired.store(true, Ordering::SeqCst);
        if let Ok(mut waiting) = self.waiting.lock() {
            *waiting = None;
        }
        self.shown.store(false, Ordering::SeqCst);
        unsafe { ShowWindowAsync(self.hwnd.load(Ordering::SeqCst) as HWND, SW_HIDE) };
    }

    /// Its page painted (`painted`: what it said of itself, for the log),
    /// or the wait ran out (`None`): on show — unless it is retired, or not
    /// waiting (on show already). Windows taken down for a re-attach go once
    /// a new one is on show (`destroy_retired`).
    fn show(&self, painted: Option<&str>) {
        if self.retired() {
            return;
        }
        let Some((since, why)) = self.waiting.lock().ok().and_then(|mut waiting| waiting.take()) else { return };
        self.shown.store(true, Ordering::SeqCst);
        unsafe { ShowWindowAsync(self.hwnd.load(Ordering::SeqCst) as HWND, SW_SHOWNA) };
        let waited = since.elapsed().as_millis();
        log(&match painted {
            Some(how) => format!("{}: {why} and painted ({how}); on show after {waited} ms", self.label),
            None => format!("{}: {why}, but no paint after {waited} ms; shown anyway", self.label),
        });
        destroy_retired();
        if why == PUT_UP {
            // A new attach is on show — after standby, often with nothing
            // moving in front: the room takes the keys if the desktop is
            // what is in front, as it would have had it come to the front.
            ask_front_look();
        }
    }

    /// Waited `REVEAL_TIMEOUT` without a paint.
    fn overdue(&self) -> bool {
        self.waiting.lock().is_ok_and(|waiting| waiting.is_some_and(|(since, _)| since.elapsed() >= REVEAL_TIMEOUT))
    }
}

/// Windows taken down for a re-attach (`detach_to_reattach`): hidden at
/// once, destroyed once a window of the new attach is on show (they are
/// all hidden by then, so which one first makes no difference) — or as
/// soon as the attach fails or the wallpaper goes.
static RETIRED: Mutex<Vec<WebviewWindow>> = Mutex::new(Vec::new());

/// Destroy what `RETIRED` holds — through `relay`: this is called from the
/// page's report too, a WebView2 callback (see `relay`).
fn destroy_retired() {
    let windows = RETIRED.lock().map(|mut retired| mem::take(&mut *retired)).unwrap_or_default();
    if windows.is_empty() {
        return;
    }
    log(&format!("{} old wallpaper window(s) taken down: the new ones are on show", windows.len()));
    relay(move || {
        for window in windows {
            let _ = window.destroy();
        }
    });
}

/// Which monitor a layer is on, as its page hears it: the key the monitor
/// is remembered by (`monitor_key`) and the name the tray gives it. The
/// room keeps a screen's own widget cards under that key, so it has to
/// outlive Windows renumbering its displays.
#[derive(Clone, Debug)]
struct Screen {
    key: String,
    name: String,
}

impl Layer {
    /// Nobody can see it — paused, or its window hidden (waiting for its
    /// page's first frame, or retired): no input goes to it, and no keyboard
    /// for it, as for a covered room.
    fn unseen(&self) -> bool {
        self.paused || !self.reveal.shown()
    }

    /// Look at the screen after `after`, unless a look is due sooner anyway.
    fn want_check(&mut self, after: Duration, why: Check) {
        let at = Instant::now() + after;
        if self.check_at.is_none_or(|(due, _)| at <= due) {
            self.check_at = Some((at, why));
        }
    }
}

/// Why the screen over a layer is being looked at.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Check {
    /// It was just uncovered (unlocked, a window moved off it).
    Resumed,
    /// The machine just came out of standby with this layer uncovered.
    Awake,
    /// WebView2's GPU process went away under it.
    GpuLost,
    /// The display came back on.
    DisplayOn,
    /// It was just put up (a first attach, or a re-attach).
    Attached,
    /// The once-a-minute look.
    Routine,
    /// To see whether a repair step worked.
    Repair(u8),
}

impl Check {
    fn describe(self) -> String {
        match self {
            Check::Resumed => "after resuming".into(),
            Check::Awake => "after standby".into(),
            Check::GpuLost => "after losing its GPU process".into(),
            Check::DisplayOn => "after the display came on".into(),
            Check::Attached => "after attaching".into(),
            Check::Routine => "routine".into(),
            Check::Repair(step) => format!("after repair {step}/{LADDER_STEPS}"),
        }
    }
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
    /// The last left press was on bare desktop with the icons shown: it and
    /// its release are Explorer's alone.
    press_to_desktop: bool,
    /// Every monitor's rectangle, with a layer or not: which screen edges
    /// are outer ones (`pushed_against`). A monitor change re-attaches.
    monitors: Vec<RECT>,
    /// Where the pointer was pushed against the screen's edge at the last
    /// move, if it was (see `tell_edges`).
    at_edge: Option<AtEdge>,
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
/// Whether the wallpaper wants taking down and putting up again — a
/// monitor changed shape (resolution, DPI, position) under a layer, a
/// layer's window left the WorkerW, WebView2's browser process died, or
/// the repair ladder ran out of lighter steps — and how soon it may be.
/// Asked through `request_reattach`, which says why in the log; main.rs
/// asks `reattach_due` every 5 s and re-attaches when it says so.
static REATTACH: Mutex<Pacing> = Mutex::new(Pacing::new());
/// The console display as Windows last reported it
/// (`GUID_CONSOLE_DISPLAY_STATE`, see `watch_display`): 0 off, 1 on,
/// 2 dimmed. On until told otherwise.
static DISPLAY: AtomicU32 = AtomicU32::new(1);
static DISPLAY_WATCH: Once = Once::new();
/// Layers (a bit per index) whose frame went with WebView2's GPU process.
/// Set from the `ProcessFailed` handler, on the main thread, which never
/// takes `STATE` (the power thread holds it for a whole tick, and the
/// main thread has the room's painting to get on with) — and taken by the
/// power tick, which looks at the screen once the layer is uncovered.
static FRAME_LOST: AtomicU64 = AtomicU64::new(0);
/// When the repair ladder last asked for a re-attach (see
/// `LADDER_REATTACH_COOLDOWN`). Outlives the attach it was asked in, which
/// is the point.
static LADDER_REATTACHED: Mutex<Option<Instant>> = Mutex::new(None);
/// The step that last brought a lost frame back in this run — a re-show,
/// re-home or reload (0: none yet). Later ladders go from the thaw
/// straight to it (see `ladder_jump`): a failure a reload cures is cured by
/// a reload the next time too, and the steps before it are only seconds of
/// black. Per run, never saved.
static LADDER_CURED: AtomicU8 = AtomicU8::new(0);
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
    /// When the page last answered, what it said about being visible, and
    /// whether it plays a video (a video wallpaper: see `Finding::Video`).
    answered: Instant,
    visible: bool,
    video: bool,
    /// When it was last asked, and how far recovery has gone (0 none, 1
    /// woken, 2 reloaded).
    asked: Option<Instant>,
    recovery: u8,
    /// A page that says it is hidden while nothing covers it: how many
    /// times it has been hidden and shown again, and when the next may be.
    reshows: u8,
    reshow_at: Option<Instant>,
    /// The key check: key-downs sent and key-downs the page counted, as of
    /// the last answer, and how many answers in a row found keys sent that
    /// never arrived.
    keys_sent: u32,
    keys_seen: u32,
    keys_lost: u8,
    /// Whether the page was last found not drawing while on show (see
    /// `drawing_news`): said once when it stops, once when it starts again.
    not_drawing: bool,
}

impl Heartbeat {
    fn new() -> Self {
        Heartbeat {
            answered: Instant::now(),
            visible: true,
            video: false,
            asked: None,
            recovery: 0,
            reshows: 0,
            reshow_at: None,
            keys_sent: 0,
            keys_seen: 0,
            keys_lost: 0,
            not_drawing: false,
        }
    }
}

static HEARTBEATS: Mutex<Vec<Heartbeat>> = Mutex::new(Vec::new());

/// The catcher windows, and the thread whose message loop owns them.
static CATCHERS: Mutex<Vec<isize>> = Mutex::new(Vec::new());
static CATCHER_THREAD: AtomicU32 = AtomicU32::new(0);

/// What a layer's page says is under the pointer (see `PAGE_SCRIPT`).
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(u8)]
enum Under {
    /// Nothing said yet (a page still loading, a fresh attach): treated as
    /// the room, which is what every press was before pages could say.
    Unknown = 0,
    /// The page's own background — bare desktop, where the room has nothing.
    Desktop = 1,
    /// Something of the room's: a card, a tile, the dock, an overlay, a hotspot.
    Room = 2,
    /// A text field: right-clicking it brings its menu (spelling suggestions).
    Text = 3,
}

impl Under {
    fn named(name: Option<&str>) -> Under {
        match name {
            Some("desktop") => Under::Desktop,
            Some("room") => Under::Room,
            Some("text") => Under::Text,
            _ => Under::Unknown,
        }
    }

    fn from_byte(byte: u8) -> Under {
        match byte {
            1 => Under::Desktop,
            2 => Under::Room,
            3 => Under::Text,
            _ => Under::Unknown,
        }
    }
}

/// Layers a page can speak for; more monitors than this are "unknown".
const UNDER_LAYERS: usize = 8;
/// What each layer's page last said is under the pointer, by layer index.
/// Written by the page's binding handler on the main thread, which never
/// takes `STATE`; read by the hooks, which must not wait on anything.
static UNDER: [AtomicU8; UNDER_LAYERS] = [const { AtomicU8::new(0) }; UNDER_LAYERS];
/// What the page found under the last left press it was given, cleared at
/// each press: the hook judged the press by the hover before it, and the
/// release puts the keyboard right if that was stale.
static PRESS_UNDER: AtomicU8 = AtomicU8::new(0);
/// A left press on the room's content while the desktop icons are shown:
/// the catcher answers the hit-test for it and its drag, so Explorer's icon
/// view never sees it — no marquee drawn over the room, no icons dropped
/// from the selection. Cleared when the last button comes up.
static CATCH_PRESS: AtomicBool = AtomicBool::new(false);
/// Whether the catchers are click-through: over bare desktop, where every
/// press is Explorer's to receive (see `catchers_step_aside`).
static STEPPED_ASIDE: AtomicBool = AtomicBool::new(false);
/// The layer the pointer was last over, as the hook saw it.
static POINTER_LAYER: AtomicU32 = AtomicU32::new(NO_LAYER);
/// Whether a desktop icon was under the pointer at the hook's last look
/// (once a frame). The page cannot say so: it is not told of the pointer
/// while it is over an icon.
static OVER_ICON: AtomicBool = AtomicBool::new(false);
/// What of the desktop is under a point (see `State::desk_spot`).
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum DeskSpot {
    /// Not the desktop: another window, the taskbar.
    Elsewhere,
    Bare,
    Icon,
}
/// The last move the frame throttle let by unlooked-at, and the catcher
/// timer that looks at it once the pointer has come to rest there — else a
/// pointer stopping on an icon (or bare desktop) could leave the catchers,
/// and the page's idea of the hover, one move behind.
static RESTING_AT: AtomicU64 = AtomicU64::new(0);
const LOOK_AGAIN_TIMER: usize = 3;
const LOOK_AGAIN_AFTER_MS: u32 = 40;
/// Posted to a catcher by the main thread when a page says what is under
/// the pointer: the input thread, which owns the catchers, brings them in
/// line (`catchers_follow_pointer`).
const WM_CATCHER_RECHECK: u32 = 0x8000 + 0x32;
/// No layer: what `RIGHT_TAKEN` holds while no right press is a page's.
const NO_LAYER: u32 = u32::MAX;
/// The layer a right press on a text field went to (see
/// `State::take_right_press`). Its release follows it whatever happens in
/// between, kept from Explorer too: a lone release reaching Explorer
/// becomes its desktop menu, and a press without its release leaves the
/// icon view waiting to drag.
static RIGHT_TAKEN: AtomicU32 = AtomicU32::new(NO_LAYER);
/// Where and when the last right press given to a page went: for the
/// desktop menu, should the page find no field there after all.
static RIGHT_AT: Mutex<Option<(POINT, Instant)>> = Mutex::new(None);
static MENU_SERIAL: AtomicU32 = AtomicU32::new(0);

/// A text field's menu that a page is drawing, waiting for the pick:
/// WebView2's request, held open by its deferral. Main thread only — the
/// handlers that open and finish it both run there, and COM objects stay
/// on their thread.
struct PendingMenu {
    layer: usize,
    serial: u32,
    offered: Vec<i32>,
    args: ICoreWebView2ContextMenuRequestedEventArgs,
    deferral: ICoreWebView2Deferral,
}

thread_local! {
    static PENDING_MENU: RefCell<Option<PendingMenu>> = const { RefCell::new(None) };
    /// Windows' spell checker for the user's language, made on first use
    /// (`spelling`). Main thread only, like the menus that ask it.
    static SPELLER: RefCell<Option<Option<ISpellChecker>>> = const { RefCell::new(None) };
    /// The input thread's catcher windows, for the hook and the catchers'
    /// own timer — both on that thread, and neither may wait on a lock.
    static OWN_CATCHERS: RefCell<Vec<HWND>> = const { RefCell::new(Vec::new()) };
}

/// The editing items of WebView2's menu for a text field that the page
/// draws. Everything else is left out: its own spelling items (the page
/// asks Windows' spell checker itself, see `spelling` — WebView2 gives
/// them no labels), password import, the emoji panel (which types into the
/// window in front: Explorer), and whatever a later WebView2 may add.
const KEPT_ITEMS: &[&str] = &["undo", "redo", "cut", "copy", "paste", "pasteAndMatchStyle", "selectAll"];

/// Suggestions offered for a misspelt word, at most.
const MAX_SUGGESTIONS: usize = 5;

/// What the page under the pointer said, by layer.
fn page_under(index: usize) -> Under {
    UNDER.get(index).map_or(Under::Unknown, |slot| Under::from_byte(slot.load(Ordering::SeqCst)))
}

/// Whose a left press on the room's bare icon view is. With the desktop
/// icons hidden every press is the room's, as it always was. With them
/// shown the desktop is Explorer's wherever the room has nothing, and a
/// press on the room's content is kept from the icon view (the catcher
/// takes it).
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum PressOwner {
    Room { catch: bool },
    Desktop,
}

fn press_owner(icons_shown: bool, under: Under) -> PressOwner {
    match (icons_shown, under) {
        (false, _) => PressOwner::Room { catch: false },
        (true, Under::Desktop) => PressOwner::Desktop,
        (true, Under::Room | Under::Text) => PressOwner::Room { catch: true },
        // Not known yet: what every press was before the page could say.
        (true, Under::Unknown) => PressOwner::Room { catch: false },
    }
}

/// Whether the catchers step aside (click-through) with this under the
/// pointer. Over bare desktop and its icons every press is Explorer's to
/// receive itself — its menu, the icons, their marquee — and the room has
/// nothing to scroll. Over the room's content the catchers stay: they take
/// its touchpad scrolling, and with the icons shown a press there too
/// (`CATCH_PRESS`).
fn catchers_aside_over(under: Under, over_icon: bool) -> bool {
    over_icon || under == Under::Desktop
}

/// A side of a monitor, as its page names it (`edge_push`).
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Edge {
    Top,
    Right,
    Bottom,
    Left,
}

impl Edge {
    const ALL: [Edge; 4] = [Edge::Top, Edge::Right, Edge::Bottom, Edge::Left];

    fn bit(self) -> u8 {
        1 << self as u8
    }

    fn name(self) -> &'static str {
        match self {
            Edge::Top => "top",
            Edge::Right => "right",
            Edge::Bottom => "bottom",
            Edge::Left => "left",
        }
    }
}

/// The pointer pushed against the screen's edge: the monitor it is on (an
/// index into `State::monitors`) and which of its edges, as `Edge` bits —
/// two in a corner.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
struct AtEdge {
    monitor: usize,
    edges: u8,
}

/// How far in from a screen edge (physical pixels) the pointer still
/// counts as pushed against it: its last row of pixels, or the one before.
const EDGE_REACH: i32 = 1;

/// Where the pointer is pushed against the screen's edge, if it is. Only
/// an outer edge counts — one the pointer cannot cross: where another
/// monitor carries on past it, the pointer just goes on to that monitor.
/// A low-level hook's point is not clamped to the screen yet, so one past
/// every monitor counts as on the nearest, at its edge.
fn pushed_against(pt: POINT, monitors: &[RECT]) -> Option<AtEdge> {
    let on_a_monitor = |point: POINT| monitors.iter().any(|monitor| contains(monitor, point));
    // How far outside a monitor the point is (0 on it).
    let off = |monitor: &RECT| {
        let dx = (monitor.left - pt.x).max(pt.x - (monitor.right - 1)).max(0);
        let dy = (monitor.top - pt.y).max(pt.y - (monitor.bottom - 1)).max(0);
        dx + dy
    };
    let (index, monitor) = monitors
        .iter()
        .enumerate()
        .filter(|(_, monitor)| monitor.right > monitor.left && monitor.bottom > monitor.top)
        .min_by_key(|(_, monitor)| off(monitor))?;
    let POINT { x, y } = clamp_onto(monitor, pt);
    let mut edges = 0;
    if y - monitor.top <= EDGE_REACH && !on_a_monitor(POINT { x, y: monitor.top - 1 }) {
        edges |= Edge::Top.bit();
    }
    if monitor.right - 1 - x <= EDGE_REACH && !on_a_monitor(POINT { x: monitor.right, y }) {
        edges |= Edge::Right.bit();
    }
    if monitor.bottom - 1 - y <= EDGE_REACH && !on_a_monitor(POINT { x, y: monitor.bottom }) {
        edges |= Edge::Bottom.bit();
    }
    if x - monitor.left <= EDGE_REACH && !on_a_monitor(POINT { x: monitor.left - 1, y }) {
        edges |= Edge::Left.bit();
    }
    (edges != 0).then_some(AtEdge { monitor: index, edges })
}

/// The edges the pointer has just arrived at (`Edge` bits): pushed against
/// now and not at the move before, on the same monitor. Staying there is
/// no news, however long it is pushed; leaving and coming back is.
fn edges_arrived(before: Option<AtEdge>, now: Option<AtEdge>) -> u8 {
    match (before, now) {
        (_, None) => 0,
        (Some(before), Some(now)) if before.monitor == now.monitor => now.edges & !before.edges,
        (_, Some(now)) => now.edges,
    }
}

/// Whether Explorer shows the desktop icons. Hiding them (View → Show
/// desktop icons) hides only the list view; `SHELLDLL_DefView` stays.
unsafe fn icons_shown() -> bool {
    let list_view = State::icon_list_window();
    !list_view.is_null() && IsWindowVisible(list_view) != 0
}

/// The input watch's window class (see `start_input_watch`).
const WATCH_CLASS: &str = "MyRoomInputWatch";
/// How often the watch compares what Windows saw with what the hooks saw,
/// and how far behind a hook may be before an event counts as missed.
const WATCH_EVERY_MS: u32 = 500;
const WATCH_GRACE_MS: u64 = 400;
/// The watch acts at most this often.
const WATCH_PAUSE_MS: u64 = 10_000;
/// When the keyboard hook last ran, and a press last reached the mouse hook
/// (`GetTickCount64`) — and the latest key-down and press Windows reported
/// as raw input. A low-level hook that times out once is removed by Windows
/// without a word (since Windows 7); the room then stops hearing keys, or
/// clicks, until the hooks are installed again. Raw input still arrives.
static KEY_HOOK_AT: AtomicU64 = AtomicU64::new(0);
static PRESS_HOOK_AT: AtomicU64 = AtomicU64::new(0);
static RAW_KEY_AT: AtomicU64 = AtomicU64::new(0);
static RAW_PRESS_AT: AtomicU64 = AtomicU64::new(0);
/// When the watch last acted.
static WATCH_ACTED_AT: AtomicU64 = AtomicU64::new(0);
/// The session is locked, as the last power tick found it: the watch stands
/// down (asking the session from the input thread could keep a hook waiting).
static SESSION_LOCKED: AtomicBool = AtomicBool::new(false);

/// Why the hooks are being re-installed.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
#[repr(usize)]
enum Rehook {
    /// Out of standby: a sluggish system right after waking is exactly
    /// when a hook call times out.
    Woke = 1,
    /// Windows saw keys the room should have had, and the keyboard hook
    /// was not called for them.
    KeysMissed = 2,
    /// Windows saw a press the mouse hook was not called for.
    PressMissed = 3,
}

impl Rehook {
    fn from_wparam(value: usize) -> Rehook {
        match value {
            2 => Rehook::KeysMissed,
            3 => Rehook::PressMissed,
            _ => Rehook::Woke,
        }
    }

    fn describe(self) -> &'static str {
        match self {
            Rehook::Woke => "after standby",
            Rehook::KeysMissed => "keys typed for the room never reached the keyboard hook",
            Rehook::PressMissed => "a press never reached the mouse hook",
        }
    }
}

/// Ask the input thread to install the hooks afresh.
fn ask_rehook(why: Rehook) {
    let thread = CATCHER_THREAD.load(Ordering::SeqCst);
    if thread != 0 {
        unsafe { PostThreadMessageW(thread, WM_REHOOK, why as usize, 0) };
    }
}

/// Ask the input thread to look at what is in front, as a window coming to
/// the front does (`desktop_came_to_front`): when the room may take the
/// keys without any window moving — a new attach on show (a re-attach
/// starts without them), the session unlocked (the look the unlock's own
/// foreground change booked found it still locked).
fn ask_front_look() {
    let thread = CATCHER_THREAD.load(Ordering::SeqCst);
    if thread != 0 {
        unsafe { PostThreadMessageW(thread, WM_LOOK_AT_FRONT, 0, 0) };
    }
}

/// What the watch makes of the latest raw input against the hooks' last
/// calls (all `GetTickCount64`), `now`: a hook that has not run since an
/// event Windows saw — given its grace — missed it. A raw event already
/// acted on is not acted on again (`acted`).
fn missed(raw_at: u64, hook_at: u64, acted: u64, now: u64) -> bool {
    raw_at != 0 && raw_at > acted && raw_at > hook_at + WATCH_GRACE_MS && now >= raw_at + WATCH_GRACE_MS
}
/// The attach that is on the desktop (`u32::MAX` while none is): a catcher
/// thread that was still starting up when the wallpaper came down finds
/// out and closes itself, and WebView2 news about a layer already taken
/// down is ignored.
static LIVE_GEN: AtomicU32 = AtomicU32::new(u32::MAX);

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

/// Why an attach failed. What matters to the retries (main.rs) is how far
/// it got: with no desktop to draw in yet, another try costs a lookup —
/// but a layer that could not be made (the WorkerW is there, a webview
/// would not build: WebView2 broken, or mid-update) is windows and
/// WebView2 processes made and destroyed again on every try.
pub enum AttachError {
    /// No WorkerW (an early login, Explorer restarting), or no monitor list.
    Desktop(String),
    /// A layer's window or webview could not be made.
    Layer(String),
}

impl std::fmt::Display for AttachError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter) -> std::fmt::Result {
        match self {
            AttachError::Desktop(message) | AttachError::Layer(message) => formatter.write_str(message),
        }
    }
}

/// Put the room behind the desktop icons of the chosen monitors —
/// `None` means all of them; a list names them by `Monitor::name`, so
/// the rest can keep another wallpaper or a plain picture. A failure
/// leaves nothing behind: windows already made for other monitors are
/// destroyed again (main.rs keeps the wish and tries again) — and nothing
/// in the log but the error, which main.rs says once a minute at most:
/// the attach and its layers are logged once they are all up.
pub fn attach(app: &AppHandle, chosen: Option<&[String]>, policy: PowerPolicy) -> Result<(), AttachError> {
    if is_running() {
        return Ok(());
    }
    let worker = desktop_worker().map_err(AttachError::Desktop)?;
    let monitors = app.available_monitors().map_err(|error| AttachError::Desktop(error.to_string()))?;
    let every_monitor: Vec<RECT> = monitors.iter().map(monitor_rect).collect();
    let primary = app.primary_monitor().ok().flatten().and_then(|monitor| monitor.name().cloned());
    let wanted = |monitor: &tauri::Monitor| match chosen {
        None => true,
        Some(names) => monitor.name().is_some_and(|name| monitor_chosen(names, name)),
    };
    // Numbered among all the monitors, not just the chosen ones: the page
    // names its screen the way the tray's Wallpaper on list does.
    let monitors: Vec<_> = monitors
        .into_iter()
        .enumerate()
        .filter(|(_, monitor)| wanted(monitor))
        .map(|(number, monitor)| {
            let size = *monitor.size();
            let screen = monitor.name().map(|name| Screen {
                key: monitor_key(name),
                name: monitor_label(number + 1, size.width, size.height, primary.as_ref() == Some(name)),
            });
            (monitor, screen)
        })
        .collect();
    watch_display();
    let generation = GENERATION.fetch_add(1, Ordering::SeqCst);
    FRAME_LOST.store(0, Ordering::SeqCst);
    let mut layers: Vec<Layer> = Vec::new();
    for (index, (monitor, screen)) in monitors.iter().enumerate() {
        match make_layer(app, monitor, screen.clone(), index, generation, worker) {
            Ok(layer) => layers.push(layer),
            Err(error) => {
                // The windows made so far would sit in the WorkerW with no
                // one minding them, over the picture, in whatever state
                // they were left. (News of their processes is ignored:
                // `LIVE_GEN` never named this attach.)
                for layer in &layers {
                    let _ = layer.window.destroy();
                }
                // Nor are the windows a re-attach took down kept for later:
                // nothing new is coming to be shown over them.
                destroy_retired();
                return Err(AttachError::Layer(format!("wallpaper-{generation}-{index}: {error}")));
            }
        }
    }
    log(&format!("attaching {} monitor(s) to WorkerW {worker:#x}", layers.len()));
    for (layer, (monitor, _)) in layers.iter().zip(&monitors) {
        let rect = layer.rect;
        log(&format!(
            "{} ({}): window {:#x} at ({},{}) {}x{} insets {}",
            layer.window.label(),
            monitor.name().map(String::as_str).unwrap_or("?"),
            layer.hwnd,
            rect.left,
            rect.top,
            rect.right - rect.left,
            rect.bottom - rect.top,
            strips_text(&layer.strips)
        ));
    }
    // A fresh attach answers every re-attach asked for before it.
    if let Ok(mut pacing) = REATTACH.lock() {
        pacing.attached();
    }
    // No monitor chosen: no new window will be shown over the old ones.
    if layers.is_empty() {
        destroy_retired();
    }
    let catcher_rects: Vec<RECT> = layers.iter().map(|layer| layer.rect).collect();
    *HEARTBEATS.lock().unwrap() = vec![Heartbeat::new(); layers.len()];
    // A new attach's pages have said nothing yet.
    for slot in &UNDER {
        slot.store(Under::Unknown as u8, Ordering::SeqCst);
    }
    PRESS_UNDER.store(Under::Unknown as u8, Ordering::SeqCst);
    CATCH_PRESS.store(false, Ordering::SeqCst);
    OVER_ICON.store(false, Ordering::SeqCst);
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
        press_to_desktop: false,
        monitors: every_monitor,
        at_edge: None,
    });

    LIVE_GEN.store(generation, Ordering::SeqCst);
    start_catchers(catcher_rects, generation);

    // Pause what nobody can see; quiet the room on battery; look at the
    // screen and repair a blank one. Threads of an earlier attach notice
    // the generation moved on and stop.
    thread::spawn(move || {
        let mut ticks = Ticks { last: Instant::now(), locked: session_locked(), display_on: display_on() };
        let mut next = Instant::now() + POWER_CHECK;
        loop {
            // Every second — or sooner, when the desktop came to the front
            // and whatever covered it may have gone (`check_covers_soon`).
            let early = wait_for_tick(next);
            if !early {
                next = Instant::now() + POWER_CHECK;
            }
            let Some(due) = power_tick(generation, &mut ticks, early) else { return };
            if due.is_empty() {
                continue;
            }
            // With no lock held: reading the screen takes a moment, and the
            // hooks (which only try the lock) would drop input meanwhile.
            let looks = due.into_iter().map(|probe| unsafe { look(probe) }).collect();
            if !after_looks(generation, looks) {
                return;
            }
        }
    });

    // Explorer restarts (crash, "Restart Explorer") take the WorkerW with
    // them; re-home the layers in the fresh one. A layer whose window is
    // gone, or has left the WorkerW, is put up again from scratch.
    thread::spawn(move || {
        let mut misplaced_before: Vec<isize> = Vec::new();
        // Said once per absence, not every tick until Explorer is back.
        let mut no_worker_said = false;
        loop {
            thread::sleep(WATCHDOG);
            let Ok(mut guard) = STATE.lock() else { return };
            let Some(state) = guard.as_mut().filter(|state| state.generation == generation) else { return };
            if unsafe { IsWindow(state.worker as HWND) } == 0 {
                let worker = match unsafe { find_worker_w() } {
                    Ok(worker) => worker,
                    Err(why) => {
                        if !mem::replace(&mut no_worker_said, true) {
                            log(&format!("WorkerW {:#x} is gone, and there is no new one yet: {why}", state.worker));
                        }
                        continue;
                    }
                };
                no_worker_said = false;
                log(&format!("WorkerW {:#x} is gone; re-homing the layers in {worker:#x}", state.worker));
                move_to_worker(state, worker, None);
                misplaced_before.clear();
                continue;
            }
            // Counted when seen on two ticks running: a re-home (above, or
            // the repair ladder's) moves the window on the main thread a
            // moment after the WorkerW it is meant for was written down.
            let mut misplaced = Vec::new();
            for layer in &state.layers {
                if let Some(problem) = unsafe { misplaced_by(layer.hwnd, state.worker) } {
                    if misplaced_before.contains(&layer.hwnd) {
                        request_reattach(&format!("{}: {problem}", layer.window.label()));
                    }
                    misplaced.push(layer.hwnd);
                }
            }
            misplaced_before = misplaced;
        }
    });
    Ok(())
}

/// A monitor's screen rectangle, in physical pixels.
fn monitor_rect(monitor: &tauri::Monitor) -> RECT {
    let (position, size) = (*monitor.position(), *monitor.size());
    RECT {
        left: position.x,
        top: position.y,
        right: position.x + size.width as i32,
        bottom: position.y + size.height as i32,
    }
}

/// One monitor's layer: its window made, parented into `worker` over the
/// monitor, and watched for WebView2's processes failing. A window that
/// cannot be placed is destroyed again rather than left about.
fn make_layer(
    app: &AppHandle,
    monitor: &tauri::Monitor,
    screen: Option<Screen>,
    index: usize,
    generation: u32,
    worker: isize,
) -> Result<Layer, String> {
    let position = *monitor.position();
    let size = *monitor.size();
    let work = monitor.work_area();
    let scale = monitor.scale_factor();
    // Strips covered by the taskbar and app bars on each edge, in CSS
    // pixels, so the app letterboxes into the visible band.
    let monitor_rect = monitor_rect(monitor);
    let work_rect = RECT {
        left: work.position.x,
        top: work.position.y,
        right: work.position.x + work.size.width as i32,
        bottom: work.position.y + work.size.height as i32,
    };
    let strips = unsafe { strips_now(&monitor_rect, &work_rect, scale) };
    let gate = Arc::new(Gate::default());
    gate.tell(&layer_push(&strips, scale, screen.as_ref()));
    let load_gate = gate.clone();

    let label = format!("wallpaper-{generation}-{index}");
    let reveal = Arc::new(Reveal::new(&label));
    let load_reveal = reveal.clone();
    let window = WebviewWindowBuilder::new(app, &label, WebviewUrl::External(room_url()?))
        .title("MyRoom wallpaper")
        .decorations(false)
        .shadow(false)
        .skip_taskbar(true)
        .focused(false)
        .resizable(false)
        .visible(false)
        // See-through: wherever the page paints nothing, Windows' own
        // wallpaper shows — clear mode's modules float over the desktop
        // picture, Spotlight's cross-fades and all. The room paints its own
        // opaque room over it. Alpha 0 becomes WebView2's default background
        // (`DefaultBackgroundColor`) from creation on; the window itself is
        // filled black (no alpha there), but inside the desktop's WorkerW
        // that fill never reaches the screen — WebView2's composited visual
        // is all that does. Not `.transparent(true)`: on Windows that only
        // adds a blur-behind and a software-drawn surface, which a window
        // inside the WorkerW has no use for.
        .background_color(tauri::window::Color(0, 0, 0, 0))
        .additional_browser_args(&crate::browser_args())
        .on_page_load(move |window, payload| {
            if payload.event() != PageLoadEvent::Finished {
                return;
            }
            // WebView2 says so on the main thread: see `relay`.
            let load_gate = load_gate.clone();
            let load_reveal = load_reveal.clone();
            relay(move || {
                // As things are now, not as they were when the layer was made.
                load_gate.tell_again(&window);
                // What is under the pointer, for the hooks (see `PAGE_SCRIPT`).
                // The browser's own context menu never shows: `watch_page`
                // turns a text field's into one the page draws, and drops
                // the rest (right-clicks elsewhere are Explorer's).
                protocol(&window, "Runtime.addBinding", json!({ "name": HOST_BINDING }));
                let _ = window.eval(PAGE_SCRIPT);
                emulate_focus(&window);
                // A page that loads while its layer is frozen (a renderer
                // replaced behind a cover, see `watch_processes`) is
                // parked again rather than left running unseen — once it
                // has painted: a window waiting for its page's first frame
                // is not paused (see `power_tick`), or it never would.
                if load_gate.frozen.load(Ordering::SeqCst) && load_reveal.shown() {
                    set_frozen(&window, &load_gate, true);
                }
            });
        })
        .build()
        .map_err(|error| error.to_string())?;
    let hwnd = match window.hwnd() {
        Ok(hwnd) => hwnd.0 as isize,
        Err(error) => {
            let _ = window.destroy();
            return Err(error.to_string());
        }
    };
    // Placed, not shown: on show once its page has painted (`Reveal`).
    unsafe {
        SetParent(hwnd as HWND, worker as HWND);
        place(hwnd, worker, position.x, position.y, size.width as i32, size.height as i32, false);
    }
    reveal.placed(hwnd);
    watch_processes(&window, gate.clone(), reveal.clone(), index, generation);
    watch_page(&window, reveal.clone(), index, generation);
    let now = Instant::now();
    Ok(Layer {
        window,
        hwnd,
        rect: monitor_rect,
        work: work_rect,
        strips,
        scale,
        paused: false,
        paused_since: None,
        deep: false,
        gate,
        // Looked at once it has had time to load: a re-attach's result is
        // seen (and logged), not taken on trust for a minute.
        check_at: Some((now + CHECK_AFTER_ATTACH, Check::Attached)),
        checked_at: now,
        repair: 0,
        spent_at: None,
        frame_at_risk: false,
        frame_lost: false,
        slept: false,
        seen: Finding::Room,
        covered_look_owed: false,
        covered_look_at: None,
        covered_looked_at: now,
        keys_sent: Arc::new(AtomicU32::new(0)),
        reshaped: None,
        screen,
        reveal,
    })
}

/// The room's address: what every layer loads, and what a reload falls
/// back to (see `reload`).
fn room_url() -> Result<tauri::Url, String> {
    format!("{}/#/room", crate::APP_URL).parse::<tauri::Url>().map_err(|error| error.to_string())
}

/// Move every layer into `worker` — the desktop's new WorkerW: Explorer
/// restarted, or handed out another one — and write it down as theirs.
/// `except`: a layer that is being re-homed already (the ladder's step 3).
fn move_to_worker(state: &mut State, worker: isize, except: Option<isize>) {
    state.worker = worker;
    for layer in state.layers.iter().filter(|layer| Some(layer.hwnd) != except) {
        rehome(layer, worker);
    }
}

/// What a power tick remembers from the one before.
struct Ticks {
    /// When it ran: a long gap since then is standby (see `STANDBY_GAP`).
    last: Instant,
    /// Whether the session was locked.
    locked: bool,
    /// Whether the display was on (see `watch_display`).
    display_on: bool,
}

/// One power tick, under the lock: pause what nobody can see, keep the
/// insets and the heartbeats going, notice standby, the lock screen and
/// the display going off and on — and say which layers are due a look at
/// the screen, which the caller takes once the lock is let go. `None`
/// once this attach is over.
fn power_tick(generation: u32, ticks: &mut Ticks, early: bool) -> Option<Vec<Probe>> {
    let now = Instant::now();
    let gap = now.duration_since(ticks.last);
    ticks.last = now;
    // Asked before the lock is taken: it calls into the session manager,
    // and the hooks drop input for as long as the lock is held.
    let locked = session_locked();
    let Ok(mut guard) = STATE.lock() else { return None };
    let state = guard.as_mut().filter(|state| state.generation == generation)?;
    let unlocked = ticks.locked && !locked;
    if locked != ticks.locked {
        ticks.locked = locked;
        log(if locked { "session locked" } else { "session unlocked" });
    }
    SESSION_LOCKED.store(locked, Ordering::SeqCst);
    if unlocked {
        ask_front_look();
    }
    // A display that is off shows nothing to look at — what a capture
    // reads then is no evidence about the room — so while it is off there
    // are no looks, no reshows and no repairs; once it is on again, every
    // uncovered layer is looked at.
    let display_on = display_on();
    let display_back = display_on && !ticks.display_on;
    if display_on != ticks.display_on {
        ticks.display_on = display_on;
        log(if display_on { "display on" } else { "display off" });
    }
    if locked {
        // The hook sees nothing on the lock screen, so a key let go
        // there (the L of Win+L) would count as still held.
        forget_keys_down();
    }
    // Asleep is not silent. Hours of Modern Standby once counted as a page
    // not answering ("no answer for 70997 s") and set off a wake and a
    // reload in the middle of the system waking up.
    let awake = gap >= STANDBY_GAP;
    if awake {
        log(&format!("awake after {} s (asleep, or held back); heartbeats restarted", gap.as_secs()));
        ask_rehook(Rehook::Woke);
    }
    let mut due = Vec::new();
    let mut beats = HEARTBEATS.lock().ok();
    for (index, layer) in state.layers.iter_mut().enumerate() {
        // Bars come and go (a dock that isn't running yet, an auto-hide
        // taskbar): keep the insets true to the current work area. A whole
        // monitor changing shape re-attaches — but not on the lock screen,
        // where displays power down and up, and only once the new shape
        // has held (see `reshape_settled`).
        // A strip counts while its bar can be seen, and Show desktop hides
        // one without a word to anybody (src/edges.rs): looked at on every
        // tick, the early ones after the desktop came to the front included.
        if locked {
            layer.reshaped = None;
        } else if let Some((rect, work)) = unsafe { monitor_of(layer.hwnd) } {
            // An early tick is no measure of a new shape: that has to hold
            // for `RESHAPE_TICKS` whole seconds, not a few quick looks.
            if !early && reshape_settled(&layer.rect, &rect, &mut layer.reshaped) {
                // A monitor change, like main.rs's: not held back by the pace.
                request_reattach_now(&format!(
                    "{}: its monitor is now {}, was {}",
                    layer.window.label(),
                    rect_text(&rect),
                    rect_text(&layer.rect)
                ));
            } else if same_rect(&rect, &layer.rect) {
                layer.work = work;
                let strips = unsafe { strips_now(&rect, &work, layer.scale) };
                if strips != layer.strips {
                    layer.strips = strips;
                    let push = layer_push(&strips, layer.scale, layer.screen.as_ref());
                    layer.gate.tell(&push);
                    let _ = layer.window.eval(&push);
                    log(&format!("{}: insets now {}", layer.window.label(), strips_text(&strips)));
                }
            }
        }
        let cover = if locked { Cover::Fullscreen } else { unsafe { cover_of(&layer.rect, &layer.work, layer.hwnd) } };
        let covered = !display_on || match cover {
            Cover::Fullscreen => locked || state.policy.pause_fullscreen,
            Cover::Maximized => state.policy.pause_maximized,
            Cover::None => false,
        };
        // A window waiting for its page's first frame (just put up, or
        // reloaded) is not paused, covered or not: a page parked at the
        // breakpoint never paints, and would be shown unpainted. It is
        // paused once it is on show.
        let painting = layer.reveal.waiting();
        let pause = covered && !painting;
        // How long it had been paused, when this tick uncovers it.
        let mut resumed_after = None;
        if pause != layer.paused {
            if !pause && !covered {
                resumed_after = layer.paused_since.map(|since| now.saturating_duration_since(since));
            }
            layer.paused = pause;
            layer.paused_since = pause.then(Instant::now);
            let what = if pause && !display_on {
                "frozen (display off)".into()
            } else if pause {
                format!("frozen ({cover:?}{})", if locked { ", locked" } else { "" })
            } else if covered {
                "left running behind its cover until its page has painted".into()
            } else {
                "resumed".into()
            };
            log(&format!("{}: {what}", layer.window.label()));
            if pause {
                set_frozen(&layer.window, &layer.gate, true);
            } else {
                // Wake in the reverse order: resumed and visible first,
                // then its animations set going again.
                if layer.deep {
                    layer.deep = false;
                    set_suspended(&layer.window, &layer.gate, false);
                }
                set_frozen(&layer.window, &layer.gate, false);
                // Then see that it really is back: a frozen page cannot
                // repaint, and the frame it was keeping may be gone.
                if !covered {
                    layer.check_at = Some((now + CHECK_AFTER_RESUME, Check::Resumed));
                }
            }
        } else if pause && !layer.deep && state.policy.unload_when_covered && layer.paused_since.is_some_and(|since| since.elapsed() >= deep_suspend_after()) {
            layer.deep = true;
            log(&format!("{}: suspended (covered for {} s)", layer.window.label(), deep_suspend_after().as_secs()));
            set_suspended(&layer.window, &layer.gate, true);
        }
        // Covered or not: a layer that slept, sat behind a dark display or
        // under a long pause is a reason to start its spent ladder over
        // once it is uncovered.
        if risks_the_frame(awake, display_on, resumed_after) {
            layer.frame_at_risk = true;
        }
        // Covered or not: what a layer wakes into after standby or a dark
        // display is judged at its first look (see `Layer::slept`).
        if awake || !display_on {
            layer.slept = true;
        }
        // Its page never said it painted: shown anyway, whatever it holds.
        if layer.reveal.overdue() {
            layer.reveal.show(None);
        }
        if fake_blank_due() {
            // The diagnostic's look (see `fake_blank_due`), wherever the layer is.
            // Booked for this tick's `now` (`want_check` books from the
            // moment it is asked, a little after it, so never due yet).
            if pause {
                layer.covered_look_owed = true;
            } else if layer.check_at.is_none_or(|(at, _)| at > now) {
                layer.check_at = Some((now, Check::Routine));
            }
        }
        if let Some(beat) = beats.as_mut().and_then(|beats| beats.get_mut(index)) {
            if pause || awake {
                // A paused page cannot answer, nor a sleeping one; its
                // clock starts on waking.
                beat.answered = now;
                beat.asked = None;
            }
            // A retired layer is on its way out: its re-attach replaces it.
            if !pause && !layer.reveal.retired() {
                watch_alive(index, layer, beat, display_on);
            }
        }
        // Looked at only while it can be seen: never paused, never locked,
        // never with the display off, never while its window is hidden (a
        // look would see the desktop's own picture there and take it for
        // the room). What comes up meanwhile (a GPU loss, a look already
        // booked) waits until it can be.
        let shown = layer.reveal.shown();
        if !pause && !locked && display_on && shown {
            if display_back {
                layer.check_at = Some((now + CHECK_AFTER_RESUME, Check::DisplayOn));
            }
            if awake {
                layer.want_check(CHECK_AFTER_RESUME, Check::Awake);
            }
            if take_frame_lost(index) {
                layer.frame_lost = true;
                // Also for a later un-pause: a cover that comes before
                // this look replaces it with the look after resuming.
                layer.frame_at_risk = true;
                layer.want_check(CHECK_AFTER_RESUME, Check::GpuLost);
            }
            if layer.check_at.is_none() && now.duration_since(layer.checked_at) >= CHECK_EVERY {
                layer.check_at = Some((now, Check::Routine));
            }
            if let Some((_, why)) = layer.check_at.filter(|(at, _)| now >= *at) {
                layer.check_at = None;
                layer.checked_at = now;
                let video = beats.as_ref().and_then(|beats| beats.get(index)).is_some_and(|beat| beat.video);
                due.push(Probe {
                    index,
                    hwnd: layer.hwnd,
                    rect: layer.rect,
                    why,
                    repair: layer.repair,
                    video,
                    frame_lost: layer.frame_lost,
                    covered: false,
                });
            }
        }
        // Covered when it wakes, the screen shows the window over it, not
        // the room: its own window is asked instead (`sample_window`), so a
        // picture lost to standby is put right before anyone uncovers it.
        // The owner's windows stay maximized for hours, and a glance at the
        // desktop shorter than `CHECK_AFTER_RESUME` never got a look — the
        // black stayed (2026-10-15). Uncovered first, the look after
        // resuming does it instead.
        // Its GPU process gone while covered is the same worry (the bit stays
        // for the look after resuming to take); so is a long time unlooked-at.
        let gpu_gone = FRAME_LOST.load(Ordering::SeqCst) & (1u64 << (index % 64)) != 0;
        if awake || display_back || (pause && gpu_gone) || layer.covered_looked_at.elapsed() >= covered_look_every() {
            layer.covered_look_owed = true;
        }
        if !pause {
            layer.covered_look_owed = false;
            layer.covered_look_at = None;
        } else if layer.covered_look_owed && !locked && display_on && shown {
            match layer.covered_look_at {
                None => layer.covered_look_at = Some(now + COVERED_LOOK_AFTER),
                Some(at) if now >= at => {
                    layer.covered_look_owed = false;
                    layer.covered_look_at = None;
                    layer.covered_looked_at = now;
                    // A see-through (clear-mode) page is looked at too: printed
                    // off screen it shows the desktop picture behind it, never
                    // flat black (desktop.log: ~115 healthy covered looks of the
                    // owner's clear room read the picture's colours), so a
                    // BLANK there is a real lost frame.
                    let video = beats.as_ref().and_then(|beats| beats.get(index)).is_some_and(|beat| beat.video);
                    due.push(Probe {
                        index,
                        hwnd: layer.hwnd,
                        rect: layer.rect,
                        why: if layer.slept {
                            Check::Awake
                        } else if gpu_gone {
                            Check::GpuLost
                        } else {
                            Check::Routine
                        },
                        repair: layer.repair,
                        video,
                        frame_lost: layer.frame_lost || gpu_gone,
                        covered: true,
                    });
                }
                Some(_) => {}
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
    Some(due)
}

/// Whether a layer's GPU process went away since it was last asked (and
/// forget it: the look it calls for is booked).
fn take_frame_lost(index: usize) -> bool {
    let bit = 1u64 << (index % 64);
    FRAME_LOST.fetch_and(!bit, Ordering::SeqCst) & bit != 0
}

/// Ask the app to take the wallpaper down and put it up again (main.rs
/// looks every 5 s), saying why in the log — once: the same reason seen
/// on every tick until then is not news. Paced (see `Pacing`).
fn request_reattach(why: &str) {
    ask_reattach(why, false);
}

/// The same for a monitor that changed shape, which is not paced: the
/// layers sit wrong until it is done, and it cures itself (the new layers
/// fit), where a failure that every attach brings back would not.
fn request_reattach_now(why: &str) {
    ask_reattach(why, true);
}

fn ask_reattach(why: &str, now: bool) {
    let Ok(mut pacing) = REATTACH.lock() else { return };
    let at = Instant::now();
    if !pacing.request(now, at) {
        return;
    }
    let wait = if now { Duration::ZERO } else { pacing.wait(at) };
    if wait.is_zero() {
        log(&format!("re-attach needed: {why}"));
    } else {
        log(&format!(
            "re-attach needed: {why} — in {} s ({} re-attaches in a row lately)",
            wait.as_secs(),
            pacing.streak
        ));
    }
}

/// Whether the app should re-attach now — main.rs asks every 5 s: one was
/// asked for, and its pace lets it go.
pub fn reattach_due() -> bool {
    REATTACH.lock().map(|mut pacing| pacing.grant(Instant::now())).unwrap_or(false)
}

/// The pace of re-attaches. Without one, a WebView2 browser process that
/// dies after every attach, or a misplaced window that every attach
/// brings back, re-attached every five to ten seconds for ever — every
/// WebView2 process of the room churned each time. So the first request
/// goes at once and each further one waits `REATTACH_BACKOFF_FIRST` after
/// the one before, doubling up to `REATTACH_BACKOFF_MAX`, and stays there.
/// The pace starts over only for a request made `REATTACH_QUIET` or more
/// after the last re-attach: a failure that takes that long to come back
/// is a new one. Not when a look finds the room — the look 10 s after
/// every attach did, so a failure that came back half a minute after each
/// attach was re-attached every half minute for ever — and not when a
/// request has merely waited out a long pace. Times are passed in, for
/// the tests.
struct Pacing {
    /// A request not yet granted, and whether it goes without waiting.
    pending: Option<bool>,
    /// When the last paced request was granted, and how many were in a row.
    granted: Option<Instant>,
    streak: u32,
}

impl Pacing {
    const fn new() -> Self {
        Pacing { pending: None, granted: None, streak: 0 }
    }

    /// Note a request made `at` (`unpaced`: it goes without waiting); true
    /// when that is news — none was waiting, or this one may not wait and
    /// that one could.
    fn request(&mut self, unpaced: bool, at: Instant) -> bool {
        let quiet = self.granted.is_some_and(|granted| at.saturating_duration_since(granted) >= REATTACH_QUIET);
        if self.pending.is_none() && quiet {
            self.streak = 0;
        }
        let before = self.pending;
        self.pending = Some(unpaced || before == Some(true));
        before != self.pending
    }

    /// How long a paced request still has to wait.
    fn wait(&self, now: Instant) -> Duration {
        match self.granted {
            Some(at) if self.streak > 0 => reattach_backoff(self.streak).saturating_sub(now.saturating_duration_since(at)),
            _ => Duration::ZERO,
        }
    }

    /// Grant the waiting request, if its time has come.
    fn grant(&mut self, now: Instant) -> bool {
        let Some(unpaced) = self.pending else { return false };
        if !unpaced && !self.wait(now).is_zero() {
            return false;
        }
        self.pending = None;
        if !unpaced {
            self.streak = self.streak.saturating_add(1);
            self.granted = Some(now);
        }
        true
    }

    /// A fresh attach answers every request made before it.
    fn attached(&mut self) {
        self.pending = None;
    }
}

/// How long the request after the `streak`-th paced re-attach in a row
/// waits: 10 s, then twice that each time, up to 10 min. (main.rs paces
/// its retries of an attach whose layers would not build the same way.)
pub fn reattach_backoff(streak: u32) -> Duration {
    (REATTACH_BACKOFF_FIRST * 2u32.pow(streak.saturating_sub(1).min(16))).min(REATTACH_BACKOFF_MAX)
}

fn same_rect(a: &RECT, b: &RECT) -> bool {
    a.left == b.left && a.top == b.top && a.right == b.right && a.bottom == b.bottom
}

fn rect_text(rect: &RECT) -> String {
    format!("({},{}) {}x{}", rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top)
}

/// Whether a monitor's rectangle has really changed from the one its
/// layer was attached to: different, and the same difference for
/// `RESHAPE_TICKS` ticks running (`pending` carries it from tick to tick).
/// A display waking from standby can pass through another shape for a
/// moment, and that alone once re-attached every layer — silently.
fn reshape_settled(attached: &RECT, seen: &RECT, pending: &mut Option<(RECT, u8)>) -> bool {
    if same_rect(attached, seen) {
        *pending = None;
        return false;
    }
    let ticks = match *pending {
        Some((rect, ticks)) if same_rect(&rect, seen) => ticks.saturating_add(1),
        _ => 1,
    };
    *pending = Some((*seen, ticks));
    ticks >= RESHAPE_TICKS
}

/// What, if anything, is wrong with where a layer's window is: gone, or
/// no longer inside the WorkerW it was put in. The parent is asked of
/// `GetAncestor(GA_PARENT)`: the window keeps its top-level style inside
/// the WorkerW, and for a window without `WS_CHILD` `GetParent` does not
/// answer with the window it sits in.
unsafe fn misplaced_by(hwnd: isize, worker: isize) -> Option<String> {
    if IsWindow(hwnd as HWND) == 0 {
        return Some(format!("its window {hwnd:#x} is gone"));
    }
    let parent = GetAncestor(hwnd as HWND, GA_PARENT);
    (parent as isize != worker).then(|| {
        format!("its window {hwnd:#x} sits in {:#x} ({}), not WorkerW {worker:#x}", parent as isize, window_name(parent))
    })
}

/// Put a layer's window (back) inside `worker`, over its monitor. On the
/// main thread, which owns the window; hidden while it moves, because a
/// window between parents flashes at its own coordinates over the desktop
/// otherwise (`place` shows it again — if it was on show: one still waiting
/// for its page's first frame, or retired, stays hidden).
fn rehome(layer: &Layer, worker: isize) {
    let (hwnd, rect, reveal) = (layer.hwnd, layer.rect, layer.reveal.clone());
    let _ = layer.window.run_on_main_thread(move || unsafe {
        ShowWindow(hwnd as HWND, SW_HIDE);
        SetParent(hwnd as HWND, worker as HWND);
        place(hwnd, worker, rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top, reveal.shown());
    });
}

/// A layer due a look at the screen, with what the look needs — gathered
/// under the lock, used once it is let go.
struct Probe {
    index: usize,
    hwnd: isize,
    rect: RECT,
    why: Check,
    /// How far the repair ladder had gone.
    repair: u8,
    /// Whether its page last said it plays a video, and whether its GPU
    /// process went since a look last found the room.
    video: bool,
    frame_lost: bool,
    /// Covered: looked at through its own window, not the screen.
    covered: bool,
}

impl Probe {
    fn finding(&self, verdict: Verdict) -> Finding {
        finding(verdict, self.video, self.frame_lost)
    }
}

/// What a look found (`None`: the screen could not be read), and — when
/// the ladder's next step is the re-home — the WorkerW to re-home in,
/// found before the lock is taken again (`find_worker_w` may wait on
/// Explorer for a second, and the hooks would drop input meanwhile).
struct Look {
    probe: Probe,
    verdict: Option<Verdict>,
    worker: Option<isize>,
    /// For the first black look of a failure: the windows inside the layer's
    /// window, as one line (see `window_tree`).
    tree: Option<String>,
}

unsafe fn look(probe: Probe) -> Look {
    let cells = if probe.covered { sample_window(probe.hwnd, &probe.rect) } else { sample_screen(probe.hwnd, &probe.rect) };
    let mut verdict = cells.map(|cells| judge(&cells));
    if take_fake_blank() {
        log("MYROOM_FAKE_BLANK_SECS: this look is made to read BLANK, whatever is on screen");
        verdict = Some(Verdict::Flat { colour: [0, 0, 0], percent: 100 });
    }
    let lost = verdict.is_some_and(|verdict| probe.finding(verdict) == Finding::Lost);
    let rehome_next = lost && ladder_next(probe.repair) == Some(STEP_REHOME);
    let worker = if rehome_next { find_worker_w().ok() } else { None };
    // What is left inside the window says where its picture went — evidence
    // for next time; the repair's own looks need not repeat it.
    let tree = (lost && !matches!(probe.why, Check::Repair(_))).then(|| window_tree(probe.hwnd));
    Look { probe, verdict, worker, tree }
}

/// The windows inside a layer's window — WebView2's, from its browser and
/// GPU processes — as one log line: class, rectangle, visibility, process.
/// None of these calls sends the window a message, so a hung process
/// cannot stall the power thread.
unsafe fn window_tree(hwnd: isize) -> String {
    unsafe extern "system" fn visit(child: HWND, lparam: LPARAM) -> i32 {
        let out = &mut *(lparam as *mut Vec<String>);
        let mut rect: RECT = mem::zeroed();
        GetWindowRect(child, &mut rect);
        let mut pid = 0u32;
        GetWindowThreadProcessId(child, &mut pid);
        out.push(format!(
            "{} {:#x} {}{} pid {pid}",
            class_name(child),
            child as isize,
            rect_text(&rect),
            if IsWindowVisible(child) != 0 { "" } else { " hidden" }
        ));
        1
    }
    let mut out: Vec<String> = Vec::new();
    EnumChildWindows(hwnd as HWND, Some(visit), &mut out as *mut Vec<String> as LPARAM);
    if out.is_empty() { "no child windows".into() } else { out.join("; ") }
}

/// What a covered layer's own window holds, as `sample_screen`'s grid
/// (every cell the room's): `PrintWindow` with `PW_RENDERFULLCONTENT`
/// renders the window's WebView2 composition however much lies over it — a
/// picture lost to standby comes back pure black, a room in its colours
/// (2026-10-15, captured both ways while covered). It sends the window a
/// message, which the main thread answers: asked from a thread of its own
/// and waited for `CAPTURE_TIMEOUT` at most, so a busy main thread costs a
/// look, never the power thread. Called with no lock held — the main
/// thread's script callbacks may be waiting for `HEARTBEATS`.
unsafe fn sample_window(layer: isize, rect: &RECT) -> Option<Vec<Option<[u8; 3]>>> {
    let (width, height) = (rect.right - rect.left, rect.bottom - rect.top);
    if width <= 0 || height <= 0 {
        return None;
    }
    let (sender, answer) = mpsc::channel();
    thread::Builder::new()
        .name("window look".into())
        .spawn(move || {
            let _ = sender.send(unsafe { capture_window(layer, width, height) });
        })
        .ok()?;
    let pixels = answer.recv_timeout(CAPTURE_TIMEOUT).ok().flatten()?;
    Some(pixels.into_iter().map(Some).collect())
}

/// A window's full content, printed into a bitmap its size, shrunk to the
/// sample grid (`shrink`).
unsafe fn capture_window(hwnd: isize, width: i32, height: i32) -> Option<Vec<[u8; 3]>> {
    let screen = GetDC(ptr::null_mut());
    if screen.is_null() {
        return None;
    }
    let canvas = CreateCompatibleDC(screen);
    let bitmap = CreateCompatibleBitmap(screen, width, height);
    let mut pixels = None;
    if !canvas.is_null() && !bitmap.is_null() {
        let previous = SelectObject(canvas, bitmap);
        if PrintWindow(hwnd as HWND, canvas, PW_RENDERFULLCONTENT) != 0 {
            pixels = shrink(canvas, 0, 0, width, height);
        }
        SelectObject(canvas, previous);
    }
    if !bitmap.is_null() {
        DeleteObject(bitmap);
    }
    if !canvas.is_null() {
        DeleteDC(canvas);
    }
    ReleaseDC(ptr::null_mut(), screen);
    pixels
}

/// What is on screen over a layer's monitor, as a grid of
/// `SAMPLE_COLUMNS` × `SAMPLE_ROWS` cell averages — `None` for a cell
/// whose centre shows something other than the desktop (a window lying
/// over part of the room is not the room). `None` altogether when the
/// screen cannot be read.
///
/// Read off the screen (`GetDC(NULL)`: what DWM composed, the pixels
/// people see), never asked of our own window: `PrintWindow` sends the
/// window a message and waits for the main thread, whose script callbacks
/// wait for `HEARTBEATS` — held by the power thread for a whole tick.
/// Called with no lock held.
unsafe fn sample_screen(layer: isize, rect: &RECT) -> Option<Vec<Option<[u8; 3]>>> {
    let (width, height) = (rect.right - rect.left, rect.bottom - rect.top);
    if width <= 0 || height <= 0 {
        return None;
    }
    let pixels = shrink_screen(rect)?;
    // Neighbouring cells mostly land on the same window; ask about each once.
    let mut last: Option<(HWND, bool)> = None;
    let cells = pixels
        .into_iter()
        .enumerate()
        .map(|(cell, colour)| {
            let (column, row) = (cell as i32 % SAMPLE_COLUMNS, cell as i32 / SAMPLE_COLUMNS);
            let centre = POINT {
                x: rect.left + (2 * column + 1) * width / (2 * SAMPLE_COLUMNS),
                y: rect.top + (2 * row + 1) * height / (2 * SAMPLE_ROWS),
            };
            let hit = WindowFromPoint(centre);
            let desktop = match last {
                Some((seen, desktop)) if seen == hit => desktop,
                _ => desktop_window(hit, layer),
            };
            last = Some((hit, desktop));
            desktop.then_some(colour)
        })
        .collect();
    Some(cells)
}

/// The screen under `rect`, shrunk to the sample grid — `HALFTONE`
/// averages each cell's patch — as RGB, row by row from the top.
unsafe fn shrink_screen(rect: &RECT) -> Option<Vec<[u8; 3]>> {
    let screen = GetDC(ptr::null_mut());
    if screen.is_null() {
        return None;
    }
    let pixels = shrink(screen, rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top);
    ReleaseDC(ptr::null_mut(), screen);
    pixels
}

/// A part of `source` (`x`, `y`, `width` × `height`) as the sample grid:
/// `SAMPLE_COLUMNS` × `SAMPLE_ROWS` cell averages (HALFTONE), top row first.
unsafe fn shrink(source: HDC, x: i32, y: i32, width: i32, height: i32) -> Option<Vec<[u8; 3]>> {
    let memory = CreateCompatibleDC(source);
    let mut info: BITMAPINFO = mem::zeroed();
    info.bmiHeader = BITMAPINFOHEADER {
        biSize: mem::size_of::<BITMAPINFOHEADER>() as u32,
        biWidth: SAMPLE_COLUMNS,
        biHeight: -SAMPLE_ROWS, // negative: top row first
        biPlanes: 1,
        biBitCount: 32,
        biCompression: BI_RGB,
        ..Default::default()
    };
    let mut bits: *mut c_void = ptr::null_mut();
    let bitmap = if memory.is_null() {
        ptr::null_mut()
    } else {
        CreateDIBSection(memory, &info, DIB_RGB_COLORS, &mut bits, ptr::null_mut(), 0)
    };
    let mut pixels = None;
    if !bitmap.is_null() && !bits.is_null() {
        let previous = SelectObject(memory, bitmap);
        SetStretchBltMode(memory, HALFTONE);
        SetBrushOrgEx(memory, 0, 0, ptr::null_mut()); // HALFTONE wants its brush origin set
        // Plain SRCCOPY. `CAPTUREBLT` would add layered windows — of which
        // the room is none (only the catchers are, at alpha 1) — and makes
        // the cursor blink on every GDI capture of the screen.
        let copied = StretchBlt(memory, 0, 0, SAMPLE_COLUMNS, SAMPLE_ROWS, source, x, y, width, height, SRCCOPY);
        GdiFlush();
        if copied != 0 {
            let raw = std::slice::from_raw_parts(bits as *const u8, (SAMPLE_COLUMNS * SAMPLE_ROWS * 4) as usize);
            pixels = Some(raw.chunks_exact(4).map(|bgrx| [bgrx[2], bgrx[1], bgrx[0]]).collect());
        }
        SelectObject(memory, previous);
    }
    if !bitmap.is_null() {
        DeleteObject(bitmap);
    }
    if !memory.is_null() {
        DeleteDC(memory);
    }
    pixels
}

/// Whether the window under a sample point is the desktop — and so shows
/// the room, if the room is there: Explorer's desktop windows (icons draw
/// over the room), a catcher (all but invisible), or the layer itself and
/// WebView2's windows inside it. Anything else (an app, the taskbar) lies
/// over the room. `WindowFromPoint` sends no message to another thread's
/// windows, so asking from the power thread waits on no one.
unsafe fn desktop_window(hit: HWND, layer: isize) -> bool {
    if hit.is_null() {
        return false;
    }
    if hit as isize == layer || IsChild(layer as HWND, hit) != 0 {
        return true;
    }
    matches!(class_name(hit).as_str(), "Progman" | "WorkerW" | "SHELLDLL_DefView" | "SysListView32" | CATCHER_CLASS)
}

/// What a look at the screen over a layer found.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Verdict {
    /// Too little of the monitor shows the desktop (windows lie over it) to tell.
    Inconclusive { considered: usize, total: usize },
    /// One flat colour (`percent` of the cells near it). Whether that is
    /// the room gone or the room showing something flat depends on the
    /// colour (see `finding`).
    Flat { colour: [u8; 3], percent: usize },
    /// Detail: the room. The colour is its largest flat patch, for the log.
    Fine { colour: [u8; 3], percent: usize },
}

impl Verdict {
    fn describe(&self) -> String {
        match *self {
            Verdict::Inconclusive { considered, total } => {
                format!("can't tell: only {considered} of {total} cells show the desktop")
            }
            Verdict::Flat { colour, percent } => format!("flat, {percent}% {}", hex(colour)),
            Verdict::Fine { colour, percent } => format!("fine (largest flat patch {percent}% {})", hex(colour)),
        }
    }
}

/// Judge the sampled cells (`None`: something other than the desktop shows
/// there). Flat when `FLAT_PERCENT` of the cells sit within
/// `FLAT_TOLERANCE` of one colour — any colour: flatness, not darkness, so
/// a night room (dark, but never flat) is not mistaken for a black screen.
/// Fewer than half the cells to go on, and it can't tell.
fn judge(cells: &[Option<[u8; 3]>]) -> Verdict {
    let total = cells.len();
    let seen: Vec<[u8; 3]> = cells.iter().flatten().copied().collect();
    if seen.is_empty() || seen.len() * 2 < total {
        return Verdict::Inconclusive { considered: seen.len(), total };
    }
    // The colour the most cells sit close to: each cell's colour tried in
    // turn (a run of one colour once). At most 1440 cells, once a minute.
    let (mut colour, mut near) = (seen[0], 0);
    let mut tried = None;
    for &candidate in &seen {
        if tried == Some(candidate) {
            continue;
        }
        tried = Some(candidate);
        let count = seen.iter().filter(|&&cell| close(cell, candidate, FLAT_TOLERANCE)).count();
        if count > near {
            (colour, near) = (candidate, count);
            if near == seen.len() {
                break;
            }
        }
    }
    // Named by the average of the cells near it, not by the one cell that
    // won: that one can sit at the edge of the halftone noise, and
    // `failure_colour` looks closer than `FLAT_TOLERANCE`.
    let colour = average(seen.iter().copied().filter(|&cell| close(cell, colour, FLAT_TOLERANCE)));
    let percent = near * 100 / seen.len();
    if near * 100 >= seen.len() * FLAT_PERCENT {
        Verdict::Flat { colour, percent }
    } else {
        Verdict::Fine { colour, percent }
    }
}

/// The average of some colours, channel by channel (black for none).
fn average(colours: impl Iterator<Item = [u8; 3]>) -> [u8; 3] {
    let (mut sum, mut count) = ([0u32; 3], 0u32);
    for colour in colours {
        for (total, channel) in sum.iter_mut().zip(colour) {
            *total += u32::from(channel);
        }
        count += 1;
    }
    sum.map(|total| if count == 0 { 0 } else { ((total + count / 2) / count) as u8 })
}

/// How far apart two colours are: their largest difference in any channel.
fn distance(a: [u8; 3], b: [u8; 3]) -> u8 {
    a.iter().zip(b).map(|(x, y)| x.abs_diff(y)).max().unwrap_or(0)
}

fn close(a: [u8; 3], b: [u8; 3], tolerance: u8) -> bool {
    distance(a, b) <= tolerance
}

fn hex(colour: [u8; 3]) -> String {
    format!("#{:02x}{:02x}{:02x}", colour[0], colour[1], colour[2])
}

/// What a flat colour says went wrong, if it means failure — black and
/// only black: a lost frame, nothing of ours on screen (Explorer's
/// fallback colour behind a layer that is gone, a surface with nothing in
/// it). The layers are see-through, so a page with no frame up shows
/// Windows' own wallpaper, not a colour of its own. Every other flat
/// colour is the page's: simple mode, a module opened full screen
/// (`bg-canvas`), the room still loading (`bg-room-bg`), a dark stretch of
/// a video — or, in clear mode, the desktop picture behind the modules.
/// Reloading those took away what was being read or typed.
fn failure_colour(colour: [u8; 3]) -> Option<&'static str> {
    close(colour, [0, 0, 0], FAILURE_TOLERANCE).then_some("black: nothing of ours is on screen")
}

/// What a look's verdict means for the room.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Finding {
    /// Too little of the monitor to go on.
    Unknown,
    /// Detail: the room.
    Room,
    /// Flat black, the frame not on screen (`failure_colour`): the repair ladder.
    Lost,
    /// Flat in a colour of the page's own (or the desktop picture's): left alone.
    Content,
    /// Flat black, but the page plays a video, and a video can be black
    /// for a while: left alone — unless its GPU process went
    /// (`FRAME_LOST`), when black is what a lost frame looks like.
    Video,
}

fn finding(verdict: Verdict, video: bool, frame_lost: bool) -> Finding {
    match verdict {
        Verdict::Inconclusive { .. } => Finding::Unknown,
        Verdict::Fine { .. } => Finding::Room,
        Verdict::Flat { colour, .. } => match failure_colour(colour) {
            None => Finding::Content,
            Some(_) if video && !frame_lost => Finding::Video,
            Some(_) => Finding::Lost,
        },
    }
}

/// A look's line in the log.
fn describe_look(verdict: Verdict, finding: Finding) -> String {
    match (verdict, finding) {
        (Verdict::Flat { colour, percent }, Finding::Lost) => {
            format!("BLANK, {percent}% {} = {}", hex(colour), failure_colour(colour).unwrap_or("?"))
        }
        (Verdict::Flat { colour, .. }, Finding::Content) => {
            format!("flat {} — the room's own content, left alone", hex(colour))
        }
        (Verdict::Flat { colour, .. }, Finding::Video) => {
            format!("flat {} — its page plays a video, which can be that dark; left alone", hex(colour))
        }
        _ => verdict.describe(),
    }
}

/// The repair ladder's steps, lightest first.
const STEP_THAW: u8 = 1;
const STEP_RESHOW: u8 = 2;
const STEP_REHOME: u8 = 3;
const STEP_RELOAD: u8 = 4;

/// The ladder's next step for a blank screen after `taken` steps, if any
/// is left. A screen that is not blank takes none (and resets the ladder).
fn ladder_next(taken: u8) -> Option<u8> {
    (taken < LADDER_STEPS).then(|| taken + 1)
}

/// The step a look that found the frame lost takes: the next one — or,
/// for a ladder that has run out, the first again when `ladder_restarts`.
/// A ladder waiting on its last step's look has run out too when some
/// other look comes first (a lock, then the look after resuming): that
/// look decides, or the lock would go unnoticed until the cooldown.
fn ladder_step(taken: u8, why: Check, reattach_ready: bool, frame_at_risk: bool) -> Option<u8> {
    let out = taken == LADDER_SPENT || (taken == LADDER_STEPS && !matches!(why, Check::Repair(_)));
    if out && ladder_restarts(why, reattach_ready, frame_at_risk) {
        ladder_next(0)
    } else {
        ladder_next(taken)
    }
}

/// Whether a spent ladder starts over. Once spent, it used to stay spent
/// until a look found the room — which, for a screen nothing had cured,
/// never came. So it starts over on news that can have taken the frame
/// away — the machine awake, its GPU process gone, the display on, a fresh
/// attach — and on being uncovered only if such a thing (or a pause of
/// `LONG_PAUSE` or more) happened since it was spent (`frame_at_risk`):
/// every uncover once ran the whole ladder over a mostly pure-black
/// picture. And on a routine look once the ladder's re-attach may be
/// taken again: a blank that nothing cures costs one climb per
/// `LADDER_REATTACH_COOLDOWN`, not one a minute.
fn ladder_restarts(why: Check, reattach_ready: bool, frame_at_risk: bool) -> bool {
    match why {
        Check::Awake | Check::GpuLost | Check::DisplayOn | Check::Attached => true,
        Check::Resumed => frame_at_risk,
        Check::Routine => reattach_ready,
        Check::Repair(_) => false,
    }
}

/// Why a look that found the frame lost goes straight to the re-attach,
/// past the ladder's lighter steps: a picture that only a new window has
/// ever brought back.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Straight {
    /// Black after standby or a dark display (see `Layer::slept`).
    Slept,
    /// BLANK: every cell the look could see black, on a page that plays no
    /// video — nothing of ours on screen at all. Thaw, re-show, re-home and
    /// reload have not brought such a frame back since the layers became
    /// see-through (desktop.log: one climbed a rung per covered look and
    /// stayed black 40 minutes; one on screen after resuming climbed two
    /// more rungs in front of the owner, 80 s of black); a new window did.
    Blank,
}

impl Straight {
    fn describe(self) -> &'static str {
        match self {
            Straight::Slept => "black after standby or a dark display",
            Straight::Blank => "wholly black, nothing of ours on screen",
        }
    }
}

/// Whether a lost-frame look goes straight to the re-attach, and why. Only
/// for what is sure: a look that found part of the monitor something other
/// than black (`percent` under 100 — icons over it, a sliver of the room),
/// or black over a video whose GPU process went (a video can be that dark),
/// climbs the ladder, whose lighter steps cost nothing to try.
fn straight_to_reattach(verdict: Verdict, finding: Finding, video: bool, slept: bool) -> Option<Straight> {
    if finding != Finding::Lost {
        return None;
    }
    let whole = matches!(verdict, Verdict::Flat { percent, .. } if percent >= 100);
    if slept {
        Some(Straight::Slept)
    } else if whole && !video {
        Some(Straight::Blank)
    } else {
        None
    }
}

/// The repair a look that found the frame lost takes, if any: the step the
/// ladder would climb to (`ladder_step`, from `taken`), and the step it
/// really takes (`ladder_jump`) — the whole decision, which `after_looks`
/// acts on and the tests read.
fn lost_frame_steps(
    taken: u8,
    why: Check,
    straight: Option<Straight>,
    reattach_ready: bool,
    frame_at_risk: bool,
    cured_by: u8,
) -> Option<(u8, u8)> {
    let climbed = ladder_step(taken, why, reattach_ready, frame_at_risk)?;
    Some((climbed, ladder_jump(climbed, straight, reattach_ready, cured_by)))
}

/// Where a look that found the frame lost really goes, given the step
/// `ladder_step` chose. One sure to need a new window (`straight`) goes
/// straight to the re-attach: un-pausing thawed it already and a frozen
/// page keeps its last frame, so black is WebView2's picture gone from the
/// window, which nothing done inside that window has brought back. Not
/// while the cooldown holds: right after a re-attach that cured nothing the
/// lighter steps get their turn instead. Otherwise, once the thaw is done
/// (kept first: a page left parked is cured by it), the ladder skips ahead
/// to the step that last cured a lost frame (`cured_by`, 0 for none) —
/// never back, never to the re-attach.
fn ladder_jump(step: u8, straight: Option<Straight>, reattach_ready: bool, cured_by: u8) -> u8 {
    if straight.is_some() && reattach_ready {
        LADDER_STEPS
    } else if step > STEP_THAW && cured_by > step && cured_by < LADDER_STEPS {
        cured_by
    } else {
        step
    }
}

/// The step worth remembering when a look `why` finds the room back: a
/// repair's own look after a re-show, re-home or reload. Not the thaw
/// (always taken first anyway) and not the re-attach (the ladder's end).
fn cure_learned(why: Check) -> Option<u8> {
    match why {
        Check::Repair(step) if (STEP_RESHOW..=STEP_RELOAD).contains(&step) => Some(step),
        _ => None,
    }
}

/// Whether a finding shows the page drawing — not a video's dark stretch
/// (which can't be told from a lost frame), nor a look that could not tell.
fn room_seen(finding: Finding) -> bool {
    matches!(finding, Finding::Room | Finding::Content)
}

/// The room is on screen: whatever re-attach the ladder asked for last did
/// its job, so the cooldown — there so a screen a fresh window does not
/// cure is not re-attached in a loop — no longer holds back the next one.
/// Two standbys half an hour apart each get theirs.
fn forgive_ladder_reattach(label: &str) {
    let Ok(mut last) = LADDER_REATTACHED.lock() else { return };
    if last.take().is_some_and(|when| when.elapsed() < LADDER_REATTACH_COOLDOWN) {
        log(&format!("{label}: the room is on screen since the last re-attach; a blank screen may be re-attached again at once"));
    }
}

/// Whether something a tick saw can have taken a layer's frame away (see
/// `Layer::frame_at_risk`): standby, the display off, or the end of a
/// pause of `LONG_PAUSE` or more (`resumed_after`). A GPU-process loss is
/// the other such thing, heard of through `FRAME_LOST`.
fn risks_the_frame(awake: bool, display_on: bool, resumed_after: Option<Duration>) -> bool {
    awake || !display_on || resumed_after.is_some_and(|paused| paused >= LONG_PAUSE)
}

/// How long ago the ladder last asked for a re-attach.
fn ladder_reattached() -> Option<Duration> {
    LADDER_REATTACHED.lock().ok().and_then(|last| last.map(|when| when.elapsed()))
}

/// Whether the ladder's last step may be taken again (see `LADDER_REATTACH_COOLDOWN`).
fn ladder_reattach_ready() -> bool {
    ladder_reattached().is_none_or(|ago| ago >= LADDER_REATTACH_COOLDOWN)
}

/// Whether the look after attaching (`why`) at a layer just put up finds
/// it black (`colour`) — the failure the ladder's own re-attach
/// (`reattached`: how long ago) was asked for: then the re-attach cured
/// nothing, and the lighter steps had cured nothing before it — the ladder
/// is spent at once rather than climbed again. Within
/// `LADDER_REATTACH_COOLDOWN`, the re-attach is taken to be the one that
/// put the layer up.
fn reattach_cured_nothing(why: Check, colour: [u8; 3], reattached: Option<Duration>) -> bool {
    why == Check::Attached
        && failure_colour(colour).is_some()
        && reattached.is_some_and(|ago| ago < LADDER_REATTACH_COOLDOWN)
}

/// How long a step gets before the screen is looked at again: a reload has
/// a page to load, a re-attach waits for the app (main.rs looks every 5 s);
/// the rest show within a frame or two.
fn repair_wait(step: u8) -> Duration {
    match step {
        STEP_RELOAD => Duration::from_secs(8),
        LADDER_STEPS => Duration::from_secs(15),
        _ => Duration::from_millis(1500),
    }
}

/// Back under the lock, act on what the looks found: a screen the page
/// draws on ends any repair; one whose frame is lost takes the ladder's
/// next step and is looked at again shortly — once through the ladder,
/// then again only on news (see `ladder_restarts`). `false` once this
/// attach is over.
fn after_looks(generation: u32, looks: Vec<Look>) -> bool {
    // Locked, or the display gone off, while it looked: what it saw was
    // the lock screen's doing, or a panel with nothing on it. Asked before
    // the lock is taken (see `power_tick`).
    let unseen = session_locked() || !display_on();
    let Ok(mut guard) = STATE.lock() else { return false };
    let Some(state) = guard.as_mut().filter(|state| state.generation == generation) else { return false };
    if unseen {
        return true;
    }
    for Look { probe, verdict, worker, tree } in looks {
        let Some(verdict) = verdict else { continue };
        let current_worker = state.worker;
        let Some(layer) = state.layers.get_mut(probe.index).filter(|layer| layer.hwnd == probe.hwnd) else { continue };
        if layer.paused != probe.covered {
            // A screen look taken while covered says nothing about the room;
            // a look through its window is for a layer still covered (one
            // uncovered meanwhile gets its look after resuming).
            continue;
        }
        let label = layer.window.label().to_string();
        let finding = probe.finding(verdict);
        // The flat colour a lost frame was seen as (a lost frame is flat).
        let lost_as = match verdict {
            Verdict::Flat { colour, .. } if finding == Finding::Lost => Some(colour),
            _ => None,
        };
        // A layer the ladder's own re-attach just put up, showing what
        // that re-attach was for: climbing again would cure nothing.
        let uncured = layer.repair == 0
            && lost_as.is_some_and(|colour| reattach_cured_nothing(probe.why, colour, ladder_reattached()));
        // Asked before anything below takes LADDER_REATTACHED (it is not re-entrant).
        let ready = ladder_reattach_ready();
        // What the ladder would take, then where it really goes.
        let straight = straight_to_reattach(verdict, finding, probe.video, layer.slept);
        let steps = if lost_as.is_some() && !uncured {
            let cured_by = LADDER_CURED.load(Ordering::SeqCst);
            lost_frame_steps(layer.repair, probe.why, straight, ready, layer.frame_at_risk, cured_by)
        } else {
            None
        };
        let (climbed, step) = (steps.map(|(climbed, _)| climbed), steps.map(|(_, step)| step));
        if let Some(tree) = tree.as_deref().filter(|_| lost_as.is_some()) {
            log(&format!("{label}: inside its window: {tree}"));
        }
        // A routine look that finds what the last one did, and does
        // nothing about it, is not news (under MYROOM_COVERED_LOOK_SECS, a
        // look through a covered window always is).
        let watched = probe.covered && covered_look_diagnostic().is_some();
        let news = probe.why != Check::Routine || watched || step.is_some() || (finding != Finding::Unknown && finding != layer.seen);
        if news {
            let place = if probe.covered { "in its window while covered" } else { "on screen" };
            log(&format!("{label}: {place} {}: {}", probe.why.describe(), describe_look(verdict, finding)));
        }
        if finding != Finding::Unknown {
            layer.seen = finding;
        }
        match finding {
            Finding::Unknown => {}
            Finding::Room | Finding::Content | Finding::Video => {
                // The page is drawing (or, over a video, can't be told
                // from one that is): nothing to repair.
                if layer.repair != 0 && finding != Finding::Video {
                    log(&format!("{label}: the room is back on screen"));
                    if let Some(cure) = cure_learned(probe.why) {
                        LADDER_CURED.store(cure, Ordering::SeqCst);
                    }
                }
                layer.repair = 0;
                layer.spent_at = None;
                if room_seen(finding) {
                    layer.frame_lost = false;
                    layer.slept = false;
                    forgive_ladder_reattach(&label);
                }
            }
            Finding::Lost => match step {
                Some(step) => {
                    if let Some(spent) = layer.spent_at.filter(|_| layer.repair == LADDER_SPENT) {
                        log(&format!(
                            "{label}: starting the repairs over ({} min after they ran out)",
                            spent.elapsed().as_secs() / 60
                        ));
                    }
                    if climbed == Some(STEP_THAW) {
                        // A ladder starting (wherever it jumps to): only what
                        // happens from now on can start it over once it runs
                        // out — a lock while it climbs included.
                        layer.frame_at_risk = false;
                    }
                    if Some(step) != climbed {
                        log(&format!(
                            "{label}: {}",
                            match straight.filter(|_| step == LADDER_STEPS) {
                                Some(why) => format!(
                                    "{}: straight to the re-attach (only a new window has brought such a frame back)",
                                    why.describe()
                                ),
                                None => format!(
                                    "skipping ahead to repair {step}/{LADDER_STEPS}, which brought the room back last time"
                                ),
                            }
                        ));
                    }
                    layer.repair = step;
                    layer.spent_at = None;
                    let worker = worker.unwrap_or(current_worker);
                    repair(layer, step, worker, straight);
                    layer.want_check(repair_wait(step), Check::Repair(step));
                    // A new WorkerW is every layer's new home, not just this
                    // one's: written down for all and the rest left in the
                    // old one, the watchdog found them "misplaced" and
                    // re-attached the lot, cooldown or not.
                    if step == STEP_REHOME && worker != current_worker {
                        log(&format!("{label}: the desktop's WorkerW is now {worker:#x}; re-homing every layer in it"));
                        move_to_worker(state, worker, Some(probe.hwnd));
                    }
                }
                None if layer.repair != LADDER_SPENT => {
                    layer.repair = LADDER_SPENT;
                    layer.spent_at = Some(Instant::now());
                    log(&format!(
                        "{label}: still blank after {}; tried again when it wakes, loses its GPU process or \
                         the display comes on, when it is uncovered after one of those or a pause of {} s or \
                         more, or in {} min at the latest",
                        if uncured { "the re-attach that was asked for it" } else { "every repair" },
                        LONG_PAUSE.as_secs(),
                        LADDER_REATTACH_COOLDOWN.as_secs() / 60
                    ));
                }
                None => {}
            },
        }
    }
    true
}

/// One step of the repair ladder for a layer whose screen is blank. Each
/// is taken only if the one before left the screen blank — or, for a
/// frame only a new window brings back (`straight`), the last at once.
fn repair(layer: &Layer, step: u8, worker: isize, straight: Option<Straight>) {
    let label = layer.window.label();
    let what = match step {
        STEP_THAW => "making sure the page runs".to_string(),
        STEP_RESHOW => "hiding and showing it".to_string(),
        STEP_REHOME => format!("re-homing it in WorkerW {worker:#x}"),
        STEP_RELOAD => "reloading the room".to_string(),
        _ => "re-attaching the wallpaper".to_string(),
    };
    log(&format!("{label}: repair {step}/{LADDER_STEPS}: {what}"));
    match step {
        STEP_THAW => set_frozen(&layer.window, &layer.gate, false),
        STEP_RESHOW => reshow(&layer.window),
        STEP_REHOME => {
            rehome(layer, worker);
            unsafe { raise_catchers() };
        }
        STEP_RELOAD => reload(&layer.window, &layer.reveal),
        _ => {
            let why = straight.map_or("still blank after a reload", Straight::describe);
            if ladder_reattach(label, why) {
                // Black from now until the new window is up is black for
                // nothing: hidden at once, the desktop's own picture shows.
                layer.reveal.retire();
                log(&format!(
                    "{label}: hidden until the re-attach replaces it (the desktop's own picture shows meanwhile)"
                ));
            }
        }
    }
}

/// The ladder's last step, held back if it was taken not long ago (see
/// `LADDER_REATTACH_COOLDOWN`); true when it was asked for.
fn ladder_reattach(label: &str, why: &str) -> bool {
    let Ok(mut last) = LADDER_REATTACHED.lock() else { return false };
    if let Some(when) = last.filter(|when| when.elapsed() < LADDER_REATTACH_COOLDOWN) {
        log(&format!(
            "{label}: not re-attaching: the wallpaper was re-attached for a blank screen {} min ago",
            when.elapsed().as_secs() / 60
        ));
        return false;
    }
    *last = Some(Instant::now());
    request_reattach(&format!("{label} is {why}"));
    true
}

/// Take the room off the desktop and let the static wallpaper show again.
pub fn detach() {
    take_down(true);
}

/// Take the room down only to put it straight back up (main.rs, when
/// `reattach_due` says so or the monitors changed). The static wallpaper
/// is not re-applied: there is no gap for it to fill, and on the newer
/// desktop layout setting it can make Explorer replace the WorkerW the new
/// layers are about to move into (Lively skips it there for that reason).
/// Every re-attach on a wake from standby used to re-apply the picture (a
/// Spotlight one, too). Should the attach that follows fail, main.rs puts
/// the picture back itself (`restore_static_wallpaper`).
///
/// The windows are hidden, not destroyed: they go once a window of the new
/// attach is on show (`Reveal::show`), so nothing half-made is ever on
/// screen and the desktop's own picture shows in between.
pub fn detach_to_reattach() {
    take_down(false);
}

fn take_down(restore_wallpaper: bool) {
    LIVE_GEN.store(u32::MAX, Ordering::SeqCst);
    stop_catchers();
    let Some(state) = STATE.lock().ok().and_then(|mut guard| guard.take()) else {
        if restore_wallpaper {
            destroy_retired();
        }
        return;
    };
    ROOM_HAS_KEYS.store(false, Ordering::SeqCst);
    if restore_wallpaper {
        for layer in &state.layers {
            let _ = layer.window.destroy();
        }
        destroy_retired();
        restore_desktop(Some(state.worker));
    } else if let Ok(mut retired) = RETIRED.lock() {
        for layer in &state.layers {
            layer.reveal.retire();
            retired.push(layer.window.clone());
        }
    }
}

/// Let Windows' own wallpaper show again once the room is down (main.rs,
/// when a re-attach that took the room down could not put it back up).
pub fn restore_static_wallpaper() {
    destroy_retired();
    restore_desktop(None);
}

/// The desktop background as Windows has it: `Explorer\Wallpapers`'
/// `BackgroundType` — 0 a picture, 1 a solid colour, 2 a slideshow, 3
/// Windows Spotlight. `None` when it can't be read.
const BACKGROUND_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\Wallpapers";

fn background_type() -> Option<u32> {
    registry_dword(BACKGROUND_KEY, "BackgroundType")
}

fn background_name(background: Option<u32>) -> String {
    match background {
        Some(0) => "a picture (BackgroundType 0)".into(),
        Some(1) => "a solid colour (BackgroundType 1)".into(),
        Some(2) => "a slideshow (BackgroundType 2)".into(),
        Some(3) => "Windows Spotlight (BackgroundType 3)".into(),
        Some(other) => format!("BackgroundType {other}"),
        None => "a background of unknown kind (BackgroundType unreadable)".into(),
    }
}

/// The newer desktop layout (Windows 11 24H2 on): Progman is made with
/// `WS_EX_NOREDIRECTIONBITMAP` — no drawing surface of its own — and
/// Windows composes the wallpaper itself, under the WorkerW it hands out.
fn raised_desktop() -> bool {
    unsafe {
        let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
        !progman.is_null() && GetWindowLongPtrW(progman, GWL_EXSTYLE) as u32 & WS_EX_NOREDIRECTIONBITMAP != 0
    }
}

/// What putting the desktop back takes once the room is down.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Restore {
    /// Set the picture again, from its own path (`SPI_SETDESKWALLPAPER`):
    /// on the old desktop layout the WorkerW the room drew in keeps its
    /// last frame until the picture is painted into it again.
    Reapply,
    /// Only ask Explorer to repaint the desktop. Setting "the picture"
    /// again makes whatever file is on screen *the* picture: a slideshow's
    /// current slide, or the photo Spotlight fetched today, frozen there
    /// for good — Spotlight's cycling (BackgroundType 3) or the slideshow
    /// (2) stopped by every quit. On the newer layout there is no frame
    /// left to paint over (Windows composes the wallpaper under the
    /// WorkerW), and setting it can make Explorer replace the WorkerW.
    Repaint,
}

/// Re-apply only a plain picture or solid colour on the old layout, the
/// one case it is both needed and harmless; anything else — or a
/// background that can't be read — is repainted.
fn restore_by(background: Option<u32>, raised: bool) -> Restore {
    match background {
        Some(0 | 1) if !raised => Restore::Reapply,
        _ => Restore::Repaint,
    }
}

/// Put Windows' wallpaper back on show after the room came down from
/// `worker` (if known), the way `restore_by` says, and say which in the log.
fn restore_desktop(worker: Option<isize>) {
    let (background, raised) = (background_type(), raised_desktop());
    let how = restore_by(background, raised);
    log(&format!(
        "wallpaper down over {} on the {} desktop layout: {}",
        background_name(background),
        if raised { "newer" } else { "old" },
        match how {
            Restore::Reapply => "re-applying the picture",
            Restore::Repaint => "asking Explorer to repaint (the picture is not re-applied)",
        }
    ));
    match how {
        Restore::Reapply => unsafe {
            let mut path = [0u16; 260];
            SystemParametersInfoW(SPI_GETDESKWALLPAPER, path.len() as u32, path.as_mut_ptr() as *mut c_void, 0);
            SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, path.as_mut_ptr() as *mut c_void, SPIF_SENDCHANGE);
        },
        Restore::Repaint => repaint_desktop(worker),
    }
}

/// Have Explorer repaint the desktop's windows — the WorkerW the room was
/// in, and Progman with everything under it. A repaint of another
/// process's window can wait on that process; on a helper thread, given
/// two seconds, so a hung Explorer cannot hang a quit.
fn repaint_desktop(worker: Option<isize>) {
    let (done, finished) = std::sync::mpsc::channel();
    thread::spawn(move || {
        unsafe {
            let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null()) as isize;
            let flags = RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN | RDW_UPDATENOW;
            for window in [worker.unwrap_or(0), progman] {
                if window != 0 && IsWindow(window as HWND) != 0 {
                    RedrawWindow(window as HWND, ptr::null(), ptr::null_mut(), flags);
                }
            }
        }
        let _ = done.send(());
    });
    if finished.recv_timeout(Duration::from_secs(2)).is_err() {
        log("Explorer did not repaint the desktop within 2 s; going on without it");
    }
}

/// One HKCU DWORD value, or `None` when there is no such value.
fn registry_dword(key: &str, name: &str) -> Option<u32> {
    use windows_sys::Win32::System::Registry::{RegGetValueW, HKEY_CURRENT_USER, RRF_RT_REG_DWORD};
    let (key, name) = (wide(key), wide(name));
    let (mut value, mut size) = (0u32, mem::size_of::<u32>() as u32);
    let read = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            name.as_ptr(),
            RRF_RT_REG_DWORD,
            ptr::null_mut(),
            (&mut value as *mut u32).cast(),
            &mut size,
        )
    };
    (read == 0).then_some(value)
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
        let mut mouse_hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), module, 0);
        let mut key_hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(key_proc), module, 0);
        log(&format!("hooks: mouse {mouse_hook:?} keyboard {key_hook:?}"));
        let watch = start_input_watch(module);
        // The desktop coming to the front without a click on it (see
        // `desktop_came_to_front`): heard on this thread, through its loop.
        let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
        let hear = |event: u32| SetWinEventHook(event, event, ptr::null_mut(), Some(front_moved), 0, 0, flags);
        let front_hooks = [hear(EVENT_SYSTEM_FOREGROUND), hear(EVENT_SYSTEM_MINIMIZESTART)];
        if front_hooks.iter().any(|hook| hook.is_null()) {
            log("not told when the desktop comes to the front: the room takes the keys only when clicked");
        }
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
            place(hwnd as isize, progman as isize, rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top, true);
            ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            SetWindowPos(hwnd, ptr::null_mut(), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            created.push(hwnd as isize);
        }
        log(&format!("{} scroll catcher(s) over the icon view", created.len()));
        *CATCHERS.lock().unwrap() = created.clone();
        OWN_CATCHERS.with(|own| *own.borrow_mut() = created.iter().map(|&hwnd| hwnd as HWND).collect());
        STEPPED_ASIDE.store(false, Ordering::SeqCst);
        CATCHER_THREAD.store(GetCurrentThreadId(), Ordering::SeqCst);

        // Detaching while this thread was still starting up would have had
        // no one to tell; the generation says whether that happened.
        if LIVE_GEN.load(Ordering::SeqCst) == generation {
            let mut message: MSG = mem::zeroed();
            while GetMessageW(&mut message, ptr::null_mut(), 0, 0) > 0 {
                if message.hwnd.is_null() && message.message == WM_REHOOK {
                    // Out with the old (gone already, if Windows removed it),
                    // in with the new: this thread's hooks are called first.
                    UnhookWindowsHookEx(mouse_hook);
                    UnhookWindowsHookEx(key_hook);
                    mouse_hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), module, 0);
                    key_hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(key_proc), module, 0);
                    // Keys let go while no hook listened would count as held.
                    forget_keys_down();
                    log(&format!(
                        "hooks re-installed ({}): mouse {mouse_hook:?} keyboard {key_hook:?}",
                        Rehook::from_wparam(message.wParam).describe()
                    ));
                    continue;
                }
                if message.hwnd.is_null() && message.message == WM_LOOK_AT_FRONT {
                    look_at_the_front_soon(FRONT_SETTLES_MS);
                    continue;
                }
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }

        OWN_CATCHERS.with(|own| own.borrow_mut().clear());
        for hwnd in created {
            DestroyWindow(hwnd as HWND);
        }
        stop_input_watch(watch);
        for hook in front_hooks.into_iter().filter(|hook| !hook.is_null()) {
            UnhookWinEvent(hook);
        }
        let timer = FRONT_TIMER.swap(0, Ordering::SeqCst);
        if timer != 0 {
            KillTimer(ptr::null_mut(), timer);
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

/// The input watch: a hidden window of the input thread that hears every
/// key-down and button press as raw input (`RIDEV_INPUTSINK`: whatever is
/// in front) and, twice a second, asks whether the hooks heard them too.
/// Typing on the room sometimes stopped until MyRoom's window was opened
/// and closed again — the signs of a hook Windows had removed, or of keys
/// with nowhere to go (with nothing in front they never reach a low-level
/// hook). The watch keeps only *when* a key went down, never which, and
/// the log names none. Registering it takes over the process's raw input
/// from Tauri's event loop, which only turns it into device events MyRoom
/// never listens to.
unsafe fn start_input_watch(module: windows_sys::Win32::Foundation::HMODULE) -> HWND {
    let class = wide(WATCH_CLASS);
    let mut template: WNDCLASSW = mem::zeroed();
    template.lpfnWndProc = Some(watch_proc);
    template.hInstance = module;
    template.lpszClassName = class.as_ptr();
    RegisterClassW(&template); // already registered on a re-attach: fine
    // Never shown, never activated: a window only so raw input has a target.
    let hwnd = CreateWindowExW(
        WS_EX_TOOLWINDOW,
        class.as_ptr(),
        ptr::null(),
        WS_POPUP,
        0,
        0,
        0,
        0,
        ptr::null_mut(),
        ptr::null_mut(),
        module,
        ptr::null(),
    );
    if hwnd.is_null() {
        log("no input watch: a hook Windows removes stays removed until the next attach");
        return hwnd;
    }
    let devices = [
        RAWINPUTDEVICE { usUsagePage: HID_GENERIC, usUsage: HID_MOUSE, dwFlags: RIDEV_INPUTSINK, hwndTarget: hwnd },
        RAWINPUTDEVICE { usUsagePage: HID_GENERIC, usUsage: HID_KEYBOARD, dwFlags: RIDEV_INPUTSINK, hwndTarget: hwnd },
    ];
    if RegisterRawInputDevices(devices.as_ptr(), devices.len() as u32, mem::size_of::<RAWINPUTDEVICE>() as u32) == 0 {
        log("no input watch: raw input could not be registered");
    }
    SetTimer(hwnd, 1, WATCH_EVERY_MS, None);
    hwnd
}

fn stop_input_watch(hwnd: HWND) {
    if hwnd.is_null() {
        return;
    }
    unsafe {
        KillTimer(hwnd, 1);
        let devices = [
            RAWINPUTDEVICE { usUsagePage: HID_GENERIC, usUsage: HID_MOUSE, dwFlags: RIDEV_REMOVE, hwndTarget: ptr::null_mut() },
            RAWINPUTDEVICE { usUsagePage: HID_GENERIC, usUsage: HID_KEYBOARD, dwFlags: RIDEV_REMOVE, hwndTarget: ptr::null_mut() },
        ];
        RegisterRawInputDevices(devices.as_ptr(), devices.len() as u32, mem::size_of::<RAWINPUTDEVICE>() as u32);
        DestroyWindow(hwnd);
    }
}

unsafe extern "system" fn watch_proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    match msg {
        WM_INPUT => {
            let mut raw: RAWINPUT = mem::zeroed();
            let mut size = mem::size_of::<RAWINPUT>() as u32;
            let read = GetRawInputData(
                lparam as HRAWINPUT,
                RID_INPUT,
                &mut raw as *mut RAWINPUT as *mut c_void,
                &mut size,
                mem::size_of::<RAWINPUTHEADER>() as u32,
            );
            if read != u32::MAX && read != 0 {
                let now = GetTickCount64();
                if raw.header.dwType == RIM_TYPEKEYBOARD && raw.data.keyboard.Flags & RI_KEY_BREAK == 0 {
                    RAW_KEY_AT.store(now, Ordering::SeqCst);
                    // With nothing in front no hook hears this key: the
                    // desktop is handed the foreground now, for the next.
                    foreground_on_input();
                } else if raw.header.dwType == RIM_TYPEMOUSE
                    && raw.data.mouse.Anonymous.Anonymous.usButtonFlags & RI_BUTTONS_DOWN != 0
                {
                    RAW_PRESS_AT.store(now, Ordering::SeqCst);
                }
            }
            // Raw input asks for the default handling, which frees it.
            DefWindowProcW(hwnd, msg, wparam, lparam)
        }
        WM_TIMER => {
            check_hooks();
            0
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

/// Twice a second: did the hooks hear what Windows did? A press they missed
/// means the mouse hook is gone — installed again. Keys they missed matter
/// while the room has the keyboard: with nothing in front they went nowhere
/// (and no hook hears such keys), so the desktop is handed the keyboard;
/// otherwise the keyboard hook is gone — installed again. The keys already
/// missed stay missed: replaying them could type them twice.
unsafe fn check_hooks() {
    let now = GetTickCount64();
    let acted = WATCH_ACTED_AT.load(Ordering::SeqCst);
    // On the lock screen no hook hears the keys (a PIN typed there), by design.
    if now < acted + WATCH_PAUSE_MS || SESSION_LOCKED.load(Ordering::SeqCst) {
        return;
    }
    let raw_press = RAW_PRESS_AT.load(Ordering::SeqCst);
    let raw_key = RAW_KEY_AT.load(Ordering::SeqCst);
    if missed(raw_press, PRESS_HOOK_AT.load(Ordering::SeqCst), acted, now) {
        WATCH_ACTED_AT.store(now, Ordering::SeqCst);
        ask_rehook(Rehook::PressMissed);
    } else if missed(raw_key, KEY_HOOK_AT.load(Ordering::SeqCst), acted, now) && ROOM_HAS_KEYS.load(Ordering::SeqCst) {
        WATCH_ACTED_AT.store(now, Ordering::SeqCst);
        let front = GetAncestor(GetForegroundWindow(), GA_ROOT);
        if front.is_null() {
            log("keys typed for the room went nowhere (nothing in front); the desktop was handed the keyboard");
            desktop_takes_keyboard();
        } else if desktop_in_front(front) {
            ask_rehook(Rehook::KeysMissed);
        } else if front as isize == FRONT_AT_CLICK.load(Ordering::SeqCst) {
            // A window the hook can't hear (an app running as administrator)
            // had the keyboard when the room was clicked, and kept it.
            log(&format!("keys typed for the room went to {}, which kept the keyboard through the click", describe_window(front)));
            desktop_takes_keyboard();
        } else if let Ok(guard) = STATE.try_lock() {
            // The owner went to it since: the keys are its.
            if let Some(state) = guard.as_ref() {
                state.release_keys(&format!("{} came to the front", describe_window(front)));
            }
        } else {
            ROOM_HAS_KEYS.store(false, Ordering::SeqCst);
        }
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
            desktop_takes_focus(false, point_of(lparam));
            0
        }
        // A right-click that came here (the room's content, where the
        // catchers stay; a hover the page had not described yet) is the
        // desktop's all the same: Windows makes this of its release, client
        // or not, and the menu is Explorer's. A text field's right press
        // never gets here (the hook keeps it), nor a press the catcher took.
        WM_CONTEXTMENU => {
            if lparam != -1 && !CATCH_PRESS.load(Ordering::SeqCst) {
                desktop_takes_focus(true, point_of(lparam));
            }
            0
        }
        WM_CATCHER_RECHECK => {
            catchers_follow_pointer();
            0
        }
        WM_TIMER if wparam == LOOK_AGAIN_TIMER => {
            KillTimer(hwnd, LOOK_AGAIN_TIMER);
            look_again();
            0
        }
        WM_SETCURSOR => {
            SetCursor(LoadCursorW(ptr::null_mut(), IDC_ARROW));
            1
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

/// Make the catchers click-through (`WS_EX_TRANSPARENT`), or bring them back.
///
/// Answering "not here" to the hit-test does not let a press through to
/// Explorer: Windows only looks on among windows of the catcher's own
/// thread, and otherwise hands the catcher the press as a non-client one —
/// so with a catcher in the way Explorer saw no right-click (no desktop
/// menu) and no click on an icon. A click-through layered window is passed
/// over before a press is routed at all. That has to be settled before the
/// press: by the time the hook hears of it, its window is already chosen.
/// Input thread only.
unsafe fn catchers_step_aside(aside: bool) {
    OWN_CATCHERS.with(|own| {
        for &hwnd in own.borrow().iter() {
            let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let wanted = if aside { style | WS_EX_TRANSPARENT as isize } else { style & !(WS_EX_TRANSPARENT as isize) };
            if wanted != style {
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, wanted);
            }
        }
    });
    STEPPED_ASIDE.store(aside, Ordering::SeqCst);
}

/// Bring the catchers in line with what the page says is under the
/// pointer — on every move, and when a page says it. Never while a button
/// is held: a press, its drag and its release all go to one place. Input
/// thread only.
unsafe fn catchers_follow_pointer() {
    if BUTTONS.load(Ordering::SeqCst) != 0 {
        return;
    }
    let layer = POINTER_LAYER.load(Ordering::SeqCst);
    let under = if layer == NO_LAYER { Under::Unknown } else { page_under(layer as usize) };
    let aside = catchers_aside_over(under, OVER_ICON.load(Ordering::SeqCst));
    if aside != STEPPED_ASIDE.load(Ordering::SeqCst) {
        catchers_step_aside(aside);
        if DEBUG_INPUT.load(Ordering::SeqCst) {
            log(if aside {
                "catchers step aside: bare desktop or an icon under the pointer"
            } else {
                "catchers back: the room under the pointer"
            });
        }
    }
}

/// A move the frame throttle passed over: look at it once the pointer has
/// rested (`LOOK_AGAIN_TIMER`; each move pushes the look back). Input
/// thread only — the hook.
unsafe fn look_again_soon(pt: POINT) {
    RESTING_AT.store(((pt.x as u32 as u64) << 32) | pt.y as u32 as u64, Ordering::SeqCst);
    OWN_CATCHERS.with(|own| {
        if let Some(&first) = own.borrow().first() {
            SetTimer(first, LOOK_AGAIN_TIMER, LOOK_AGAIN_AFTER_MS, None);
        }
    });
}

/// The look itself: that last move, as if just made — the catchers, the
/// icon under it, and the page's hover all catch up.
unsafe fn look_again() {
    let packed = RESTING_AT.load(Ordering::SeqCst);
    let mut info: MSLLHOOKSTRUCT = mem::zeroed();
    info.pt = POINT { x: (packed >> 32) as u32 as i32, y: packed as u32 as i32 };
    forward_mouse(WM_MOUSEMOVE, &info);
}

/// A page said what is under the pointer: have the input thread bring the
/// catchers in line, without waiting for the pointer to move again.
fn catchers_recheck() {
    if let Ok(catchers) = CATCHERS.try_lock() {
        if let Some(&first) = catchers.first() {
            unsafe { PostMessageW(first as HWND, WM_CATCHER_RECHECK, 0, 0) };
        }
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
        // A held button is Explorer's (clicks, drags, the desktop menu) —
        // except a press the hook kept from the icon view (the room's content
        // with the icons shown, a text field's right-click): that one and its
        // drag are answered here, so the icon view never starts a marquee
        // over the room. Hidden icons never set it.
        return CATCH_PRESS.load(Ordering::SeqCst);
    }
    let Ok(mut guard) = STATE.try_lock() else { return false };
    let Some(state) = guard.as_mut() else { return false };
    let Some(index) = state.layers.iter().position(|layer| contains(&layer.rect, pt)) else { return false };
    !state.layers[index].unseen() && !state.over_icon(pt)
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
    if state.layers[index].unseen() {
        return;
    }
    let layer = &state.layers[index];
    let (dx, dy) = wheel_pixels(delta, horizontal);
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

/// What a monitor is called — in the tray's Wallpaper on list and on the
/// room's own editor ("This screen — Monitor 2 · 2560×1440"), so the two
/// always agree. `number` counts from 1 in Windows' monitor order.
pub fn monitor_label(number: usize, width: u32, height: u32, primary: bool) -> String {
    format!("Monitor {number} · {width}×{height}{}", if primary { " (primary)" } else { "" })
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

/// What the page is told about its layer, through its desktop-host bridge
/// (`host_push`): the strips the taskbar and app bars cover on each
/// side (CSS pixels) and what part of each is another app's bar, which a
/// screen may be told to run under; that the layer is see-through — Windows' own
/// wallpaper shows wherever the page paints nothing (see `make_layer`), so
/// clear mode draws no backdrop of its own — and which monitor it is on
/// (`Screen`), so each screen can keep widget cards of its own. On every
/// page load, and again whenever the work area changes.
fn layer_push(strips: &Strips, scale: f64, screen: Option<&Screen>) -> String {
    let css = |pixels: i32| (pixels as f64 / scale).round().max(0.0);
    let (inset, bars) = (&strips.inset, &strips.bars);
    // JSON strings are JS strings: the device id's backslashes arrive intact.
    let screen = screen.map_or(String::new(), |screen| {
        format!(", monitorkey: {{ value: {} }}, monitorname: {{ value: {} }}", json!(screen.key), json!(screen.name))
    });
    host_push(&format!(
        "{{ insettop: {{ value: {} }}, insetright: {{ value: {} }}, insetbottom: {{ value: {} }}, insetleft: {{ value: {} }}, \
         bars: {{ value: {{ top: {}, right: {}, bottom: {}, left: {} }} }}, seethrough: {{ value: true }}{screen} }}",
        css(inset.top),
        css(inset.right),
        css(inset.bottom),
        css(inset.left),
        css(bars.top),
        css(bars.right),
        css(bars.bottom),
        css(bars.left)
    ))
}

/// The strips along `monitor`'s edges right now (src/edges.rs). With none
/// reserved there is no need to look through the windows.
unsafe fn strips_now(monitor: &RECT, work: &RECT, scale: f64) -> Strips {
    if same_rect(monitor, work) {
        return Strips::default();
    }
    crate::edges::strips(monitor, work, &crate::edges::windows_now(), scale)
}

/// Insets for the log: top/right/bottom/left, in physical px.
fn strips_text(strips: &Strips) -> String {
    let inset = &strips.inset;
    format!("{}/{}/{}/{}", inset.top, inset.right, inset.bottom, inset.left)
}

/// A push through the page's desktop-host bridge (public/boot.js,
/// `myroomHostProperties`, heard by src/core/desktop/hostProperties.ts):
/// `properties` is a script object, each property a `{ value }`, and a
/// push carries only what it names. A page from before 0.1.15 knows the
/// bridge only by its old name, `wallpaperPropertyListener` — a page the
/// service worker still holds, or an older companion serving it — so that
/// stays the fallback through 0.1.15; drop it in 0.1.16.
fn host_push(properties: &str) -> String {
    format!(
        "(function (p) {{ if (window.myroomHostProperties) window.myroomHostProperties(p); \
         else if (window.wallpaperPropertyListener) window.wallpaperPropertyListener.applyUserProperties(p) }})({properties})"
    )
}

/// The window event a page hears when the pointer has just been pushed
/// against its screen's `edge` where the page cannot see it (`tell_edges`):
/// src/core/desktop/screenEdge.ts. An older page has no listener, and the
/// event goes by unheard.
fn edge_push(edge: Edge) -> String {
    format!("window.dispatchEvent(new CustomEvent('myroom-edge', {{ detail: {{ edge: '{}' }} }}))", edge.name())
}

/// Size and position a layer inside the WorkerW (child coordinates are
/// relative to its client area), and `show` it — or leave it as it is.
unsafe fn place(hwnd: isize, worker: isize, x: i32, y: i32, width: i32, height: i32, show: bool) {
    let mut origin = POINT { x, y };
    ScreenToClient(worker as HWND, &mut origin);
    let shown = if show { SWP_SHOWWINDOW } else { 0 };
    SetWindowPos(hwnd as HWND, ptr::null_mut(), origin.x, origin.y, width, height, SWP_NOACTIVATE | SWP_NOZORDER | shown);
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

fn class_name(hwnd: HWND) -> String {
    let mut buffer = [0u16; 64];
    let length = unsafe { GetClassNameW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32) } as usize;
    String::from_utf16_lossy(&buffer[..length])
}

/// The desktop's WorkerW, or why there is none — the error `attach` gives.
fn desktop_worker() -> Result<isize, String> {
    unsafe { find_worker_w() }.map_err(|why| format!("could not find the desktop's WorkerW layer: {why}"))
}

/// Whether the desktop has a layer to draw in yet. main.rs asks before it
/// retries an attach on the main thread: finding one can take a second
/// when Explorer is slow to make it, and that second is not the main
/// thread's to spend every 5 s.
pub fn desktop_ready() -> Result<(), AttachError> {
    desktop_worker().map(|_| ()).map_err(AttachError::Desktop)
}

/// The WorkerW that sits behind the desktop icons, spawning it if needed —
/// or why there is none (said by the caller: one retrying every few
/// seconds would otherwise fill the log).
unsafe fn find_worker_w() -> Result<isize, &'static str> {
    let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
    if progman.is_null() {
        return Err("no Progman window - is Explorer running?");
    }
    SendMessageTimeoutW(progman, PROGMAN_SPAWN_WORKERW, 0xD, 0x1, SMTO_NORMAL, 1000, ptr::null_mut());
    // Windows 11 24H2 and later: the new WorkerW is a child of Progman. It
    // shows up a beat after the message returns, so look a few times.
    for _ in 0..20 {
        let child = FindWindowExW(progman, ptr::null_mut(), wide("WorkerW").as_ptr(), ptr::null());
        if !child.is_null() {
            return Ok(child as isize);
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
        return Err("Progman spawned no WorkerW (neither as a child nor behind the icon view)");
    }
    Ok(found)
}

/// The page-side switch for reduced motion (through the same bridge as `layer_push`).
fn performance_push(reduced: bool) -> String {
    host_push(&format!("{{ performance: {{ value: '{}' }} }}", if reduced { "reduced" } else { "full" }))
}

/// Protocol `buttons` bitmask straight from the system, so a release the
/// hook happened to skip can never leave a phantom drag behind.
/// The release of a right press a page was given: to that page even if the
/// pointer wandered off it — Chromium raises a field's menu on the release
/// (Windows' way). Then, as after a left click, the desktop takes the
/// keyboard, so the menu's arrows, Enter and Escape reach the hook.
unsafe fn release_right(index: usize, pt: POINT) {
    if let Ok(guard) = STATE.try_lock() {
        if let Some(layer) = guard.as_ref().and_then(|state| state.layers.get(index)) {
            protocol(&layer.window, "Input.dispatchMouseEvent", right_press(layer, pt, false));
        }
    } // busy: the page misses the release and shows no menu; a second right-click does
    desktop_takes_keyboard();
}

fn right_press(layer: &Layer, pt: POINT, down: bool) -> serde_json::Value {
    json!({
        "type": if down { "mousePressed" } else { "mouseReleased" },
        "x": (pt.x - layer.rect.left) as f64 / layer.scale,
        "y": (pt.y - layer.rect.top) as f64 / layer.scale,
        "button": "right",
        // Windows never saw this button go down (the hook kept it), so
        // `buttons_held` cannot know — say it here.
        "buttons": if down { 2 } else { 0 },
        "clickCount": 1,
        "modifiers": modifiers(),
    })
}

fn buttons_held() -> u32 {
    let mut bits = 0;
    if key_held(VK_LBUTTON) {
        bits |= 1;
    }
    // A right button the hook kept from Windows is held all the same.
    if key_held(VK_RBUTTON) || RIGHT_TAKEN.load(Ordering::SeqCst) != NO_LAYER {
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

/// The point of `rect` nearest `pt`.
fn clamp_onto(rect: &RECT, pt: POINT) -> POINT {
    POINT { x: pt.x.clamp(rect.left, rect.right - 1), y: pt.y.clamp(rect.top, rect.bottom - 1) }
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
///
/// Through the layer's gate: one chain in flight at a time, and when it
/// ends, the latest wish is applied if it is not what that chain did.
/// Asked again for what is already so, it runs the chain again — a thaw
/// is also how a page that should be running is made sure to be.
fn set_frozen(window: &WebviewWindow, gate: &Arc<Gate>, frozen: bool) {
    if gate.want(frozen) {
        start_chain(window, gate, frozen);
    }
}

/// One layer's freeze and thaw: the state wanted, and whether a chain is
/// on its way. Before it, every change started a chain of its own, each
/// step sent from the answer to the one before — so a thaw sent while a
/// freeze was still going (a cover gone a second after it came, a page
/// slow to answer just after standby) could finish first, and the freeze's
/// last step then parked a page everything else took for running.
#[derive(Default)]
struct Gate {
    frozen: AtomicBool,
    busy: AtomicBool,
    /// What its page was last told of its layer (`layer_push`). Said to a
    /// frozen page it is lost, so it is said again at every thaw, as it is
    /// to a page that has just loaded.
    told: Mutex<String>,
}

impl Gate {
    fn tell(&self, push: &str) {
        if let Ok(mut told) = self.told.lock() {
            *told = push.to_string();
        }
    }

    /// Everything the page was told that it may not have heard: of its
    /// layer, and whether the PC is on battery.
    fn tell_again(&self, window: &WebviewWindow) {
        if let Ok(told) = self.told.lock() {
            let _ = window.eval(told.as_str());
        }
        let _ = window.eval(&performance_push(REDUCED.load(Ordering::SeqCst)));
    }

    /// Wish for a state; true when the caller is to start the chain (none
    /// was running — one that is applies the wish when it ends).
    fn want(&self, frozen: bool) -> bool {
        self.frozen.store(frozen, Ordering::SeqCst);
        !self.busy.swap(true, Ordering::SeqCst)
    }

    /// A chain that applied `applied` has ended: the state the next chain
    /// is to apply, if the wish changed meanwhile (the gate stays busy for
    /// it); otherwise the gate is free again.
    fn ended(&self, applied: bool) -> Option<bool> {
        let wanted = self.frozen.load(Ordering::SeqCst);
        if wanted != applied {
            return Some(wanted);
        }
        self.busy.store(false, Ordering::SeqCst);
        // A wish made between the load and the store found the gate busy
        // and left it to this chain; whoever wins the gate now applies it.
        let wanted = self.frozen.load(Ordering::SeqCst);
        (wanted != applied && !self.busy.swap(true, Ordering::SeqCst)).then_some(wanted)
    }
}

fn start_chain(window: &WebviewWindow, gate: &Arc<Gate>, frozen: bool) {
    let end = ChainEnd { window: window.clone(), gate: gate.clone(), applied: frozen };
    protocol_chain(window, if frozen { FREEZE } else { THAW }, end);
}

/// Carried down a freeze or thaw chain and dropped wherever the chain
/// ends — its last answer, a refused call, a page already gone, a closure
/// the webview never ran — so the gate hears of every ending, and a wish
/// that changed meanwhile is applied then.
struct ChainEnd {
    window: WebviewWindow,
    gate: Arc<Gate>,
    applied: bool,
}

impl Drop for ChainEnd {
    fn drop(&mut self) {
        if let Some(next) = self.gate.ended(self.applied) {
            start_chain(&self.window, &self.gate, next);
        } else if !self.applied {
            let (window, gate) = (self.window.clone(), self.gate.clone());
            relay(move || gate.tell_again(&window));
        }
    }
}

/// One call of a chain: the method, its parameters, and whether a refusal
/// is expected (and so not worth a log line).
struct ProtocolStep {
    method: &'static str,
    params: &'static str,
    quiet: bool,
}

/// Each of these is refused unless the one before it has landed — a
/// `Debugger.pause` sent alongside its `Debugger.enable` is answered
/// "Debugger agent is not enabled" and the room keeps running while
/// nobody is looking at it. They go one at a time.
const FREEZE: &[ProtocolStep] = &[
    ProtocolStep { method: "Animation.enable", params: "{}", quiet: false },
    ProtocolStep { method: "Animation.setPlaybackRate", params: r#"{"playbackRate":0}"#, quiet: false },
    ProtocolStep { method: "Debugger.enable", params: "{}", quiet: false },
    ProtocolStep { method: "Debugger.pause", params: "{}", quiet: false },
];
const THAW: &[ProtocolStep] = &[
    // Off the breakpoint first, should the debugger outlive the disable
    // (another DevTools client on the page keeps it enabled). Refused,
    // harmlessly, when the page is not paused — the usual case.
    ProtocolStep { method: "Debugger.resume", params: "{}", quiet: true },
    // Disabling the debugger is what resumes the page.
    ProtocolStep { method: "Debugger.disable", params: "{}", quiet: false },
    ProtocolStep { method: "Animation.setPlaybackRate", params: r#"{"playbackRate":1}"#, quiet: false },
];

/// Fire protocol calls in order, each from the answer to the one before;
/// `end` goes along and is dropped where the chain stops. Each step goes
/// through `relay`: the next one is sent from the answer to the last, on
/// the main thread, and `end` can be dropped there too — by WebView2
/// letting go of an answer that never came, as a layer's controller closes.
fn protocol_chain(window: &WebviewWindow, steps: &'static [ProtocolStep], end: ChainEnd) {
    let Some((step, rest)) = steps.split_first() else { return };
    let page = window.clone();
    relay(move || {
        let follow = page.clone();
        let _ = page.with_webview(move |webview| unsafe {
            let Ok(core) = webview.controller().CoreWebView2() else { return };
            let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result, answer| {
                if !step.quiet && (result.is_err() || answer.contains("\"error\"")) {
                    log(&format!("{} failed: {result:?} {answer}", step.method));
                }
                protocol_chain(&follow, rest, end);
                Ok(())
            }));
            if let Err(error) = core.CallDevToolsProtocolMethod(&HSTRING::from(step.method), &HSTRING::from(step.params), &done) {
                log(&format!("{}: {error}", step.method));
            }
        });
    });
}

/// The deep pause: hidden first, then suspended — WebView2 only suspends
/// an invisible controller, and a suspended page renders nothing and
/// trims its memory. Waking reverses the order (and repaints from scratch,
/// which is why it is opt-in and reserved for long covers). The script
/// must be running for the page to take the suspend, so the breakpoint is
/// lifted first.
fn set_suspended(window: &WebviewWindow, gate: &Arc<Gate>, paused: bool) {
    if paused {
        protocol(window, "Debugger.disable", json!({}));
    }
    let page = window.clone();
    let gate = gate.clone();
    let _ = window.with_webview(move |webview| unsafe {
        let controller = webview.controller();
        let Ok(core) = controller.CoreWebView2() else { return };
        let Ok(core3) = core.cast::<ICoreWebView2_3>() else { return };
        if paused {
            let _ = controller.SetIsVisible(false);
            let shown = controller.clone();
            let _ = core3.TrySuspend(&TrySuspendCompletedHandler::create(Box::new(move |result, suspended| {
                // Declined (a navigation or dialog in flight): back to the
                // plain pause rather than a hidden page left running — if
                // a pause is still the wish. Uncovered while the suspend
                // was pending, the page was resumed and thawed meanwhile,
                // and a freeze now would park it in plain view.
                if result.is_err() || !suspended {
                    let still_covered = gate.frozen.load(Ordering::SeqCst);
                    log(&format!(
                        "{}: suspend declined ({result:?}, {suspended}); {}",
                        page.label(),
                        if still_covered { "staying frozen" } else { "uncovered meanwhile, left running" }
                    ));
                    let _ = shown.SetIsVisible(true);
                    if still_covered {
                        set_frozen(&page, &gate, true);
                    }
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
///
/// An answer is not the whole story: a page whose frame never made it to
/// the screen answers like any other. What people see is checked by
/// looking at it (`sample_screen`).
///
/// With the display off (`display_on` false) a hidden page is left be:
/// Chromium may well take a dark panel for "hidden", and showing a page
/// nobody can see proves nothing. It is shown again once the display is on.
fn watch_alive(index: usize, layer: &Layer, beat: &mut Heartbeat, display_on: bool) {
    if beat.asked.is_none_or(|asked| asked.elapsed() >= HEARTBEAT_EVERY) {
        beat.asked = Some(Instant::now());
        // Keys sent so far — counted before asking, so the page has had them first.
        let sent = layer.keys_sent.load(Ordering::SeqCst);
        let (page, reveal) = (layer.window.clone(), layer.reveal.clone());
        let _ = layer.window.eval_with_callback(HEARTBEAT_SCRIPT, move |answer| {
            if let Ok(mut beats) = HEARTBEATS.lock() {
                if let Some(beat) = beats.get_mut(index) {
                    beat.answered = Instant::now();
                    (beat.visible, beat.video) = heartbeat_answer(&answer);
                    if beat.visible {
                        beat.recovery = 0;
                        beat.reshows = 0;
                        beat.reshow_at = None;
                    }
                    if let Some((seen, focused)) = heartbeat_keys(&answer) {
                        check_keys(&page, &reveal, beat, sent, seen, focused);
                    }
                    // Only where a frame is expected: on show, visible, the
                    // display on and the session unlocked (a paused page is
                    // not asked at all).
                    let expected = beat.visible && reveal.shown() && display_on && !SESSION_LOCKED.load(Ordering::SeqCst);
                    let wait = heartbeat_frame_wait(&answer).filter(|_| expected).unwrap_or(0);
                    if let Some(stopped) = drawing_news(beat.not_drawing, wait) {
                        beat.not_drawing = stopped;
                        log(&if stopped {
                            format!("{}: not drawing for {} s while on show", page.label(), wait / 1000)
                        } else {
                            format!("{}: drawing again", page.label())
                        });
                    }
                }
            }
        });
    }
    let quiet = beat.answered.elapsed();
    if quiet < QUIET_BEFORE_WAKE {
        // It answered recently; the only thing left to put right is a page
        // that is hidden while nothing covers it. Showing an already
        // visible controller does nothing, so it is hidden and shown — and
        // tried again, ever less often, until it says it is visible. Not
        // while its window is hidden on purpose (`Reveal`): its page may
        // well say so.
        let on_show = layer.reveal.shown();
        if display_on && on_show && !beat.visible && beat.reshow_at.is_none_or(|at| Instant::now() >= at) {
            log(&format!(
                "{}: hidden with nothing over it; hiding and showing it again (try {})",
                layer.window.label(),
                beat.reshows as u32 + 1
            ));
            reshow(&layer.window);
            set_frozen(&layer.window, &layer.gate, false);
            beat.reshow_at = Some(Instant::now() + reshow_backoff(beat.reshows));
            beat.reshows = beat.reshows.saturating_add(1);
        }
        return;
    }
    match beat.recovery {
        0 => {
            beat.recovery = 1;
            log(&format!("{}: no answer for {} s; waking it", layer.window.label(), quiet.as_secs()));
            set_suspended(&layer.window, &layer.gate, false);
            set_frozen(&layer.window, &layer.gate, false);
        }
        1 if quiet >= QUIET_BEFORE_RELOAD => {
            beat.recovery = 2;
            log(&format!("{}: still nothing after {} s; reloading the room", layer.window.label(), quiet.as_secs()));
            reload(&layer.window, &layer.reveal);
        }
        // Reloaded and still silent: try again, but not in a tight loop.
        2 if quiet >= QUIET_BEFORE_RELOAD * 3 => {
            beat.answered = Instant::now();
            beat.recovery = 1;
        }
        _ => {}
    }
}

/// How long after its `tries`-th hide-and-show a hidden page waits for the
/// next: twice the heartbeat, doubling, up to `RESHOW_BACKOFF_MAX`.
fn reshow_backoff(tries: u8) -> Duration {
    (HEARTBEAT_EVERY * 2u32.pow(u32::from(tries.min(8)) + 1)).min(RESHOW_BACKOFF_MAX)
}

/// The heartbeat's question; WebView2 hands back the answer as JSON. It
/// also counts the page's key-downs (a listener it puts in on first asking,
/// and again after a reload), for the key check — how many, never which.
/// And it asks for one animation frame per beat, answering how long the
/// last one asked for has been waiting (`frameWait`, ms; 0 once it came):
/// a page Chromium stops drawing — the DOM changing, nothing painted until
/// an input arrives — still answers "visible". One frame per beat, not a
/// frame loop, which would keep the compositor busy for nothing. A beat
/// after a long gap (the page was paused, hidden or asleep) starts afresh.
const HEARTBEAT_SCRIPT: &str = "(() => { const w = window; if (!w.__myroomKeys) { w.__myroomKeys = { n: 0 }; \
     addEventListener('keydown', () => { w.__myroomKeys.n++ }, true) } \
     const f = w.__myroomFrame, now = performance.now(), fresh = f && now - f.beat < 8000; \
     const frameWait = fresh && f.drawn === undefined ? Math.round(now - f.asked) : 0; \
     if (fresh && f.drawn === undefined) f.beat = now; else { const next = { asked: now, beat: now }; \
     w.__myroomFrame = next; requestAnimationFrame(() => { next.drawn = performance.now() }) } \
     return { visibility: document.visibilityState, video: !!document.querySelector('video'), \
     keys: w.__myroomKeys.n, focused: document.hasFocus(), frameWait } })()";

/// How long a frame the heartbeat asked for may wait before the page counts
/// as not drawing: most of a beat — a page that draws answers within a frame.
const NOT_DRAWING_MS: u64 = 4000;

/// How long the heartbeat's last frame has been waiting, in ms (0: it came).
fn heartbeat_frame_wait(answer: &str) -> Option<u64> {
    let answer: serde_json::Value = serde_json::from_str(answer).ok()?;
    answer.get("frameWait")?.as_u64()
}

/// News for the log about a page on show: `Some(true)` when it has just
/// stopped drawing (its frame waited `wait` ms), `Some(false)` when it
/// draws again, `None` when nothing changed.
fn drawing_news(not_drawing: bool, wait: u64) -> Option<bool> {
    let now = wait >= NOT_DRAWING_MS;
    (now != not_drawing).then_some(now)
}

/// The heartbeat's key count and whether the page thinks it has focus.
fn heartbeat_keys(answer: &str) -> Option<(u32, bool)> {
    let answer: serde_json::Value = serde_json::from_str(answer).ok()?;
    let keys = answer.get("keys")?.as_u64()? as u32;
    Some((keys, answer.get("focused").and_then(|value| value.as_bool()).unwrap_or(false)))
}

/// What the key check makes of an answer: keys sent since the last one
/// (`sent_now - sent_before`), keys the page counted since (`seen_now -
/// seen_before`; a count that went down is a reloaded page, starting
/// over). Lost: three or more sent and none arrived.
fn keys_lost(sent_before: u32, sent_now: u32, seen_before: u32, seen_now: u32) -> bool {
    let sent = sent_now.wrapping_sub(sent_before);
    let seen = if seen_now < seen_before { seen_now } else { seen_now - seen_before };
    sent >= 3 && seen == 0
}

/// Keys the room was sent that its page never heard: said in the log (how
/// many, never which), then put right — the page is told again that it has
/// focus; if the next answer still finds keys lost, it is reloaded (drafts
/// survive a reload).
fn check_keys(page: &WebviewWindow, reveal: &Reveal, beat: &mut Heartbeat, sent: u32, seen: u32, focused: bool) {
    let lost = keys_lost(beat.keys_sent, sent, beat.keys_seen, seen);
    let count = sent.wrapping_sub(beat.keys_sent);
    beat.keys_sent = sent;
    beat.keys_seen = seen;
    if !lost {
        if seen != 0 || count == 0 {
            beat.keys_lost = 0;
        }
        return;
    }
    beat.keys_lost = beat.keys_lost.saturating_add(1);
    if beat.keys_lost == 1 {
        log(&format!(
            "{}: {count} keys sent to the room never reached the page (it thinks it {} focus); telling it again that it has",
            page.label(),
            if focused { "has" } else { "has no" }
        ));
        emulate_focus(page);
    } else if beat.keys_lost == 2 {
        log(&format!("{}: keys still not reaching the page; reloading the room", page.label()));
        reload(page, reveal);
    }
}

/// The page counts as focused whatever Windows has in front: the room's
/// keys arrive through the DevTools protocol, never through focus, and a
/// page that thinks itself in the background has no business deciding
/// otherwise. On every load (and when the key check asks).
fn emulate_focus(window: &WebviewWindow) {
    protocol(window, "Emulation.setFocusEmulationEnabled", json!({ "enabled": true }));
}

/// Read the heartbeat's answer: whether the page is visible, and whether it
/// plays a video. Anything unreadable counts as neither.
fn heartbeat_answer(answer: &str) -> (bool, bool) {
    let answer: serde_json::Value = serde_json::from_str(answer).unwrap_or_default();
    let visible = answer.get("visibility").and_then(|value| value.as_str()) == Some("visible");
    let video = answer.get("video").and_then(|value| value.as_bool()).unwrap_or(false);
    (visible, video)
}

/// Load a layer's room afresh, whatever state its page got into. On the
/// room already (`#/room`, or a module open over it) it is reloaded in
/// place: navigating to the very URL it shows is a same-document fragment
/// change, which reloads nothing — the old way, the ladder's "reload" and
/// the heartbeat's did nothing at all on the bare room, and on
/// `#/room/<module>` only closed the module. Anywhere else it is sent back
/// to the room — at an address that differs before the fragment
/// (`fresh_room_url`): `#/simple` → `#/room` alone is a same-document
/// navigation too, no new page, and no new page means no `painted`, so the
/// window hidden for the reload stayed hidden the whole `REVEAL_TIMEOUT`.
/// On the main thread: asking a webview for its URL waits for that thread,
/// and the main thread's script callbacks may be waiting for `HEARTBEATS` —
/// held by the power tick that calls this.
///
/// Hidden until the new page has painted (`Reveal`): a reload on show went
/// from the last frame to nothing, the room's loading background (the
/// brown) and only then the room; now the desktop's picture shows for that
/// moment instead.
fn reload(window: &WebviewWindow, reveal: &Reveal) {
    reveal.hide_until_painted("reloaded");
    let page = window.clone();
    // Asked from a script's answer or a process failure too — on the main
    // thread, where `run_on_main_thread` runs at once: see `relay`.
    relay(move || {
        let ask = page.clone();
        let _ = ask.run_on_main_thread(move || {
            if page.url().is_ok_and(|url| on_the_room(&url)) {
                let _ = page.reload();
            } else if let Ok(url) = fresh_room_url(RELOADS.fetch_add(1, Ordering::SeqCst)) {
                let _ = page.navigate(url);
            }
        });
    });
}

/// Rooms loaded afresh from elsewhere (`reload`): each one's address differs.
static RELOADS: AtomicU32 = AtomicU32::new(1);

/// The room's address with a query no page before it had (`reload`): a
/// whole new document wherever the page was. The app routes by the
/// fragment, and the server and the service worker answer any query with
/// the app.
fn fresh_room_url(reload: u32) -> Result<tauri::Url, String> {
    format!("{}/?reload={reload}#/room", crate::APP_URL).parse::<tauri::Url>().map_err(|error| error.to_string())
}

/// Whether a page is on the room: the app's own origin, at `#/room` or
/// anywhere under it.
fn on_the_room(url: &tauri::Url) -> bool {
    url.origin().ascii_serialization() == crate::APP_URL && url.fragment().is_some_and(|fragment| fragment.starts_with("/room"))
}

/// Hide a layer's page and show it again. `SetIsVisible(true)` on a
/// controller WebView2 already takes for visible does nothing at all;
/// only a false → true round trip makes it show the page afresh
/// (tasks/lessons.md, 2026-09-19). Resumed too, in case something
/// suspended it. On the controller's thread, like every WebView2 call.
fn reshow(window: &WebviewWindow) {
    let _ = window.with_webview(|webview| unsafe {
        let _ = webview.controller().SetIsVisible(false);
    });
    let page = window.clone();
    thread::spawn(move || {
        thread::sleep(RESHOW_HIDDEN);
        let _ = page.with_webview(|webview| unsafe {
            let controller = webview.controller();
            if let Ok(core3) = controller.CoreWebView2().and_then(|core| core.cast::<ICoreWebView2_3>()) {
                let _ = core3.Resume();
            }
            let _ = controller.SetIsVisible(true);
            let _ = controller.NotifyParentWindowPositionChanged();
        });
    });
}

/// What a layer does about one of WebView2's processes failing under it.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Failure {
    /// The GPU process: the frame on screen went with it. A running page
    /// draws a new one by itself; a frozen one cannot until it is thawed —
    /// so the screen is looked at once the layer is next uncovered.
    FrameLost,
    /// The page's renderer died or hung: load the room again.
    Reload,
    /// The browser process: every page of it went too; start over.
    Reattach,
    /// "Unresponsive" while the page is parked at the breakpoint: that is
    /// the pause, not a hang (Lively ignores these while paused as well).
    Paused,
    /// Anything else (a utility or sandbox process, an iframe's renderer).
    Noted,
}

impl Failure {
    fn describe(self) -> &'static str {
        match self {
            Failure::FrameLost => "its frame went too; the screen is looked at once it is uncovered",
            Failure::Reload => "reloading the room",
            Failure::Reattach => "re-attaching the wallpaper",
            Failure::Paused => "ignored: a page parked at the breakpoint is meant to look hung",
            Failure::Noted => "nothing to do",
        }
    }
}

fn failure_reaction(kind: COREWEBVIEW2_PROCESS_FAILED_KIND, frozen: bool) -> Failure {
    match kind {
        COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED => Failure::FrameLost,
        COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => Failure::Reattach,
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE if frozen => Failure::Paused,
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED
        | COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE => Failure::Reload,
        _ => Failure::Noted,
    }
}

fn failure_kind_name(kind: COREWEBVIEW2_PROCESS_FAILED_KIND) -> &'static str {
    match kind {
        COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED => "browser process exited",
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED => "render process exited",
        COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE => "render process unresponsive",
        COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED => "frame render process exited",
        COREWEBVIEW2_PROCESS_FAILED_KIND_UTILITY_PROCESS_EXITED => "utility process exited",
        COREWEBVIEW2_PROCESS_FAILED_KIND_SANDBOX_HELPER_PROCESS_EXITED => "sandbox helper process exited",
        COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED => "GPU process exited",
        _ => "other process exited",
    }
}

fn failure_reason_name(reason: COREWEBVIEW2_PROCESS_FAILED_REASON) -> &'static str {
    match reason {
        COREWEBVIEW2_PROCESS_FAILED_REASON_UNRESPONSIVE => "unresponsive",
        COREWEBVIEW2_PROCESS_FAILED_REASON_TERMINATED => "terminated",
        COREWEBVIEW2_PROCESS_FAILED_REASON_CRASHED => "crashed",
        COREWEBVIEW2_PROCESS_FAILED_REASON_LAUNCH_FAILED => "failed to launch",
        COREWEBVIEW2_PROCESS_FAILED_REASON_OUT_OF_MEMORY => "out of memory",
        COREWEBVIEW2_PROCESS_FAILED_REASON_PROFILE_DELETED => "profile deleted",
        _ => "unexpected",
    }
}

/// The page's voice: a DevTools binding (`Runtime.addBinding`) the layer's
/// page calls with JSON — never WebView2's `postMessage`, whose channel is
/// Tauri's IPC: Tauri's handler, called first, fails on anything but its
/// own messages and WebView2 then calls no other handler; a string it
/// can't parse comes back as a console error, once per message.
pub const HOST_BINDING: &str = "myroomHost";

/// Put into every page a layer loads: tells the host what is under the
/// pointer as it changes, and at every press — bare desktop (the page's
/// own background, and whatever the app marks `data-desktop`), a text
/// field, or the room. And it tells the page the binding is there
/// (`myroom-host`): a page that has painted already says so at once
/// (src/core/desktop/firstPaint.ts).
const PAGE_SCRIPT: &str = r#"(() => {
  dispatchEvent(new Event('myroom-host'));
  if (window.__myroomUnder) return;
  window.__myroomUnder = true;
  // The binding is added as the page loads, maybe just after this runs.
  const send = (message) => typeof window.myroomHost === 'function' && window.myroomHost(JSON.stringify(message));
  const text = 'textarea, [contenteditable]:not([contenteditable="false"]), input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"]';
  const under = (target) => {
    const element = target instanceof Element ? target : null;
    if (!element || element === document.documentElement || element === document.body || element.id === 'root' || element.hasAttribute('data-desktop')) return 'desktop';
    const field = element.closest(text);
    if (field && !field.disabled && !field.readOnly) return 'text';
    return 'room';
  };
  let last = '';
  // The room shell checks the iframe window and its isolated origin before relaying.
  addEventListener('myroom-live-wallpaper-pointer', (event) => {
    const {phase, what} = event.detail || {};
    if (!['desktop', 'room', 'text'].includes(what) || !['over', 'down'].includes(phase)) return;
    last = what;
    send({myroom: phase, what});
  });
  addEventListener('pointermove', (event) => {
    const what = under(event.target);
    if (what !== last) { last = what; send({ myroom: 'over', what }); }
  }, { capture: true, passive: true });
  addEventListener('pointerdown', (event) => {
    last = under(event.target);
    send({ myroom: 'down', what: last });
  }, { capture: true, passive: true });
})()"#;

/// Hear a layer's page: what it says is under the pointer (`PAGE_SCRIPT`),
/// the pick from a menu it drew — and every context menu Chromium raises
/// for it. The browser's own menu never shows (a window of WebView2's over
/// the desktop, which the hooks would have to tell from everything else):
/// a text field's menu — spelling suggestions, cut, copy, paste — is handed
/// to the page to draw (src/core/desktop/HostContextMenu.tsx), any other is
/// dropped. Both handlers run on the main thread, which never takes
/// `STATE`; news for an attach already taken down is ignored.
fn watch_page(window: &WebviewWindow, reveal: Arc<Reveal>, index: usize, generation: u32) {
    let page = window.clone();
    let _ = window.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        // No saved passwords or form autofill on a wallpaper — and none of
        // their entries ("Import passwords") in a text field's menu.
        if let Ok(settings) = core.Settings().and_then(|settings| settings.cast::<ICoreWebView2Settings4>()) {
            let _ = settings.SetIsPasswordAutosaveEnabled(false);
            let _ = settings.SetIsGeneralAutofillEnabled(false);
            // No browser alert / confirm boxes either: they open as windows of
            // their own that the hooks never reach, so one sat on the desktop
            // unanswerable. The page asks in its own dialogs; a stray
            // `confirm()` now simply answers no.
            let _ = settings.SetAreDefaultScriptDialogsEnabled(false);
        }
        let heard = DevToolsProtocolEventReceivedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            if LIVE_GEN.load(Ordering::SeqCst) != generation {
                return Ok(());
            }
            let mut json = PWSTR::null();
            args.ParameterObjectAsJson(&mut json)?;
            if let Some(said) = binding_payload(&take_pwstr(json)) {
                page_said(index, &said, &reveal);
            }
            Ok(())
        }));
        let mut token = 0i64;
        let receiver = core.GetDevToolsProtocolEventReceiver(&HSTRING::from("Runtime.bindingCalled"));
        if let Err(error) = receiver.and_then(|receiver| receiver.add_DevToolsProtocolEventReceived(&heard, &mut token)) {
            log(&format!("{}: not told what is under the pointer: {error}", page.label()));
        }
        let Ok(core11) = core.cast::<ICoreWebView2_11>() else {
            log(&format!("{}: WebView2 too old for text-field menus; right-clicks stay with Explorer", page.label()));
            return;
        };
        let menu_page = page.clone();
        let asked = ContextMenuRequestedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            args.SetHandled(true)?;
            finish_menu(None, None, -1); // one still open, from before
            if LIVE_GEN.load(Ordering::SeqCst) != generation {
                return Ok(());
            }
            let target = args.ContextMenuTarget()?;
            let mut editable = BOOL::default();
            target.IsEditable(&mut editable)?;
            let pressed_at = RIGHT_AT
                .lock()
                .ok()
                .and_then(|mut at| at.take())
                .filter(|(_, when)| when.elapsed() < Duration::from_secs(2));
            if !editable.as_bool() {
                // The field had moved from under the pointer since the page
                // last said: what Explorer would have shown there.
                if let Some((pt, _)) = pressed_at {
                    desktop_takes_focus(true, pt);
                }
                return Ok(());
            }
            let (items, offered, names) = menu_items(&args.MenuItems()?);
            // Right-clicking a misspelt word selects it (Chromium does): that
            // word's suggestions, from the spell checker WebView2 itself uses.
            let mut selected = PWSTR::null();
            let _ = target.SelectionText(&mut selected);
            let word = take_pwstr(selected);
            let suggestions = spelling(word.trim());
            if DEBUG_INPUT.load(Ordering::SeqCst) {
                // Counts and names only: the words are the user's own.
                log(&format!(
                    "{}: text-field menu, {} items {names:?}, {}",
                    menu_page.label(),
                    offered.len(),
                    match &suggestions {
                        Some(list) => format!("a misspelt word with {} suggestions", list.len()),
                        None => "no misspelt word".into(),
                    }
                ));
            }
            if offered.is_empty() && suggestions.is_none() {
                return Ok(());
            }
            let spelling = suggestions.map_or(serde_json::Value::Null, |list| json!({ "word": word.trim(), "suggestions": list }));
            let serial = MENU_SERIAL.fetch_add(1, Ordering::SeqCst);
            let deferral = args.GetDeferral()?;
            PENDING_MENU.with(|slot| {
                *slot.borrow_mut() = Some(PendingMenu { layer: index, serial, offered, args: args.clone(), deferral })
            });
            let script = format!(
                "window.__myroomMenu ? window.__myroomMenu.open({serial}, {items}, {spelling}) \
                 : window.{HOST_BINDING}(JSON.stringify({{ myroom: 'menu', serial: {serial}, pick: -1 }}))"
            );
            let page = menu_page.clone();
            relay(move || {
                let _ = page.eval(script);
            });
            Ok(())
        }));
        let mut token = 0i64;
        if let Err(error) = core11.add_ContextMenuRequested(&asked, &mut token) {
            log(&format!("{}: not told of context menus: {error}", page.label()));
        }
    });
}

/// What the page passed to its binding, out of `Runtime.bindingCalled`'s
/// parameters — only calls of ours (another binding's are not).
pub fn binding_payload(event: &str) -> Option<String> {
    let event: serde_json::Value = serde_json::from_str(event).ok()?;
    (event.get("name")?.as_str()? == HOST_BINDING).then(|| event.get("payload")?.as_str().map(str::to_string))?
}

/// What a page said through its binding: what is under the pointer, the
/// pick from the menu it drew, or that it has painted its first frame.
fn page_said(index: usize, json: &str, reveal: &Reveal) {
    if DEBUG_INPUT.load(Ordering::SeqCst) {
        log(&format!("page {index} says {json}"));
    }
    let Ok(said) = serde_json::from_str::<serde_json::Value>(json) else { return };
    match said.get("myroom").and_then(|value| value.as_str()) {
        Some("over") | Some("down") => {
            let what = Under::named(said.get("what").and_then(|value| value.as_str())) as u8;
            if let Some(slot) = UNDER.get(index) {
                slot.store(what, Ordering::SeqCst);
            }
            if said["myroom"] == "down" {
                PRESS_UNDER.store(what, Ordering::SeqCst);
            } else {
                catchers_recheck();
            }
        }
        Some("menu") => {
            let serial = said.get("serial").and_then(|value| value.as_u64()).map(|serial| serial as u32);
            let pick = said.get("pick").and_then(|value| value.as_i64()).unwrap_or(-1) as i32;
            finish_menu(Some(index), serial, pick);
        }
        // Its first real frame is drawn (src/core/desktop/firstPaint.ts): its
        // window may be shown (`Reveal`). Whether the page was visible and
        // drew frames while it waited goes in the log — a hidden window's
        // page may get no animation frames at all.
        Some("painted") => {
            let visibility = said.get("visibility").and_then(|value| value.as_str()).unwrap_or("?");
            let frames = said.get("frames").and_then(|value| value.as_bool()).unwrap_or(false);
            reveal.show(Some(&format!("page {visibility}, {}", if frames { "frames drawn" } else { "no frames yet" })));
        }
        // "Add to dictionary": Windows' own user dictionary, which WebView2
        // checks too — the word is never marked again, here or anywhere.
        Some("learn") => {
            if let Some(word) = said.get("word").and_then(|value| value.as_str()).filter(|word| plain_word(word)) {
                SPELLER.with(|speller| {
                    if let Some(Some(checker)) = speller.borrow().as_ref() {
                        let _ = unsafe { checker.Add(&HSTRING::from(word)) };
                    }
                });
            }
        }
        // The room's look, for the taskbar and Start menu (src/taskbar.rs):
        // every layer says the same, and it is written once.
        Some("look") => crate::taskbar::heard(&said),
        // Settings → Wallpaper margins → Auto-detect: what else hugs this
        // layer's screen edges (src/edges.rs), answered as a host push. On a
        // thread of its own, since the main thread never takes `STATE`; a
        // page of a layer already taken down gets no answer.
        Some("edges") => {
            let label = reveal.label.clone();
            thread::spawn(move || {
                let layer = STATE.lock().ok().and_then(|state| {
                    let layer = state.as_ref()?.layers.get(index).filter(|layer| layer.window.label() == label)?;
                    Some((layer.window.clone(), layer.hwnd, layer.scale))
                });
                let Some((window, hwnd, scale)) = layer else { return };
                if let Some((monitor, work)) = unsafe { monitor_of(hwnd) } {
                    let windows = unsafe { crate::edges::windows_now() };
                    let clear = crate::edges::strips(&monitor, &work, &windows, scale).clear(&monitor);
                    let found = crate::edges::covers(&monitor, &clear, &windows, scale);
                    let _ = window.eval(host_push(&crate::edges::push(found, scale)));
                }
            });
        }
        _ => {}
    }
}

/// The page's menu closed: run the pick if it was one it was offered, and
/// let WebView2 go on. `serial`: the menu the answer is for — a late answer
/// to a menu already replaced is ignored. Taken out of its slot before
/// completing, in case completing comes back here.
fn finish_menu(layer: Option<usize>, serial: Option<u32>, pick: i32) {
    let menu = PENDING_MENU.with(|slot| {
        let mut slot = slot.borrow_mut();
        let answers = slot
            .as_ref()
            .is_some_and(|menu| layer.is_none_or(|layer| layer == menu.layer) && serial.is_none_or(|serial| serial == menu.serial));
        if answers { slot.take() } else { None }
    });
    if let Some(menu) = menu {
        unsafe {
            if menu.offered.contains(&pick) {
                let _ = menu.args.SetSelectedCommandId(pick);
            }
            let _ = menu.deferral.Complete();
        }
    }
}

/// WebView2's menu for a text field, for the page to draw: its editing
/// items (`KEPT_ITEMS`) — undo, cut, copy, paste… — separators never doubled
/// or at an end. The ids of the enabled items are what the page may pick.
unsafe fn menu_items(items: &ICoreWebView2ContextMenuItemCollection) -> (String, Vec<i32>, Vec<String>) {
    let (mut shown, mut offered, mut names) = (Vec::<serde_json::Value>::new(), Vec::new(), Vec::new());
    let mut count = 0u32;
    let _ = items.Count(&mut count);
    for at in 0..count {
        let Ok(item) = items.GetValueAtIndex(at) else { continue };
        let mut kind = COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND;
        let _ = item.Kind(&mut kind);
        if kind == COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SEPARATOR {
            if shown.last().is_some_and(|last| last.get("separator").is_none()) {
                shown.push(json!({ "separator": true }));
            }
            continue;
        }
        if kind == COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_SUBMENU {
            continue;
        }
        let (mut name, mut label, mut keys) = (PWSTR::null(), PWSTR::null(), PWSTR::null());
        let _ = item.Name(&mut name);
        let name = take_pwstr(name);
        if !KEPT_ITEMS.contains(&name.as_str()) {
            continue;
        }
        let _ = item.Label(&mut label);
        let _ = item.ShortcutKeyDescription(&mut keys);
        let (mut id, mut enabled) = (-1i32, BOOL::default());
        let _ = item.CommandId(&mut id);
        let _ = item.IsEnabled(&mut enabled);
        if enabled.as_bool() {
            offered.push(id);
        }
        let label = take_pwstr(label);
        names.push(name.clone());
        shown.push(json!({
            "id": id,
            "name": name,
            "label": menu_label(&label),
            "shortcut": take_pwstr(keys),
            "enabled": enabled.as_bool(),
        }));
    }
    while shown.last().is_some_and(|last| last.get("separator").is_some()) {
        shown.pop();
    }
    (serde_json::Value::Array(shown).to_string(), offered, names)
}

/// A menu label without its access-key ampersands ("&Copy" → "Copy",
/// "&&" → "&"): the page draws no access keys.
fn menu_label(label: &str) -> String {
    let mut out = String::new();
    let mut chars = label.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '&' {
            if chars.peek() == Some(&'&') {
                out.push('&');
                chars.next();
            }
            continue;
        }
        out.push(c);
    }
    out
}

/// A single word worth spell-checking: no spaces, not absurdly long.
fn plain_word(word: &str) -> bool {
    !word.is_empty() && word.chars().count() <= 64 && !word.chars().any(char::is_whitespace)
}

/// The suggestions Windows' spell checker — the one WebView2 uses on
/// Windows — has for `word`, in its own order; `None` when it is no
/// misspelt word (spelt right, more than one word, or no checker for the
/// user's language).
fn spelling(word: &str) -> Option<Vec<String>> {
    if !plain_word(word) {
        return None;
    }
    SPELLER.with(|speller| unsafe {
        let mut speller = speller.borrow_mut();
        let checker = speller.get_or_insert_with(|| new_speller()).as_ref()?;
        let text = HSTRING::from(word);
        // Spelt right: no error to enumerate.
        let mut error = None;
        let errors = checker.Check(&text).ok()?;
        if errors.Next(&mut error).is_err() || error.is_none() {
            return None;
        }
        let found = checker.Suggest(&text).ok()?;
        let mut suggestions = Vec::new();
        let mut slot = [PWSTR::null()];
        while suggestions.len() < MAX_SUGGESTIONS {
            let mut fetched = 0u32;
            if found.Next(&mut slot, Some(&mut fetched)).is_err() || fetched == 0 {
                break;
            }
            if let Ok(suggestion) = slot[0].to_string() {
                suggestions.push(suggestion);
            }
            CoTaskMemFree(Some(slot[0].0 as *const c_void));
        }
        Some(suggestions)
    })
}

/// Windows' spell checker for the user's display language — the language
/// WebView2 is started in (wry sets it from the same setting).
unsafe fn new_speller() -> Option<ISpellChecker> {
    let mut name = [0u16; 85];
    let length = LCIDToLocaleName(u32::from(GetUserDefaultUILanguage()), Some(&mut name), 0);
    let language = if length > 1 { String::from_utf16_lossy(&name[..length as usize - 1]) } else { "en-US".into() };
    let factory: ISpellCheckerFactory = CoCreateInstance(&SpellCheckerFactory, None, CLSCTX_INPROC_SERVER).ok()?;
    let tag = HSTRING::from(language.as_str());
    if !factory.IsSupported(PCWSTR(tag.as_ptr())).is_ok_and(|supported| supported.as_bool()) {
        log(&format!("no spell checker for {language}: text-field menus offer no suggestions"));
        return None;
    }
    factory.CreateSpellChecker(PCWSTR(tag.as_ptr())).ok()
}

/// Hear about WebView2's processes failing under a layer. Nothing did
/// before: a GPU-process crash 96 s after a wake from standby, with the
/// room frozen and its frame in that process, left no trace in the log.
/// The handler runs on the main thread and never takes `STATE`; news
/// about a layer of an attach already taken down is ignored.
fn watch_processes(window: &WebviewWindow, gate: Arc<Gate>, reveal: Arc<Reveal>, index: usize, generation: u32) {
    let page = window.clone();
    let _ = window.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else { return };
        let failed = page.clone();
        let handler = ProcessFailedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND_UNKNOWN_PROCESS_EXITED;
            if args.ProcessFailedKind(&mut kind).is_err() || LIVE_GEN.load(Ordering::SeqCst) != generation {
                return Ok(());
            }
            // Reason and exit code came with a later version of the interface.
            let (mut reason, mut code) = (COREWEBVIEW2_PROCESS_FAILED_REASON_UNEXPECTED, 0i32);
            if let Ok(details) = args.cast::<ICoreWebView2ProcessFailedEventArgs2>() {
                let _ = details.Reason(&mut reason);
                let _ = details.ExitCode(&mut code);
            }
            let reaction = failure_reaction(kind, gate.frozen.load(Ordering::SeqCst));
            log(&format!(
                "{}: WebView2 {} ({}, exit code {:#x}); {}",
                failed.label(),
                failure_kind_name(kind),
                failure_reason_name(reason),
                code as u32,
                reaction.describe()
            ));
            match reaction {
                Failure::FrameLost => {
                    FRAME_LOST.fetch_or(1u64 << (index % 64), Ordering::SeqCst);
                }
                Failure::Reload => reload(&failed, &reveal),
                Failure::Reattach => request_reattach(&format!("{}: WebView2's browser process exited", failed.label())),
                Failure::Paused | Failure::Noted => {}
            }
            Ok(())
        }));
        let mut token = 0i64;
        if let Err(error) = core.add_ProcessFailed(&handler, &mut token) {
            log(&format!("{}: not told of WebView2 process failures: {error}", page.label()));
        }
    });
}

/// The lock screen (or another secure desktop) is up: nobody sees the
/// wallpaper. (main.rs asks too: monitors seen on the lock screen are no
/// reason to re-attach.)
///
/// The session is asked first (`session_says_locked`). The input desktop
/// alone missed most of a lock: only the password prompt is a desktop of
/// its own (Winlogon's, which `OpenInputDesktop` cannot open) — the lock
/// screen picture before it runs on the ordinary desktop, so a locked
/// session read as unlocked until someone touched a key, and "unlocked"
/// again when the prompt closed back to the picture. The input desktop
/// is still asked, after: for UAC's secure desktop, and for when the
/// session can't say.
pub fn session_locked() -> bool {
    unsafe {
        if session_says_locked() == Some(true) {
            return true;
        }
        let desktop = OpenInputDesktop(0, 0, DESKTOP_READOBJECTS);
        if desktop.is_null() {
            return true;
        }
        CloseDesktop(desktop);
        false
    }
}

/// Whether this session is locked, as the session manager has it
/// (`WTSSessionInfoEx`'s `SessionFlags`) — `None` when it can't be asked
/// or doesn't know. A local call that waits on nothing of ours; the power
/// thread asks once a second, never while holding a lock. (The flags were
/// the wrong way round on Windows 7, which WebView2 no longer runs on.)
unsafe fn session_says_locked() -> Option<bool> {
    let mut buffer: *mut u16 = ptr::null_mut();
    let mut size = 0u32;
    let asked = WTSQuerySessionInformationW(WTS_CURRENT_SERVER_HANDLE, WTS_CURRENT_SESSION, WTSSessionInfoEx, &mut buffer, &mut size);
    if asked == 0 || buffer.is_null() {
        return None;
    }
    let info = (size as usize >= mem::size_of::<WTSINFOEXW>()).then(|| ptr::read_unaligned(buffer as *const WTSINFOEXW));
    WTSFreeMemory(buffer.cast());
    let info = info.filter(|info| info.Level == 1)?;
    match info.Data.WTSInfoExLevel1.SessionFlags as u32 {
        WTS_SESSIONSTATE_LOCK => Some(true),
        WTS_SESSIONSTATE_UNLOCK => Some(false),
        _ => None, // WTS_SESSIONSTATE_UNKNOWN
    }
}

/// Whether the display shows anything, by `GUID_CONSOLE_DISPLAY_STATE`:
/// 0 off, 1 on, 2 dimmed — and dimmed is still on.
fn display_shows(state: u32) -> bool {
    state != 0
}

fn display_on() -> bool {
    display_shows(DISPLAY.load(Ordering::SeqCst))
}

/// Hear the display go off and on (into `DISPLAY`) — once per process; the
/// registration lasts as long as it does. No window needed: Windows calls
/// back on a thread of its own, which only stores the state. Without this
/// a display turned off by its timeout — no lock, so nothing else noticed —
/// had the room looked at once a minute in the dark.
fn watch_display() {
    unsafe extern "system" fn changed(_context: *const c_void, kind: u32, setting: *const c_void) -> u32 {
        if kind == PBT_POWERSETTINGCHANGE && !setting.is_null() {
            let setting = &*(setting as *const POWERBROADCAST_SETTING);
            if setting.DataLength as usize >= mem::size_of::<u32>() {
                DISPLAY.store(ptr::read_unaligned(setting.Data.as_ptr() as *const u32), Ordering::SeqCst);
            }
        }
        0
    }
    DISPLAY_WATCH.call_once(|| unsafe {
        // Handed over by address and kept for the life of the process.
        let recipient: &'static mut DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS =
            Box::leak(Box::new(DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS { Callback: Some(changed), Context: ptr::null_mut() }));
        let mut registration = ptr::null_mut();
        let error = PowerSettingRegisterNotification(
            &GUID_CONSOLE_DISPLAY_STATE,
            DEVICE_NOTIFY_CALLBACK,
            recipient as *mut DEVICE_NOTIFY_SUBSCRIBE_PARAMETERS as HANDLE,
            &mut registration,
        );
        if error != 0 {
            log(&format!("not told when the display goes off (error {error}); looks go on regardless"));
        }
    });
}

unsafe fn on_battery() -> bool {
    let mut status: SYSTEM_POWER_STATUS = mem::zeroed();
    GetSystemPowerStatus(&mut status) != 0 && status.ACLineStatus == 0
}

/// What hides this monitor's wallpaper: the foreground window when it
/// fills the whole monitor, or any maximized window on it (a maximized
/// window behind a small dialog still hides the room). Overlays — tool
/// windows, click-through layers, cloaked windows from other virtual
/// desktops — are ignored, and so is the layer itself. Only windows in
/// front of the desktop count (`cover_in`): `EnumWindows` goes top to
/// bottom, and the scan stops at Explorer's desktop window.
unsafe fn cover_of(monitor: &RECT, work: &RECT, layer: isize) -> Cover {
    struct Scan {
        monitor: RECT,
        work: RECT,
        foreground: HWND,
        layer: isize,
        stack: Vec<Stacked>,
    }
    unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> i32 {
        let scan = &mut *(lparam as *mut Scan);
        let window = stacked(hwnd, scan.layer, &scan.monitor, &scan.work, scan.foreground);
        scan.stack.push(window);
        // Nothing beneath the desktop can hide it; nothing above a fullscreen window matters more.
        i32::from(!matches!(window, Stacked::Desktop | Stacked::Fullscreen))
    }
    let foreground = GetForegroundWindow();
    let mut scan = Scan { monitor: *monitor, work: *work, foreground, layer, stack: Vec::new() };
    EnumWindows(Some(visit), &mut scan as *mut Scan as LPARAM);
    cover_in(&scan.stack)
}

/// One top-level window as the cover scan sees it.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Stacked {
    /// Explorer's desktop (Progman, or a WorkerW holding it): everything
    /// after it in the Z-order is behind the desktop. Show desktop (Win+D)
    /// can raise it over windows it leaves maximized and not minimized —
    /// the room stayed frozen for hours behind windows nobody could see
    /// (desktop.log, 0.1.16: "frozen (Maximized)" through four "desktop in
    /// front" looks).
    Desktop,
    /// An app window maximized over this monitor's work area.
    Maximized,
    /// The foreground window, not maximized, filling this whole monitor.
    Fullscreen,
    /// Anything else: hidden, minimized, cloaked, an overlay, elsewhere.
    Other,
}

/// What hides the wallpaper, given the windows top first: a fullscreen
/// window or a maximized one in front of the desktop — never one behind it.
fn cover_in(stack: &[Stacked]) -> Cover {
    let mut cover = Cover::None;
    for window in stack {
        match window {
            Stacked::Desktop => break,
            Stacked::Fullscreen => return Cover::Fullscreen,
            Stacked::Maximized => cover = Cover::Maximized,
            Stacked::Other => {}
        }
    }
    cover
}

/// Sort one window for `cover_of`.
unsafe fn stacked(hwnd: HWND, layer: isize, monitor: &RECT, work: &RECT, foreground: HWND) -> Stacked {
    if hwnd as isize == layer || IsWindowVisible(hwnd) == 0 {
        return Stacked::Other;
    }
    let class = class_name(hwnd);
    if matches!(class.as_str(), "Progman" | "WorkerW") {
        return Stacked::Desktop;
    }
    if IsIconic(hwnd) != 0 || matches!(class.as_str(), "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") {
        return Stacked::Other;
    }
    let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
    if ex_style & (WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT) != 0 {
        return Stacked::Other;
    }
    let mut cloaked = 0u32;
    if DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED as u32, &mut cloaked as *mut u32 as *mut c_void, 4) == 0 && cloaked != 0 {
        return Stacked::Other;
    }
    let mut rect: RECT = mem::zeroed();
    if GetWindowRect(hwnd, &mut rect) == 0 {
        return Stacked::Other;
    }
    // A maximized window's frame overhangs the work area by its invisible
    // borders — and on a monitor without a taskbar it fills the monitor,
    // so zoomed is decided first; only a non-maximized foreground window
    // filling the monitor counts as fullscreen.
    if IsZoomed(hwnd) != 0 {
        return if encloses(&rect, work) { Stacked::Maximized } else { Stacked::Other };
    }
    if hwnd == foreground && encloses(&rect, monitor) {
        return Stacked::Fullscreen;
    }
    Stacked::Other
}

/// Fire a DevTools-protocol method at a layer's page. Runs on the webview's
/// thread; the answer is not needed. Through `relay`: script answers and
/// page loads ask for these too.
pub fn protocol(window: &WebviewWindow, method: &'static str, params: serde_json::Value) {
    let params = params.to_string();
    let page = window.clone();
    relay(move || {
        let _ = page.with_webview(move |webview| unsafe {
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
    });
}

/// A call into Tauri's window or webview API from wherever WebView2 has
/// the main thread — a script's or a protocol call's answer, a page load,
/// an event, a freeze chain's end — made from the relay's own thread
/// instead, in the order asked.
///
/// Tauri answers such a call made on the main thread there and then, by
/// looking the window up in its list of windows. It holds that list
/// mutably while it takes a window down, and taking one down closes its
/// WebView2 controller, which runs (or lets go of) callbacks of ours on
/// the way: a call from one of them panicked ("RefCell already mutably
/// borrowed") inside a callback that cannot unwind, and the app was gone —
/// 0.1.7, re-attaching a black layer after standby (tasks/lessons.md).
/// From any other thread, Tauri queues the same call for its event loop.
pub fn relay(call: impl FnOnce() + Send + 'static) {
    type Call = Box<dyn FnOnce() + Send>;
    static RELAY: OnceLock<Sender<Call>> = OnceLock::new();
    let sender = RELAY.get_or_init(|| {
        let (sender, calls) = mpsc::channel::<Call>();
        let _ = thread::Builder::new().name("webview relay".into()).spawn(move || {
            for call in calls {
                // A call that panics (the hook logs it) is not the relay's end.
                let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(call));
            }
        });
        sender
    });
    let _ = sender.send(Box::new(call));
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
    /// The pointer moved. Just pushed against a screen edge where the room
    /// cannot see it — over another app's window, such as an app bar on
    /// that edge (PowerToys' dock) or the taskbar — that monitor's page is
    /// told (`edge_push`): an auto-hiding dock on that edge comes out all
    /// the same, the way the taskbar's does. Once per arrival, not per move.
    /// Over the room itself (bare desktop) the page hears the pointer and
    /// its own strip on the edge does that. Only a page on show and running
    /// hears it — not one paused behind a maximized window, hidden waiting
    /// for its first paint, or behind the lock screen. Nothing is sent to
    /// the other window, and the foreground stays where it is.
    unsafe fn tell_edges(&mut self, pt: POINT) {
        let now = pushed_against(pt, &self.monitors);
        let arrived = edges_arrived(self.at_edge, now);
        self.at_edge = now;
        let Some(at) = now.filter(|_| arrived != 0) else { return };
        let monitor = self.monitors[at.monitor];
        let Some(index) = self.layers.iter().position(|layer| same_rect(&layer.rect, &monitor)) else { return };
        if self.layers[index].unseen() || SESSION_LOCKED.load(Ordering::SeqCst) {
            return;
        }
        // On the screen: the hook's point may be past its edge.
        if self.desk_spot(clamp_onto(&monitor, pt)) == DeskSpot::Bare {
            return;
        }
        let layer = &self.layers[index];
        for edge in Edge::ALL.into_iter().filter(|edge| arrived & edge.bit() != 0) {
            let _ = layer.window.eval(edge_push(edge));
            if DEBUG_INPUT.load(Ordering::SeqCst) {
                log(&format!("pointer at the {} edge over another window -> {}", edge.name(), layer.window.label()));
            }
        }
    }

    /// True when the pointer is over bare desktop. With icons shown that is
    /// the icon list minus the icons themselves; with icons hidden Explorer
    /// hides only the list, and its host `SHELLDLL_DefView` keeps covering
    /// the desktop (still above our layer), so a hit on it counts too.
    unsafe fn over_bare_desktop(&mut self, pt: POINT) -> bool {
        self.desk_spot(pt) == DeskSpot::Bare
    }

    /// What of the desktop is under the point. Explorer's icon list is
    /// asked (cross-process) only when the desktop is what the point is on —
    /// never over another window — and not at all with the icons hidden.
    unsafe fn desk_spot(&mut self, pt: POINT) -> DeskSpot {
        let hit = WindowFromPoint(pt);
        if hit.is_null() {
            return DeskSpot::Elsewhere;
        }
        let desktop = match class_name(hit).as_str() {
            "SysListView32" => {
                let parent = GetParent(hit);
                !parent.is_null() && class_name(parent) == "SHELLDLL_DefView"
            }
            // The catchers sit on the desktop, over the icons too.
            "SHELLDLL_DefView" | "WorkerW" | "Progman" | CATCHER_CLASS => true,
            _ => false,
        };
        if !desktop {
            DeskSpot::Elsewhere
        } else if self.over_icon(pt) {
            DeskSpot::Icon
        } else {
            DeskSpot::Bare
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
    /// A right press on one of the room's text fields goes to its page — a
    /// field's menu is where spelling suggestions, cut, copy and paste live
    /// (drawn by the page, see `watch_page`) — and is kept from Explorer,
    /// release and all. Anywhere else it stays Explorer's: the desktop
    /// menu, an icon's. The page says what is under the pointer; the icon
    /// list has the last word, since icons draw over the room.
    unsafe fn take_right_press(&mut self, pt: POINT) -> bool {
        let Some(index) = self.layers.iter().position(|layer| contains(&layer.rect, pt)) else { return false };
        if page_under(index) != Under::Text || self.layers[index].unseen() || !self.over_bare_desktop(pt) {
            return false;
        }
        if self.key_layer != index {
            self.release_keys("a press on another monitor's room");
            self.key_layer = index;
        }
        // The press focuses the field, as a left one would: the keyboard follows.
        ROOM_HAS_KEYS.store(true, Ordering::SeqCst);
        self.last_press = None; // not the first half of a double-click
        // The catcher must not take the press away from the hook's verdict.
        CATCH_PRESS.store(true, Ordering::SeqCst);
        RIGHT_TAKEN.store(index as u32, Ordering::SeqCst);
        if let Ok(mut at) = RIGHT_AT.lock() {
            *at = Some((pt, Instant::now()));
        }
        let layer = &self.layers[index];
        if DEBUG_INPUT.load(Ordering::SeqCst) {
            log(&format!("right press on a text field -> {} (kept from Explorer)", layer.window.label()));
        }
        protocol(&layer.window, "Input.dispatchMouseEvent", right_press(layer, pt, true));
        true
    }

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
        let info = &*(lparam as *const MSLLHOOKSTRUCT);
        if info.flags & LLMHF_INJECTED != 0 && info.dwExtraInfo == EMPTY_INPUT_MARK {
            // Our own empty input (`foreground_on_input`): nothing for the room.
            return CallNextHookEx(ptr::null_mut(), code, wparam, lparam);
        }
        if info.flags & LLMHF_INJECTED == 0 {
            foreground_on_input();
        }
        if matches!(wparam as u32, WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN) {
            PRESS_HOOK_AT.store(GetTickCount64(), Ordering::SeqCst);
        }
        let button = matches!(
            wparam as u32,
            WM_LBUTTONDOWN | WM_LBUTTONUP | WM_RBUTTONDOWN | WM_RBUTTONUP | WM_MBUTTONDOWN | WM_MBUTTONUP
        );
        if button && on_the_desktop((*(lparam as *const MSLLHOOKSTRUCT)).pt) {
            DESKTOP_PRESS_AT.store(GetTickCount64(), Ordering::SeqCst);
        }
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
        // The press the catcher took is over once nothing is held: the
        // next hit-test is the usual one again.
        if matches!(wparam as u32, WM_LBUTTONUP | WM_RBUTTONUP | WM_MBUTTONUP) && BUTTONS.load(Ordering::SeqCst) == 0 {
            CATCH_PRESS.store(false, Ordering::SeqCst);
        }
        if forward_mouse(wparam as u32, &*(lparam as *const MSLLHOOKSTRUCT)) {
            // A right-click on one of the room's text fields: the page's
            // alone, Explorer sees neither half (see `RIGHT_TAKEN`).
            return 1;
        }
    }
    CallNextHookEx(ptr::null_mut(), code, wparam, lparam)
}

/// Forward a mouse event to the room; true when Explorer must not see it
/// (only ever a right-click on a text field, see `take_right_press`).
unsafe fn forward_mouse(msg: u32, info: &MSLLHOOKSTRUCT) -> bool {
    // A release whose press went to a page goes there too — even with the
    // state busy: Explorer must never get a release without its press.
    if msg == WM_RBUTTONUP {
        let index = RIGHT_TAKEN.swap(NO_LAYER, Ordering::SeqCst);
        if index != NO_LAYER {
            release_right(index as usize, info.pt);
            return true;
        }
    }
    let Ok(mut guard) = STATE.try_lock() else {
        // Busy for a moment (the power check): this press reaches no page,
        // so it can't leave the room holding the keyboard — the next Enter
        // may be meant for the icon it landed on.
        if matches!(msg, WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN) {
            ROOM_HAS_KEYS.store(false, Ordering::SeqCst);
        }
        return false;
    };
    let Some(state) = guard.as_mut() else { return false };
    if msg == WM_MOUSEMOVE {
        // Every move, before the throttle below: the catchers follow the pointer.
        let layer = state.layers.iter().position(|layer| contains(&layer.rect, info.pt));
        POINTER_LAYER.store(layer.map_or(NO_LAYER, |index| index as u32), Ordering::SeqCst);
        catchers_follow_pointer();
        // Unthrottled too: a pointer flicked at an edge may only touch it.
        state.tell_edges(info.pt);
    }
    // The left button, moves and the wheel go through. A right press goes
    // to the page only on one of its text fields — for the field's menu,
    // spelling suggestions and all; anywhere else it is Explorer's (the
    // desktop menu, an icon's), and the room has no use for a middle one.
    let (kind, button, bit) = match msg {
        WM_MOUSEMOVE => ("mouseMoved", "none", 0),
        WM_LBUTTONDOWN => ("mousePressed", "left", 1),
        WM_LBUTTONUP => ("mouseReleased", "left", 1),
        WM_MOUSEWHEEL | WM_MOUSEHWHEEL => ("mouseWheel", "none", 0),
        WM_RBUTTONDOWN => {
            if state.take_right_press(info.pt) {
                return true;
            }
            state.release_keys("a right press off the room's text fields");
            return false;
        }
        WM_MBUTTONDOWN => {
            state.release_keys("a middle press");
            return false;
        }
        _ => return false,
    };
    let _ = bit;
    let pt = info.pt;
    let now = Instant::now();
    if kind == "mouseReleased" && mem::take(&mut state.press_to_desktop) {
        // A desktop click, Explorer's keys and all. But a click there can
        // leave nothing in front, and keys with nowhere to go reach no one.
        desktop_takes_keyboard();
        return false;
    }
    // Moves are throttled to a frame before the (cross-process) hit-test
    // below, so the hook stays cheap at any polling rate.
    if kind == "mouseMoved" {
        if state.last_move.is_some_and(|last| now.duration_since(last) < MOVE_INTERVAL) {
            // The pointer may come to rest on this one: look once it has.
            look_again_soon(pt);
            return false;
        }
        state.last_move = Some(now);
    }
    let over_layer = state.layers.iter().position(|layer| contains(&layer.rect, pt));
    let spot = if over_layer.is_some() { state.desk_spot(pt) } else { DeskSpot::Elsewhere };
    if kind == "mouseMoved" {
        let on_icon = spot == DeskSpot::Icon;
        if OVER_ICON.swap(on_icon, Ordering::SeqCst) != on_icon {
            catchers_follow_pointer();
        }
    }
    let forwarded = spot == DeskSpot::Bare;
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
        return false;
    }
    let index = over_layer.unwrap();
    if state.layers[index].unseen() {
        // Covered, locked or hidden: nothing to see, nothing to forward —
        // and no keyboard for a room nobody can see.
        if kind == "mousePressed" {
            state.release_keys("a press on a room nobody can see");
        }
        return false;
    }
    let click_count = match kind {
        "mousePressed" => {
            PRESS_UNDER.store(Under::Unknown as u8, Ordering::SeqCst);
            match press_owner(icons_shown(), page_under(index)) {
                PressOwner::Desktop => {
                    // Bare desktop with its icons shown: Explorer selects, drags
                    // its marquee and keeps the keyboard; the page is not sent
                    // the press (a drag from here would select text in the cards
                    // it crosses).
                    state.press_to_desktop = true;
                    state.release_keys("a press on bare desktop");
                    if DEBUG_INPUT.load(Ordering::SeqCst) {
                        log(&format!("press at ({},{}) is the desktop's (icons shown)", pt.x, pt.y));
                    }
                    return false;
                }
                // Not the icon view's: the catcher answers for this press and
                // its drag (see `catcher_wants`).
                PressOwner::Room { catch } => CATCH_PRESS.store(catch, Ordering::SeqCst),
            }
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
        let delta = (info.mouseData >> 16) as u16 as i16;
        let (dx, dy) = wheel_pixels(delta, msg == WM_MOUSEHWHEEL);
        params["deltaX"] = json!(dx);
        params["deltaY"] = json!(dy);
    }
    protocol(&layer.window, "Input.dispatchMouseEvent", params);
    if kind == "mouseReleased" {
        // The hover the press was judged by can trail the pointer by a frame;
        // the page saw the press itself. Bare desktop after all (only ever
        // with the icons shown): the keys are Explorer's.
        if Under::from_byte(PRESS_UNDER.swap(Under::Unknown as u8, Ordering::SeqCst)) == Under::Desktop && icons_shown() {
            state.release_keys("the page found bare desktop under the press");
            desktop_takes_keyboard();
        } else if ROOM_HAS_KEYS.load(Ordering::SeqCst) {
            desktop_takes_keyboard();
        }
    }
    false
}

/// After a click on the room Windows usually has no foreground window, and
/// keystrokes with nowhere to go never reach a low-level hook — typing
/// silently did nothing, though the click worked. With nothing in front
/// any process may set the foreground, so hand it to Explorer's desktop:
/// keys then pass through the hook again (and `keep_from_explorer` keeps
/// them off the icons). The press has been processed by the time its
/// release arrives, so this runs on the release.
///
/// Sometimes another window is still in front after the click — it kept
/// the keyboard. If that window belongs to an app running as administrator
/// Windows keeps its keystrokes from our hook altogether: typing on the
/// room did nothing, the watch's re-installed hooks heard nothing either,
/// and only opening MyRoom's own window (which moves the focus) helped.
/// So any window but the desktop is taken from too; the click that just
/// went to our catcher is what lets us.
unsafe fn desktop_takes_keyboard() {
    let front = GetAncestor(GetForegroundWindow(), GA_ROOT);
    FRONT_AT_CLICK.store(front as isize, Ordering::SeqCst);
    if !front.is_null() && desktop_in_front(front) {
        return;
    }
    let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
    if progman.is_null() {
        return;
    }
    let taken = SetForegroundWindow(progman) != 0;
    if taken {
        FRONT_AT_CLICK.store(progman as isize, Ordering::SeqCst);
    } else if front.is_null() {
        FOREGROUND_OWED.store(true, Ordering::SeqCst);
    }
    if !front.is_null() {
        log(&format!("{} still had the keyboard after a click on the room; desktop given it: {taken}", describe_window(front)));
    } else if DEBUG_INPUT.load(Ordering::SeqCst) {
        log(&format!("nothing in front after the click; desktop given the keyboard: {taken}"));
    }
}

/// What was in front (its root) when the room last took the keyboard: the
/// watch tells a window that kept the keyboard through the click from one
/// the owner switched to afterwards.
static FRONT_AT_CLICK: AtomicIsize = AtomicIsize::new(0);

/// The desktop is owed the foreground: nothing was in front when the room
/// took the keys (`desktop_came_to_front`), and Windows refused to hand it
/// over. Its foreground lock lets only the process an input went to change
/// the foreground for a while after the owner's last input — after Win+D
/// or a minimize, not us — and with nothing in front keys reach no hook,
/// so the room's shortcuts did nothing until a click (0.1.16: refused 7
/// times in a day). Tried again on the next real input (`foreground_on_input`).
static FOREGROUND_OWED: AtomicBool = AtomicBool::new(false);
/// `dwExtraInfo` of the empty input `foreground_on_input` sends, so the
/// mouse hook knows it for its own.
const EMPTY_INPUT_MARK: usize = 0x4D59_524F;

/// The first real input since the desktop was owed the foreground — a move
/// or press the mouse hook hears, a key the raw-input watch hears: hand it
/// over now, while Windows counts that input as ours. Only while nothing
/// is in front and the room still holds the keys: an app the owner went to
/// keeps its keyboard. If Windows refuses even then, once more right after
/// an input of our own that does nothing — no movement, no button — which
/// makes this process the last to give input. Once per hand-off; a click
/// on the room hands it over as always (`desktop_takes_keyboard`).
unsafe fn foreground_on_input() {
    if !FOREGROUND_OWED.load(Ordering::Relaxed) || !FOREGROUND_OWED.swap(false, Ordering::SeqCst) {
        return;
    }
    if !GetForegroundWindow().is_null() || !ROOM_HAS_KEYS.load(Ordering::SeqCst) {
        return;
    }
    let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
    if progman.is_null() {
        return;
    }
    let mut how = "";
    let mut taken = SetForegroundWindow(progman) != 0;
    if !taken {
        let empty = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT { dx: 0, dy: 0, mouseData: 0, dwFlags: 0, time: 0, dwExtraInfo: EMPTY_INPUT_MARK },
            },
        };
        how = ", after an empty input of our own";
        taken = SendInput(1, &empty, mem::size_of::<INPUT>() as i32) == 1 && SetForegroundWindow(progman) != 0;
    }
    if taken {
        FRONT_AT_CLICK.store(progman as isize, Ordering::SeqCst);
    }
    log(&format!("desktop in front: the desktop was given the foreground: {taken} (on the next input{how})"));
}

/// When a button last went down or up on the desktop itself — an icon,
/// bare desktop, the room (`GetTickCount64`). Such a click decides where
/// the keys go (an icon's are Explorer's, the room's the room's), and the
/// foreground moving to the desktop just after it is its doing.
static DESKTOP_PRESS_AT: AtomicU64 = AtomicU64::new(0);
/// How long after a click on the desktop a move of the foreground to it is
/// taken for that click's.
const DESKTOP_PRESS_SETTLES_MS: u64 = 1000;
/// How long after the foreground moves, and after a window starts to
/// minimize (Windows may hand the next window the front as it goes), the
/// desktop is looked at (`desktop_came_to_front`) — each event pushing the
/// look back. The input thread's timer for it (`SetTimer` with no window).
const FRONT_SETTLES_MS: u32 = 100;
const MINIMIZE_SETTLES_MS: u32 = 400;
static FRONT_TIMER: AtomicUsize = AtomicUsize::new(0);

/// Whether a point is on the desktop itself: Explorer's desktop windows or
/// a catcher — whatever lies on top there, the room, the icons. The
/// window under it is asked of `WindowFromPoint`, which sends nothing to
/// another thread's windows.
unsafe fn on_the_desktop(pt: POINT) -> bool {
    let root = GetAncestor(WindowFromPoint(pt), GA_ROOT);
    !root.is_null() && desktop_in_front(root)
}

/// A window came to the front, or one started to minimize: look at what is
/// in front once it has settled (input thread).
unsafe extern "system" fn front_moved(
    _hook: HWINEVENTHOOK,
    event: u32,
    _hwnd: HWND,
    _object: i32,
    _child: i32,
    _thread: u32,
    _time: u32,
) {
    look_at_the_front_soon(if event == EVENT_SYSTEM_MINIMIZESTART { MINIMIZE_SETTLES_MS } else { FRONT_SETTLES_MS });
}

/// Book the look at what is in front `after` ms from now — the one timer,
/// pushed back by every event (a thread timer is replaced by its id).
unsafe fn look_at_the_front_soon(after: u32) {
    let timer = SetTimer(ptr::null_mut(), FRONT_TIMER.load(Ordering::SeqCst), after, Some(front_settled));
    FRONT_TIMER.store(timer, Ordering::SeqCst);
}

unsafe extern "system" fn front_settled(_hwnd: HWND, _msg: u32, timer: usize, _time: u32) {
    KillTimer(ptr::null_mut(), timer);
    let _ = FRONT_TIMER.compare_exchange(timer, 0, Ordering::SeqCst, Ordering::SeqCst);
    desktop_came_to_front();
}

/// The desktop is what is in front and nobody clicked it — windows were
/// minimized, Show desktop (Win+D) was used, the last window closed: the
/// room takes the keys at once, as if it had been clicked, so the owner's
/// shortcuts reach it without a click first. With no window in front at
/// all the desktop is handed the foreground (any process may set it then),
/// or keys would reach no hook (`desktop_takes_keyboard`). A click on the
/// desktop just before decided already — an icon's keys stay Explorer's —
/// and so does a button still held. Another app coming to the front takes
/// the keys back as before (`route_key`, `check_hooks`), and Windows' own
/// keys pass as before (`keep_from_explorer`). Input thread only.
unsafe fn desktop_came_to_front() {
    let front = GetAncestor(GetForegroundWindow(), GA_ROOT);
    let what = if front.is_null() {
        Front::Nothing
    } else if explorer_in_front(front) {
        Front::Desktop
    } else {
        Front::Other
    };
    if what != Front::Other {
        // Whatever covered the room may be gone: it should be running by
        // the time the owner reaches for it, not up to a second later.
        check_covers_soon();
    }
    let since_click = GetTickCount64().saturating_sub(DESKTOP_PRESS_AT.load(Ordering::SeqCst));
    let held = BUTTONS.load(Ordering::SeqCst) != 0;
    let (has_keys, locked) = (ROOM_HAS_KEYS.load(Ordering::SeqCst), SESSION_LOCKED.load(Ordering::SeqCst));
    if !desktop_takes_keys(what, has_keys, locked, held, since_click) {
        return;
    }
    let Ok(mut guard) = STATE.try_lock() else {
        // Busy for a moment (the power check): look again shortly.
        look_at_the_front_soon(FRONT_SETTLES_MS);
        return;
    };
    let Some(state) = guard.as_mut().filter(|state| !state.layers.is_empty()) else { return };
    // The keys go to the room the owner is looking at — the monitor the
    // pointer was last over — not to whichever was last clicked (or the
    // first, after a re-attach).
    let pointer = POINTER_LAYER.load(Ordering::SeqCst) as usize;
    if pointer < state.layers.len() {
        state.key_layer = pointer;
    }
    drop(guard);
    let how = if front.is_null() {
        let progman = FindWindowW(wide("Progman").as_ptr(), ptr::null());
        let taken = !progman.is_null() && SetForegroundWindow(progman) != 0;
        FRONT_AT_CLICK.store(progman as isize, Ordering::SeqCst);
        FOREGROUND_OWED.store(!taken && !progman.is_null(), Ordering::SeqCst);
        let again = if taken { "" } else { "; tried again on the next input" };
        format!("nothing was in front; the desktop was given the foreground: {taken}{again}")
    } else {
        FRONT_AT_CLICK.store(front as isize, Ordering::SeqCst);
        format!("{} came to the front", class_name(front))
    };
    ROOM_HAS_KEYS.store(true, Ordering::SeqCst);
    log(&format!("desktop in front: keys go to the room ({how})"));
}

/// What is in front, as `desktop_takes_keys` sees it: no window at all,
/// Explorer's desktop (Progman, a WorkerW), or anything else — an app, the
/// taskbar, a catcher (only ever in front after a click on it).
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Front {
    Nothing,
    Desktop,
    Other,
}

/// Whether the room takes the keys now that `front` is in front (see
/// `desktop_came_to_front`): the desktop, or nothing at all — unless the
/// room has them already, the session is locked, a button is held, or a
/// click on the desktop came `since_click` ms ago, too lately not to be
/// what put it there.
fn desktop_takes_keys(front: Front, has_keys: bool, locked: bool, held: bool, since_click: u64) -> bool {
    front != Front::Other && !has_keys && !locked && !held && since_click >= DESKTOP_PRESS_SETTLES_MS
}

/// A window for the log: its class, its program, and whether that program
/// runs as administrator — keys typed into such a window never reach our
/// hook (Windows keeps lesser programs out of its input).
fn describe_window(hwnd: HWND) -> String {
    if hwnd.is_null() {
        return "no window".into();
    }
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(hwnd, &mut pid) };
    let (program, elevated) = unsafe { program_of(pid) };
    let rights = match elevated {
        Some(true) => ", as administrator",
        Some(false) => "",
        None => ", rights unknown",
    };
    format!("{} ({}{rights})", class_name(hwnd), program.unwrap_or_else(|| format!("process {pid}")))
}

/// A process's program file name and whether it runs elevated (`None`
/// where Windows won't say).
unsafe fn program_of(pid: u32) -> (Option<String>, Option<bool>) {
    let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
    if process.is_null() {
        return (None, None);
    }
    let mut path = [0u16; 260];
    let mut length = path.len() as u32;
    let program = (QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut length) != 0).then(|| {
        let full = String::from_utf16_lossy(&path[..length as usize]);
        full.rsplit('\\').next().unwrap_or(&full).to_string()
    });
    let mut token: HANDLE = ptr::null_mut();
    let mut elevated = None;
    if OpenProcessToken(process, TOKEN_QUERY, &mut token) != 0 {
        let mut elevation = TOKEN_ELEVATION { TokenIsElevated: 0 };
        let mut size = 0u32;
        let wanted = mem::size_of::<TOKEN_ELEVATION>() as u32;
        if GetTokenInformation(token, TokenElevation, (&mut elevation as *mut TOKEN_ELEVATION).cast(), wanted, &mut size) != 0 {
            elevated = Some(elevation.TokenIsElevated != 0);
        }
        CloseHandle(token);
    }
    CloseHandle(process);
    (program, elevated)
}

unsafe extern "system" fn key_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        KEY_HOOK_AT.store(GetTickCount64(), Ordering::SeqCst);
    }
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
    if layer.unseen() {
        // Covered, locked or hidden (waiting for its page to paint after a
        // reload or an attach, retired until its re-attach, still paused for
        // the moment after Win+D): nothing to see, nothing to type into. The
        // page misses the key — but a key the room holds must still not
        // reach the icon view behind it, as when the state is busy: letters
        // select icons there, Enter opens one, Delete recycles it.
        skip(&format!("{} is {}", layer.window.label(), if layer.paused { "paused" } else { "not on show" }));
        return explorer_in_front(foreground) && keep_from_explorer(vk, modifiers(), altgr_held());
    }
    let modifiers = dispatch_key(&layer.window, down, repeat, vk, scan);
    if down {
        layer.keys_sent.fetch_add(1, Ordering::SeqCst);
    }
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

// Windows reports 120 units per notch. WebView2 expects CSS pixels.
// Use three 20px text lines per notch and preserve high-resolution touchpad fractions.
fn wheel_pixels(delta: i16, horizontal: bool) -> (f64, f64) {
    let pixels = f64::from(delta) * (60.0 / 120.0);
    if horizontal { (pixels, 0.0) } else { (0.0, -pixels) }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::edges::Covers;

    #[test]
    fn wheel_and_touchpad_units_follow_the_same_pixel_scale() {
        assert_eq!(wheel_pixels(-120, false), (0.0, 60.0));
        assert_eq!(wheel_pixels(120, false), (0.0, -60.0));
        assert_eq!(wheel_pixels(1, false), (0.0, -0.5));
        assert_eq!(wheel_pixels(30, true), (15.0, 0.0));
        assert_eq!(wheel_pixels(-240, true), (-120.0, 0.0));
    }

    fn rect(left: i32, top: i32, right: i32, bottom: i32) -> RECT {
        RECT { left, top, right, bottom }
    }

    #[test]
    fn a_maximized_window_in_front_of_the_desktop_covers_it() {
        use Stacked::*;
        assert_eq!(cover_in(&[Other, Maximized, Other, Desktop]), Cover::Maximized);
        // Behind a small dialog it still does.
        assert_eq!(cover_in(&[Other, Other, Maximized, Desktop]), Cover::Maximized);
        assert_eq!(cover_in(&[Other, Other, Desktop]), Cover::None);
        assert_eq!(cover_in(&[]), Cover::None);
    }

    #[test]
    fn a_window_behind_the_desktop_covers_nothing() {
        use Stacked::*;
        // Show desktop (Win+D) raised the desktop over windows it left
        // maximized: the room stayed frozen behind them (0.1.16 desktop.log).
        assert_eq!(cover_in(&[Other, Desktop, Maximized, Maximized]), Cover::None);
        assert_eq!(cover_in(&[Desktop, Fullscreen]), Cover::None);
        // One in front of the raised desktop still covers it.
        assert_eq!(cover_in(&[Maximized, Desktop, Maximized]), Cover::Maximized);
    }

    #[test]
    fn a_fullscreen_window_wins_over_a_maximized_one() {
        use Stacked::*;
        assert_eq!(cover_in(&[Maximized, Fullscreen, Desktop]), Cover::Fullscreen);
        assert_eq!(cover_in(&[Fullscreen, Maximized, Desktop]), Cover::Fullscreen);
    }

    #[test]
    fn with_the_icons_hidden_every_press_is_the_rooms_as_before() {
        for under in [Under::Unknown, Under::Desktop, Under::Room, Under::Text] {
            assert_eq!(press_owner(false, under), PressOwner::Room { catch: false });
        }
    }

    #[test]
    fn with_the_icons_shown_bare_room_is_desktop_and_content_is_kept_from_the_icon_view() {
        assert_eq!(press_owner(true, Under::Desktop), PressOwner::Desktop);
        assert_eq!(press_owner(true, Under::Room), PressOwner::Room { catch: true });
        assert_eq!(press_owner(true, Under::Text), PressOwner::Room { catch: true });
        assert_eq!(press_owner(true, Under::Unknown), PressOwner::Room { catch: false });
    }

    #[test]
    fn a_window_in_the_log_says_whose_it_is() {
        assert_eq!(describe_window(ptr::null_mut()), "no window");
        let (program, elevated) = unsafe { program_of(std::process::id()) };
        assert!(program.is_some_and(|name| name.ends_with(".exe") && !name.contains('\\')), "a bare file name");
        assert!(elevated.is_some(), "a process may always ask about itself");
    }

    #[test]
    fn catchers_step_aside_only_over_bare_desktop() {
        assert!(catchers_aside_over(Under::Desktop, false));
        assert!(!catchers_aside_over(Under::Room, false));
        assert!(!catchers_aside_over(Under::Text, false));
        // Nothing said yet: as before pages could say, the catchers stay.
        assert!(!catchers_aside_over(Under::Unknown, false));
        // An icon is Explorer's wherever it sits, and the page is not told of it.
        assert!(catchers_aside_over(Under::Room, true));
        assert!(catchers_aside_over(Under::Unknown, true));
    }

    /// The owner's laptop: one 2880×1800 monitor.
    const LAPTOP: RECT = RECT { left: 0, top: 0, right: 2880, bottom: 1800 };

    fn at(x: i32, y: i32) -> POINT {
        POINT { x, y }
    }

    fn edges_on(monitor: usize, edges: &[Edge]) -> Option<AtEdge> {
        Some(AtEdge { monitor, edges: edges.iter().fold(0, |bits, edge| bits | edge.bit()) })
    }

    #[test]
    fn the_pointer_pushed_against_a_screen_edge_is_at_that_edge() {
        let one = [LAPTOP];
        assert_eq!(pushed_against(at(1440, 0), &one), edges_on(0, &[Edge::Top]));
        assert_eq!(pushed_against(at(1440, 1), &one), edges_on(0, &[Edge::Top]), "a pixel in");
        assert_eq!(pushed_against(at(1440, 2), &one), None, "two pixels in is off the edge");
        assert_eq!(pushed_against(at(1440, 1799), &one), edges_on(0, &[Edge::Bottom]));
        assert_eq!(pushed_against(at(0, 900), &one), edges_on(0, &[Edge::Left]));
        assert_eq!(pushed_against(at(2879, 900), &one), edges_on(0, &[Edge::Right]));
        assert_eq!(pushed_against(at(1440, 900), &one), None);
        assert_eq!(pushed_against(at(0, 0), &one), edges_on(0, &[Edge::Top, Edge::Left]), "a corner is both");
    }

    #[test]
    fn a_hook_point_past_the_screen_is_at_the_nearest_edge() {
        // A low-level hook's point is not clamped to the screen yet.
        let one = [LAPTOP];
        assert_eq!(pushed_against(at(1440, -3), &one), edges_on(0, &[Edge::Top]));
        assert_eq!(pushed_against(at(3000, 900), &one), edges_on(0, &[Edge::Right]));
        assert_eq!(pushed_against(at(1440, 0), &[]), None, "no monitors, no edges");
    }

    #[test]
    fn the_edge_between_two_monitors_is_no_edge() {
        // The laptop with a 2560×1440 monitor to its right, their tops level.
        let side_by_side = [LAPTOP, rect(2880, 0, 5440, 1440)];
        assert_eq!(pushed_against(at(2879, 700), &side_by_side), None, "the pointer goes on to the next monitor");
        assert_eq!(pushed_against(at(2880, 700), &side_by_side), None, "and back");
        // Below the other monitor the laptop's right edge stops the pointer again.
        assert_eq!(pushed_against(at(2879, 1600), &side_by_side), edges_on(0, &[Edge::Right]));
        // Both tops are the screen's.
        assert_eq!(pushed_against(at(4000, 0), &side_by_side), edges_on(1, &[Edge::Top]));
        assert_eq!(pushed_against(at(2880, 0), &side_by_side), edges_on(1, &[Edge::Top]), "the corner between them is only a top");
        // Past the shorter monitor's bottom: its own edge, not the laptop's.
        assert_eq!(pushed_against(at(4000, 1442), &side_by_side), edges_on(1, &[Edge::Bottom]));
        // One above the other: where they meet is no edge.
        let stacked = [rect(0, -1080, 1920, 0), rect(0, 0, 1920, 1080)];
        assert_eq!(pushed_against(at(960, -1), &stacked), None);
        assert_eq!(pushed_against(at(960, 0), &stacked), None);
        assert_eq!(pushed_against(at(960, -1080), &stacked), edges_on(0, &[Edge::Top]));
        assert_eq!(pushed_against(at(960, 1079), &stacked), edges_on(1, &[Edge::Bottom]));
    }

    #[test]
    fn an_edge_is_news_once_per_arrival() {
        let top = edges_on(0, &[Edge::Top]);
        assert_eq!(edges_arrived(None, top), Edge::Top.bit(), "arriving");
        assert_eq!(edges_arrived(top, top), 0, "staying, however long it is pushed");
        assert_eq!(edges_arrived(top, None), 0, "leaving");
        assert_eq!(edges_arrived(top, edges_on(0, &[Edge::Top, Edge::Left])), Edge::Left.bit(), "along it into a corner");
        assert_eq!(edges_arrived(top, edges_on(1, &[Edge::Top])), Edge::Top.bit(), "another monitor's top");
    }

    #[test]
    fn a_pointer_pushed_up_and_held_there_is_heard_once_and_again_after_leaving() {
        // The owner's case: up against the top over PowerToys' dock, held
        // there (the hook's point past the edge, then on it), down and back up.
        let one = [LAPTOP];
        let mut before = None;
        let mut heard = Vec::new();
        for y in [300, 40, 0, -2, 0, 1, 0, 120, 0] {
            let now = pushed_against(at(1440, y), &one);
            heard.push(edges_arrived(before, now));
            before = now;
        }
        let top = Edge::Top.bit();
        assert_eq!(heard, [0, 0, top, 0, 0, 0, 0, 0, top]);
    }

    #[test]
    fn the_page_hears_the_edge_by_name() {
        assert_eq!(
            edge_push(Edge::Top),
            "window.dispatchEvent(new CustomEvent('myroom-edge', { detail: { edge: 'top' } }))"
        );
        assert_eq!(Edge::ALL.map(Edge::name), ["top", "right", "bottom", "left"]);
    }

    #[test]
    fn what_the_page_says_is_read_strictly() {
        assert_eq!(Under::named(Some("desktop")), Under::Desktop);
        assert_eq!(Under::named(Some("text")), Under::Text);
        assert_eq!(Under::named(Some("x")), Under::Unknown);
        assert_eq!(Under::named(None), Under::Unknown);
        assert_eq!(Under::from_byte(Under::Text as u8), Under::Text);
        assert_eq!(Under::from_byte(42), Under::Unknown);
    }

    #[test]
    fn only_our_binding_is_heard() {
        assert_eq!(
            binding_payload(r#"{"name":"myroomHost","payload":"{\"myroom\":\"over\"}","executionContextId":1}"#),
            Some(r#"{"myroom":"over"}"#.to_string())
        );
        assert_eq!(binding_payload(r#"{"name":"other","payload":"x","executionContextId":1}"#), None);
        assert_eq!(binding_payload("not json"), None);
    }

    #[test]
    fn only_single_words_are_spell_checked() {
        assert!(plain_word("recieve"));
        assert!(!plain_word(""));
        assert!(!plain_word("two words"));
        assert!(!plain_word(&"x".repeat(65)));
    }

    #[test]
    fn menu_labels_lose_their_access_keys() {
        assert_eq!(menu_label("&Copy"), "Copy");
        assert_eq!(menu_label("Fish && chips"), "Fish & chips");
        assert_eq!(menu_label("Add to dictionary"), "Add to dictionary");
    }

    #[test]
    fn the_watch_calls_an_event_missed_only_when_the_hook_has_not_run_since() {
        // The hook ran with the key (a few ms either side): heard.
        assert!(!missed(10_000, 9_995, 0, 20_000));
        assert!(!missed(10_000, 10_003, 0, 20_000));
        // No hook since well before it: missed — once its grace is over.
        assert!(missed(10_000, 5_000, 0, 20_000));
        assert!(!missed(10_000, 5_000, 0, 10_100), "still within its grace");
        // Nothing seen yet, or acted on already.
        assert!(!missed(0, 0, 0, 20_000));
        assert!(!missed(10_000, 5_000, 10_000, 20_000));
    }

    #[test]
    fn keys_count_as_lost_only_when_several_were_sent_and_none_arrived() {
        assert!(keys_lost(10, 14, 50, 50));
        assert!(!keys_lost(10, 14, 50, 52), "some arrived");
        assert!(!keys_lost(10, 12, 50, 50), "two may still be on their way");
        // A reloaded page counts from zero.
        assert!(!keys_lost(10, 14, 50, 3));
        assert!(keys_lost(10, 14, 50, 0));
        assert!(keys_lost(u32::MAX - 1, 3, 7, 7), "the count wraps");
    }

    #[test]
    fn the_heartbeat_answer_carries_the_key_count() {
        assert_eq!(heartbeat_keys(r#"{"visibility":"visible","video":false,"keys":12,"focused":true}"#), Some((12, true)));
        assert_eq!(heartbeat_keys(r#"{"visibility":"visible","video":false}"#), None);
        assert_eq!(heartbeat_answer(r#"{"visibility":"visible","video":true,"keys":1,"focused":false}"#), (true, true));
    }

    #[test]
    fn black_after_standby_goes_straight_to_the_re_attach() {
        let slept = Some(Straight::Slept);
        // The look after resuming, on a fresh ladder or one started over.
        for taken in [0, LADDER_SPENT] {
            let climbed = ladder_step(taken, Check::Resumed, true, true).unwrap();
            assert_eq!(ladder_jump(climbed, slept, true, 0), LADDER_STEPS, "from {taken}");
        }
        // A ladder already on its way when the machine slept (13:48: one step per uncover).
        assert_eq!(ladder_jump(STEP_REHOME, slept, true, 0), LADDER_STEPS);
        assert_eq!(ladder_jump(STEP_THAW, slept, true, STEP_RELOAD), LADDER_STEPS, "standby beats a learned cure");
    }

    #[test]
    fn right_after_a_re_attach_that_cured_nothing_the_lighter_steps_get_their_turn() {
        for straight in [Straight::Slept, Straight::Blank] {
            assert_eq!(ladder_jump(STEP_THAW, Some(straight), false, 0), STEP_THAW);
            assert_eq!(ladder_jump(STEP_RESHOW, Some(straight), false, STEP_RELOAD), STEP_RELOAD);
        }
    }

    #[test]
    fn a_plain_freeze_still_gets_the_thaw_first() {
        assert_eq!(ladder_jump(STEP_THAW, None, true, 0), STEP_THAW);
        assert_eq!(ladder_jump(STEP_THAW, None, true, STEP_RELOAD), STEP_THAW);
    }

    #[test]
    fn past_the_thaw_the_ladder_skips_to_what_cured_it_last() {
        assert_eq!(ladder_jump(STEP_RESHOW, None, true, STEP_RELOAD), STEP_RELOAD);
        assert_eq!(ladder_jump(STEP_RESHOW, None, true, 0), STEP_RESHOW, "nothing learned yet: climb");
        assert_eq!(ladder_jump(STEP_RELOAD, None, true, STEP_RESHOW), STEP_RELOAD, "never back down");
        assert_eq!(ladder_jump(LADDER_STEPS, None, true, STEP_RELOAD), LADDER_STEPS);
    }

    /// A look's verdict as `judge` gives it: flat in `colour` over `percent` of the cells it could see.
    fn flat_look(colour: [u8; 3], percent: usize) -> Verdict {
        Verdict::Flat { colour, percent }
    }

    /// Which repair step a lost-frame look takes — `after_looks`' decision,
    /// end to end: what the look found, then the ladder.
    fn repair_for(verdict: Verdict, video: bool, frame_lost: bool, slept: bool, taken: u8, why: Check) -> Option<u8> {
        let finding = finding(verdict, video, frame_lost);
        if finding != Finding::Lost {
            return None;
        }
        let straight = straight_to_reattach(verdict, finding, video, slept);
        lost_frame_steps(taken, why, straight, true, false, 0).map(|(_, step)| step)
    }

    #[test]
    fn a_wholly_black_look_goes_straight_to_the_re_attach_on_any_path() {
        let blank = flat_look([0, 0, 0], 100);
        // 10:27: a covered routine look on a fresh ladder — it took the thaw,
        // then a rung per 10-minute look, black for 40 minutes.
        assert_eq!(repair_for(blank, false, false, false, 0, Check::Routine), Some(LADDER_STEPS));
        // 13:50: the look after resuming, with the ladder at the re-show — it
        // re-homed, then reloaded, 80 s of black in front of the owner.
        assert_eq!(repair_for(blank, false, false, false, STEP_RESHOW, Check::Resumed), Some(LADDER_STEPS));
        // A step's own look, and every other reason to look.
        assert_eq!(repair_for(blank, false, false, false, STEP_THAW, Check::Repair(STEP_THAW)), Some(LADDER_STEPS));
        for why in [Check::Awake, Check::GpuLost, Check::DisplayOn, Check::Attached] {
            assert_eq!(repair_for(blank, false, false, false, 0, why), Some(LADDER_STEPS), "{why:?}");
        }
        // A step or two off black reads as black too (`failure_colour`).
        assert_eq!(repair_for(flat_look([1, 0, 2], 100), false, false, false, 0, Check::Routine), Some(LADDER_STEPS));
        assert_eq!(
            straight_to_reattach(blank, Finding::Lost, false, false),
            Some(Straight::Blank),
            "and it says why in the log"
        );
    }

    #[test]
    fn a_partly_black_or_uncertain_look_climbs_the_ladder() {
        // Black over most of the monitor, something else on the rest (icons
        // over a lost frame, a sliver of the room): the lighter steps first.
        let mostly = flat_look([0, 0, 0], 92);
        assert_eq!(repair_for(mostly, false, false, false, 0, Check::Routine), Some(STEP_THAW));
        assert_eq!(repair_for(mostly, false, false, false, STEP_THAW, Check::Repair(STEP_THAW)), Some(STEP_RESHOW));
        // Wholly black over a video whose GPU process went: a video can be
        // that dark, so it climbs; one whose GPU process did not is left alone.
        let blank = flat_look([0, 0, 0], 100);
        assert_eq!(repair_for(blank, true, true, false, 0, Check::GpuLost), Some(STEP_THAW));
        assert_eq!(repair_for(blank, true, false, false, 0, Check::Routine), None);
        // Not black at all: the room's own content, a look that could not tell.
        assert_eq!(repair_for(flat_look([0x1e, 0x17, 0x10], 100), false, false, false, 0, Check::Routine), None);
        let unknown = Verdict::Inconclusive { considered: 3, total: 1440 };
        assert_eq!(straight_to_reattach(unknown, Finding::Unknown, false, true), None);
        assert_eq!(straight_to_reattach(flat_look([0x1e, 0x17, 0x10], 100), Finding::Content, false, true), None);
    }

    #[test]
    fn after_standby_even_a_partly_black_look_goes_straight_to_the_re_attach() {
        let mostly = flat_look([0, 0, 0], 92);
        assert_eq!(straight_to_reattach(mostly, Finding::Lost, false, true), Some(Straight::Slept));
        assert_eq!(repair_for(mostly, false, false, true, 0, Check::Awake), Some(LADDER_STEPS));
        // Standby is the reason given when both hold.
        assert_eq!(straight_to_reattach(flat_look([0, 0, 0], 100), Finding::Lost, false, true), Some(Straight::Slept));
    }

    #[test]
    fn a_spent_ladder_waits_for_news_even_for_a_wholly_black_look() {
        // Run out, and nothing has happened since that could have cured it:
        // no repair at all — and the re-attach not again within the cooldown.
        let blank = flat_look([0, 0, 0], 100);
        let straight = straight_to_reattach(blank, Finding::Lost, false, false);
        assert_eq!(lost_frame_steps(LADDER_SPENT, Check::Routine, straight, false, false, 0), None);
        assert_eq!(lost_frame_steps(LADDER_SPENT, Check::Resumed, straight, false, false, 0), None);
        // News starts it over; while the cooldown holds, from the thaw.
        let woke = lost_frame_steps(LADDER_SPENT, Check::Awake, straight, false, false, 0);
        assert_eq!(woke, Some((STEP_THAW, STEP_THAW)));
        // Once it may be re-attached again: straight there.
        let later = lost_frame_steps(LADDER_SPENT, Check::Routine, straight, true, false, 0);
        assert_eq!(later, Some((STEP_THAW, LADDER_STEPS)));
    }

    #[test]
    fn only_a_re_show_re_home_or_reload_is_learned_as_the_cure() {
        assert_eq!(cure_learned(Check::Repair(STEP_RELOAD)), Some(STEP_RELOAD));
        assert_eq!(cure_learned(Check::Repair(STEP_RESHOW)), Some(STEP_RESHOW));
        assert_eq!(cure_learned(Check::Repair(STEP_THAW)), None);
        assert_eq!(cure_learned(Check::Repair(LADDER_STEPS)), None);
        assert_eq!(cure_learned(Check::Resumed), None);
        assert_eq!(cure_learned(Check::Attached), None);
    }

    #[test]
    fn only_a_drawing_page_counts_as_the_room_seen() {
        assert!(room_seen(Finding::Room));
        assert!(room_seen(Finding::Content));
        assert!(!room_seen(Finding::Video), "a dark video can hide a lost frame");
        assert!(!room_seen(Finding::Unknown));
        assert!(!room_seen(Finding::Lost));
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

    const CELLS: usize = (SAMPLE_COLUMNS * SAMPLE_ROWS) as usize;

    fn flat(colour: [u8; 3], cells: usize) -> Vec<Option<[u8; 3]>> {
        vec![Some(colour); cells]
    }

    #[test]
    fn a_flat_screen_is_flat_whatever_its_colour() {
        for colour in [[0, 0, 0], [0x18, 0x14, 0x0f], [0x1e, 0x17, 0x10], [70, 110, 160]] {
            assert_eq!(judge(&flat(colour, CELLS)), Verdict::Flat { colour, percent: 100 });
        }
    }

    #[test]
    fn halftone_noise_does_not_hide_a_lost_frame() {
        let cells: Vec<_> = (0..CELLS)
            .map(|cell| {
                // 0 to 4 over black, the first cell at 4 — beyond the tolerance.
                let wobble = ((cell + 4) % 5) as u8;
                Some([wobble; 3])
            })
            .collect();
        let verdict = judge(&cells);
        assert!(matches!(verdict, Verdict::Flat { percent: 100, .. }), "{verdict:?}");
        // Named by the middle of the noise, not by whichever cell came first.
        assert_eq!(finding(verdict, false, false), Finding::Lost);
    }

    #[test]
    fn a_flat_colour_is_named_by_its_average() {
        let cells = [[10, 10, 10], [14, 14, 14], [12, 12, 12], [12, 12, 12]].map(Some);
        assert_eq!(judge(&cells), Verdict::Flat { colour: [12, 12, 12], percent: 100 });
        assert_eq!(average([[0, 0, 0], [1, 1, 1]].into_iter()), [1, 1, 1], "halves round up");
        assert_eq!(average(std::iter::empty()), [0, 0, 0]);
    }

    #[test]
    fn a_dark_night_room_is_not_blank() {
        // Every cell dark (no channel above 40), but not one colour.
        let palette = [[8, 6, 10], [30, 22, 16], [14, 18, 34], [40, 30, 20]];
        let cells: Vec<_> = (0..CELLS).map(|cell| Some(palette[(cell / 7) % palette.len()])).collect();
        assert!(matches!(judge(&cells), Verdict::Fine { .. }), "{:?}", judge(&cells));
    }

    #[test]
    fn flat_starts_at_85_percent_of_the_cells() {
        // The rest in five colours far apart, so no other patch competes.
        let screen = |flat_cells: usize| -> Vec<Option<[u8; 3]>> {
            (0..100)
                .map(|cell| Some(if cell < flat_cells { [0, 0, 0] } else { [200, 40 + (cell % 5) as u8 * 30, 90] }))
                .collect()
        };
        assert_eq!(judge(&screen(85)), Verdict::Flat { colour: [0, 0, 0], percent: 85 });
        assert_eq!(judge(&screen(84)), Verdict::Fine { colour: [0, 0, 0], percent: 84 });
    }

    #[test]
    fn cells_under_a_window_are_left_out() {
        let mut cells = flat([0, 0, 0], 100);
        for cell in cells.iter_mut().skip(60) {
            *cell = None; // a window over that part of the monitor
        }
        assert_eq!(judge(&cells), Verdict::Flat { colour: [0, 0, 0], percent: 100 });
    }

    #[test]
    fn a_monitor_mostly_under_windows_cannot_be_judged() {
        let mut cells = flat([0, 0, 0], 100);
        for cell in cells.iter_mut().take(51) {
            *cell = None;
        }
        assert_eq!(judge(&cells), Verdict::Inconclusive { considered: 49, total: 100 });
        cells[50] = Some([0, 0, 0]); // half of them is enough
        assert!(matches!(judge(&cells), Verdict::Flat { .. }));
        assert_eq!(judge(&[]), Verdict::Inconclusive { considered: 0, total: 0 });
    }

    /// Every solid colour token in src/styles/index.css as of 2026-10-11:
    /// the light theme (`@theme`) and the dark one
    /// (`:root[data-theme='dark']`), and clear mode's quiet backdrop. A
    /// token added there that a flat screen could show belongs here too.
    /// (Clear mode's translucent glass is `GLASS`, below.)
    const THEME_TOKENS: &[(&str, [u8; 3])] = &[
        ("canvas", [0xf6, 0xf1, 0xe8]),
        ("surface", [0xff, 0xfd, 0xf8]),
        ("surface-2", [0xef, 0xe8, 0xdb]),
        ("ink", [0x32, 0x29, 0x1e]),
        ("ink-soft", [0x70, 0x63, 0x4f]),
        ("line", [0xe3, 0xd8, 0xc4]),
        ("line-strong", [0xcf, 0xc0, 0xa6]),
        ("ideas", [0xa8, 0x77, 0x0e]),
        ("habits", [0x41, 0x84, 0x5a]),
        ("tasks", [0x3d, 0x6c, 0xb4]),
        ("goals", [0x7a, 0x58, 0xb8]),
        ("quotes", [0xbb, 0x5c, 0x52]),
        ("schedule", [0x40, 0x76, 0x7f]),
        ("calendar", [0xa3, 0x47, 0x6f]),
        ("room-bg", [0x1e, 0x17, 0x10]),
        ("room-wall", [0x36, 0x2a, 0x1e]),
        ("room-wall-lit", [0x4d, 0x3c, 0x29]),
        ("room-floor", [0x2a, 0x20, 0x16]),
        ("room-glow", [0xff, 0xb9, 0x5e]),
        ("room-ink", [0xf3, 0xe7, 0xd3]),
        ("dark canvas", [0x18, 0x14, 0x0f]),
        ("dark surface", [0x22, 0x1c, 0x15]),
        ("dark surface-2", [0x2d, 0x25, 0x1c]),
        ("dark ink", [0xec, 0xe3, 0xd3]),
        ("dark ink-soft", [0xa4, 0x94, 0x81]),
        ("dark line", [0x3a, 0x31, 0x28]),
        ("dark line-strong", [0x55, 0x48, 0x3a]),
        ("dark ideas", [0xd9, 0xa4, 0x39]),
        ("dark habits", [0x63, 0xb2, 0x83]),
        ("dark tasks", [0x7a, 0xa3, 0xdd]),
        ("dark goals", [0xa9, 0x8f, 0xdd]),
        ("dark quotes", [0xd9, 0x8a, 0x80]),
        ("dark schedule", [0x6f, 0xad, 0xb8]),
        ("dark calendar", [0xd8, 0x88, 0xab]),
        ("quiet backdrop", [0xfb, 0xf6, 0xec]),
        ("quiet backdrop middle", [0xef, 0xe6, 0xd6]),
        ("quiet backdrop edge", [0xe2, 0xd5, 0xbf]),
        ("dark quiet backdrop", [0x3a, 0x2d, 0x20]),
        ("dark quiet backdrop middle", [0x23, 0x1a, 0x12]),
        ("dark quiet backdrop edge", [0x15, 0x10, 0x0b]),
    ];

    /// Clear mode's glass as src/styles/index.css has it (2026-10-07): a
    /// tint and its opacity, light and dark, over a picture or see-through.
    const GLASS: &[(&str, [u8; 3], f64)] = &[
        ("glass", [255, 253, 248], 0.7),
        ("glass see-through", [255, 253, 248], 0.82),
        ("dark glass", [24, 20, 15], 0.7),
        ("dark glass see-through", [24, 20, 15], 0.82),
        ("dark glass hover", [34, 28, 21], 0.82),
    ];

    /// `top` at `alpha` over `under`, as the compositor blends it.
    fn over(top: [u8; 3], alpha: f64, under: [u8; 3]) -> [u8; 3] {
        let mut blended = [0; 3];
        for ((out, top), under) in blended.iter_mut().zip(top).zip(under) {
            *out = (f64::from(top) * alpha + f64::from(under) * (1.0 - alpha)).round() as u8;
        }
        blended
    }

    #[test]
    fn no_colour_of_the_room_or_of_clear_mode_reads_as_a_lost_frame() {
        // Well clear of black, not merely beyond the tolerance: a capture
        // reads a step off, and a flat colour is an average.
        for &(name, token) in THEME_TOKENS {
            let apart = distance(token, [0, 0, 0]);
            assert!(apart >= 16, "{name} {} is only {apart} from black", hex(token));
            assert_eq!(failure_colour(token), None, "{name} {} would be taken for a failure", hex(token));
        }
        // Glass over the darkest desktop picture there is: still no black.
        for &(name, tint, alpha) in GLASS {
            let seen = over(tint, alpha, [0, 0, 0]);
            assert!(distance(seen, [0, 0, 0]) >= 10, "{name} over black reads {}", hex(seen));
            assert_eq!(failure_colour(seen), None, "{name} over black reads {}", hex(seen));
        }
    }

    #[test]
    fn only_black_means_failure() {
        assert!(failure_colour([0, 0, 0]).is_some_and(|meaning| meaning.starts_with("black")));
        assert!(failure_colour([1, 0, 2]).is_some_and(|meaning| meaning.starts_with("black")), "a step or two off");
        // The layers are see-through: the old WebView2 background (#040614)
        // can no longer be on screen, and reads as nothing in particular.
        assert_eq!(failure_colour([0x04, 0x06, 0x14]), None);
        // The dark theme's canvas: content.
        assert_eq!(failure_colour([0x18, 0x14, 0x0f]), None);
        assert_eq!(failure_colour([0x17, 0x14, 0x10]), None, "as the capture read it");
        // A near-black that is not black: a dark picture, averaged.
        assert_eq!(failure_colour([3, 3, 4]), None);
        assert_eq!(failure_colour([6, 6, 8]), None);
        assert_eq!(failure_colour([90, 120, 160]), None);
    }

    /// A photo as the sample grid sees it: every cell a different patch
    /// (`texture`, 0 to 1, from the cell's place), between `dark` and `light`.
    fn photo(dark: [u8; 3], light: [u8; 3], texture: impl Fn(usize, usize) -> f64) -> Vec<Option<[u8; 3]>> {
        let columns = SAMPLE_COLUMNS as usize;
        (0..CELLS)
            .map(|cell| {
                let shade = texture(cell % columns, cell / columns).clamp(0.0, 1.0);
                let mut colour = [0; 3];
                for ((out, dark), light) in colour.iter_mut().zip(dark).zip(light) {
                    *out = (f64::from(dark) + (f64::from(light) - f64::from(dark)) * shade).round() as u8;
                }
                Some(colour)
            })
            .collect()
    }

    #[test]
    fn the_desktop_picture_behind_clear_mode_is_never_a_lost_frame() {
        // Detail everywhere, by day: the room, as far as a look can tell
        // (the owner's Spotlight photo, a forest stream, in clear/c-webview.png).
        let ripple = |column: usize, row: usize| ((column * 7 + row * 13) % 17) as f64 / 16.0;
        let day = photo([22, 30, 18], [200, 210, 190], ripple);
        assert_eq!(finding(judge(&day), false, false), Finding::Room, "{:?}", judge(&day));
        // A column of glass tiles over it, light or dark: the same.
        let columns = SAMPLE_COLUMNS as usize;
        for &(name, tint, alpha) in GLASS {
            let mut tiled = day.clone();
            for (cell, colour) in tiled.iter_mut().enumerate() {
                if cell % columns < 6 && cell / columns < 20 {
                    *colour = colour.map(|under| over(tint, alpha, under));
                }
            }
            assert_eq!(finding(judge(&tiled), false, false), Finding::Room, "{name}: {:?}", judge(&tiled));
        }
        // A night sky graded down to a dark horizon: dark, even flat to a
        // look — but its own colour, not black.
        let dusk_to_night = |column: usize, row: usize| row as f64 / 29.0 * 0.8 + ((column * 5) % 7) as f64 / 30.0;
        let night = photo([3, 4, 12], [14, 18, 40], dusk_to_night);
        assert!(matches!(finding(judge(&night), false, false), Finding::Room | Finding::Content), "{:?}", judge(&night));
        // Stars on black, every cell a little above it: flat and nearly
        // black, yet a picture — the old tolerance (4) took it for a lost frame.
        let stars = photo([2, 2, 3], [4, 4, 5], |column, row| ((column + row) % 3) as f64 / 2.0);
        let verdict = judge(&stars);
        assert!(matches!(verdict, Verdict::Flat { colour: [3, 3, 4], .. }), "{verdict:?}");
        assert_eq!(finding(verdict, false, false), Finding::Content);
    }

    #[test]
    fn a_flat_screen_is_repaired_only_when_it_means_failure() {
        let black = Verdict::Flat { colour: [0, 0, 0], percent: 100 };
        let canvas = Verdict::Flat { colour: [0x18, 0x14, 0x0f], percent: 97 };
        assert_eq!(finding(black, false, false), Finding::Lost);
        assert_eq!(finding(canvas, false, false), Finding::Content, "a module open full screen, simple mode");
        assert_eq!(finding(canvas, true, true), Finding::Content);
        // A video can be black for a while — unless its frame went with the GPU process.
        assert_eq!(finding(black, true, false), Finding::Video);
        assert_eq!(finding(black, true, true), Finding::Lost);
        assert_eq!(finding(Verdict::Fine { colour: [0, 0, 0], percent: 30 }, false, true), Finding::Room);
        assert_eq!(finding(Verdict::Inconclusive { considered: 3, total: 10 }, false, true), Finding::Unknown);
    }

    #[test]
    fn a_look_says_what_it_found() {
        let black = Verdict::Flat { colour: [0, 0, 0], percent: 100 };
        assert_eq!(describe_look(black, Finding::Lost), "BLANK, 100% #000000 = black: nothing of ours is on screen");
        let canvas = Verdict::Flat { colour: [0x18, 0x14, 0x0f], percent: 97 };
        assert_eq!(describe_look(canvas, Finding::Content), "flat #18140f — the room's own content, left alone");
        assert!(describe_look(black, Finding::Video).contains("video"));
        assert!(describe_look(Verdict::Fine { colour: [1, 2, 3], percent: 9 }, Finding::Room).starts_with("fine"));
    }

    #[test]
    fn a_monitor_reshape_counts_once_it_holds() {
        let attached = rect(0, 0, 2880, 1800);
        let other = rect(0, 0, 1920, 1200);
        let mut pending = None;
        assert!(!reshape_settled(&attached, &attached, &mut pending));
        assert!(!reshape_settled(&attached, &other, &mut pending), "one tick is a display waking up");
        assert!(reshape_settled(&attached, &other, &mut pending), "two in a row is a change");
        // Passing through shapes, or back to the old one, never settles.
        let mut pending = None;
        assert!(!reshape_settled(&attached, &other, &mut pending));
        assert!(!reshape_settled(&attached, &rect(0, 0, 1024, 768), &mut pending));
        assert!(!reshape_settled(&attached, &attached, &mut pending));
        assert!(pending.is_none());
        assert!(!reshape_settled(&attached, &other, &mut pending));
    }

    #[test]
    fn the_repair_ladder_climbs_once_and_stops() {
        let steps: Vec<u8> = std::iter::successors(ladder_next(0), |&step| ladder_next(step)).collect();
        assert_eq!(steps, [STEP_THAW, STEP_RESHOW, STEP_REHOME, STEP_RELOAD, LADDER_STEPS]);
        assert_eq!(ladder_next(LADDER_SPENT), None);
        assert!(repair_wait(STEP_RELOAD) > repair_wait(STEP_RESHOW), "a reload has a page to load");
    }

    #[test]
    fn a_spent_ladder_starts_over_on_news() {
        for why in [Check::Awake, Check::GpuLost, Check::DisplayOn, Check::Attached] {
            assert_eq!(ladder_step(LADDER_SPENT, why, false, false), Some(STEP_THAW), "{why:?}");
        }
        // Uncovered, only once something that can lose a frame happened
        // since it ran out: a mostly black picture is not climbed at
        // every un-maximize.
        assert_eq!(ladder_step(LADDER_SPENT, Check::Resumed, false, false), None);
        assert_eq!(ladder_step(LADDER_SPENT, Check::Resumed, false, true), Some(STEP_THAW));
        // A routine look only once the re-attach may be taken again.
        assert_eq!(ladder_step(LADDER_SPENT, Check::Routine, false, true), None);
        assert_eq!(ladder_step(LADDER_SPENT, Check::Routine, true, false), Some(STEP_THAW));
        // A repair's own look never starts it over: that is how it ends.
        assert_eq!(ladder_step(LADDER_SPENT, Check::Repair(LADDER_STEPS), true, true), None);
        // Waiting on the last step's look when a lock came between: the look
        // after resuming decides, as for a ladder already spent.
        assert_eq!(ladder_step(LADDER_STEPS, Check::Resumed, false, true), Some(STEP_THAW));
        assert_eq!(ladder_step(LADDER_STEPS, Check::Resumed, false, false), None);
        assert_eq!(ladder_step(LADDER_STEPS, Check::Repair(LADDER_STEPS), false, true), None);
        assert_eq!(ladder_step(LADDER_STEPS, Check::Repair(LADDER_STEPS), true, true), None);
        // A ladder on its way just goes on, whatever the look was for.
        assert_eq!(ladder_step(0, Check::Routine, false, false), Some(STEP_THAW));
        assert_eq!(ladder_step(STEP_REHOME, Check::Resumed, false, false), Some(STEP_RELOAD));
    }

    #[test]
    fn standby_a_dark_display_or_a_long_pause_can_lose_a_frame() {
        assert!(!risks_the_frame(false, true, None));
        assert!(risks_the_frame(true, true, None), "standby");
        assert!(risks_the_frame(false, false, None), "the display off");
        assert!(!risks_the_frame(false, true, Some(secs(59))), "a window maximized for a moment");
        assert!(risks_the_frame(false, true, Some(LONG_PAUSE)), "a long cover, a lock");
    }

    #[test]
    fn a_layer_the_ladder_re_attached_is_not_climbed_again_for_the_same_failure() {
        let black = [0, 0, 0];
        let asked = Some(secs(40));
        assert!(reattach_cured_nothing(Check::Attached, black, asked));
        assert!(reattach_cured_nothing(Check::Attached, [1, 0, 2], asked), "black read a step or two off");
        // Only the look after attaching; any other look climbs as before.
        assert!(!reattach_cured_nothing(Check::Resumed, black, asked));
        assert!(!reattach_cured_nothing(Check::Routine, black, asked));
        // A first attach, or one long after the ladder's, climbs.
        assert!(!reattach_cured_nothing(Check::Attached, black, None));
        assert!(!reattach_cured_nothing(Check::Attached, black, Some(LADDER_REATTACH_COOLDOWN)));
        // A colour that means no failure never counts.
        assert!(!reattach_cured_nothing(Check::Attached, [0x18, 0x14, 0x0f], asked));
    }

    #[test]
    fn one_freeze_or_thaw_runs_at_a_time_and_the_last_wish_wins() {
        let gate = Gate::default();
        assert!(gate.want(true), "an idle gate runs the freeze");
        assert!(!gate.want(false), "a thaw while it runs waits");
        assert_eq!(gate.ended(true), Some(false), "and runs as the freeze ends");
        assert!(!gate.want(true));
        assert!(!gate.want(false), "wishes that cancel out run nothing more");
        assert_eq!(gate.ended(false), None);
        assert!(gate.want(false), "asked again for what is so, it runs again");
        assert_eq!(gate.ended(false), None);
        assert!(!gate.busy.load(Ordering::SeqCst));
    }

    #[test]
    fn webview2_process_failures_each_get_their_repair() {
        assert_eq!(failure_reaction(COREWEBVIEW2_PROCESS_FAILED_KIND_GPU_PROCESS_EXITED, true), Failure::FrameLost);
        assert_eq!(failure_reaction(COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED, true), Failure::Reload);
        assert_eq!(failure_reaction(COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE, false), Failure::Reload);
        assert_eq!(failure_reaction(COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE, true), Failure::Paused);
        assert_eq!(failure_reaction(COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED, false), Failure::Reattach);
        assert_eq!(failure_reaction(COREWEBVIEW2_PROCESS_FAILED_KIND_UTILITY_PROCESS_EXITED, false), Failure::Noted);
        assert_eq!(failure_reaction(COREWEBVIEW2_PROCESS_FAILED_KIND_FRAME_RENDER_PROCESS_EXITED, false), Failure::Noted);
    }

    #[test]
    fn a_hidden_page_is_reshown_ever_less_often() {
        let waits: Vec<u64> = (0..8).map(|tries| reshow_backoff(tries).as_secs()).collect();
        assert_eq!(waits, [10, 20, 40, 80, 160, 300, 300, 300]);
        assert_eq!(reshow_backoff(u8::MAX), RESHOW_BACKOFF_MAX);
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

    const fn secs(seconds: u64) -> Duration {
        Duration::from_secs(seconds)
    }

    #[test]
    fn re_attaches_back_off_from_10_s_to_10_min() {
        let waits: Vec<u64> = (1..=8).map(|streak| reattach_backoff(streak).as_secs()).collect();
        assert_eq!(waits, [10, 20, 40, 80, 160, 320, 600, 600]);
        assert_eq!(reattach_backoff(u32::MAX), REATTACH_BACKOFF_MAX);
    }

    #[test]
    fn the_first_re_attach_goes_at_once_and_the_next_ones_wait() {
        let start = Instant::now();
        let mut pacing = Pacing::new();
        assert!(!pacing.grant(start), "nothing asked, nothing granted");
        assert!(pacing.request(false, start), "news");
        assert!(!pacing.request(false, start), "asked again before it went: the same news");
        assert!(pacing.grant(start), "the first goes at once");
        assert!(pacing.request(false, start + secs(1)));
        assert_eq!(pacing.wait(start + secs(4)), secs(6));
        assert!(!pacing.grant(start + secs(9)));
        assert!(pacing.grant(start + secs(10)), "the second 10 s after the first");
        assert!(pacing.request(false, start + secs(11)));
        assert!(!pacing.grant(start + secs(29)));
        assert!(pacing.grant(start + secs(30)), "the third 20 s after that");
        assert_eq!(pacing.streak, 3);
    }

    #[test]
    fn the_pace_starts_over_only_after_a_quiet_spell() {
        let start = Instant::now();
        let mut pacing = Pacing { pending: None, granted: Some(start), streak: 4 };
        // Asked again half a minute after a re-attach — whatever the look
        // 10 s after it found — it waits its turn.
        assert!(pacing.request(false, start + secs(30)));
        assert!(!pacing.grant(start + secs(79)));
        assert!(pacing.grant(start + secs(80)), "80 s after the fourth");
        assert_eq!(pacing.streak, 5);
        // Asked only after ten quiet minutes: at once, counted from one again.
        let later = start + secs(80) + REATTACH_QUIET;
        assert!(pacing.request(false, later));
        assert!(pacing.grant(later));
        assert_eq!(pacing.streak, 1);
    }

    #[test]
    fn a_failure_after_every_attach_settles_at_one_re_attach_per_10_min() {
        let mut at = Instant::now();
        let mut pacing = Pacing::new();
        let (mut last, mut gaps) = (None, Vec::new());
        for _ in 0..10 {
            pacing.request(false, at);
            while !pacing.grant(at) {
                at += secs(1);
            }
            if let Some(last) = last {
                gaps.push(at.duration_since(last).as_secs());
            }
            last = Some(at);
            at += secs(30); // the failure comes back half a minute after each attach
        }
        // Waiting out a 10-min pace is not ten quiet minutes: it holds there.
        assert_eq!(gaps, [30, 30, 40, 80, 160, 320, 600, 600, 600]);
    }

    #[test]
    fn a_monitor_change_is_never_held_back() {
        let start = Instant::now();
        let mut pacing = Pacing::new();
        pacing.request(false, start);
        pacing.grant(start);
        pacing.request(false, start);
        assert!(!pacing.grant(start + secs(1)));
        assert!(pacing.request(true, start + secs(1)), "one that may not wait is news");
        assert!(pacing.grant(start + secs(1)));
        assert_eq!(pacing.streak, 1, "and does not count against the pace");
        // A fresh attach answers what was asked before it.
        pacing.request(false, start + secs(2));
        pacing.attached();
        assert!(!pacing.grant(start + REATTACH_QUIET));
    }

    #[test]
    fn a_page_on_show_that_stops_drawing_is_said_once() {
        let answer = r#"{"visibility":"visible","video":false,"keys":0,"focused":true,"frameWait":6012}"#;
        assert_eq!(heartbeat_frame_wait(answer), Some(6012));
        assert_eq!(heartbeat_frame_wait(r#"{"visibility":"visible"}"#), None);
        assert_eq!(drawing_news(false, 0), None);
        assert_eq!(drawing_news(false, 120), None, "a frame on its way");
        assert_eq!(drawing_news(false, 6012), Some(true));
        assert_eq!(drawing_news(true, 11020), None, "said already");
        assert_eq!(drawing_news(true, 0), Some(false));
    }

    #[test]
    fn the_heartbeat_hears_visibility_and_video() {
        assert_eq!(heartbeat_answer(r#"{"visibility":"visible","video":false}"#), (true, false));
        assert_eq!(heartbeat_answer(r#"{"visibility":"visible","video":true}"#), (true, true));
        assert_eq!(heartbeat_answer(r#"{"visibility":"hidden","video":true}"#), (false, true));
        assert_eq!(heartbeat_answer("null"), (false, false));
        assert_eq!(heartbeat_answer(""), (false, false));
        assert!(HEARTBEAT_SCRIPT.starts_with('('), "an object literal, not a block");
    }

    #[test]
    fn every_page_hears_its_insets_and_that_it_is_see_through() {
        // The owner's monitor at 200%: a 76 px bar on top, the 96 px taskbar below.
        let pushed = layer_push(&strips_of(Covers { top: 76, bottom: 96, ..Covers::default() }, 76), 2.0, None);
        assert_eq!(
            pushed,
            host_push(
                "{ insettop: { value: 38 }, insetright: { value: 0 }, insetbottom: { value: 48 }, insetleft: { value: 0 }, \
                 bars: { value: { top: 38, right: 0, bottom: 0, left: 0 } }, seethrough: { value: true } }"
            )
        );
    }

    /// Strips `inset` deep, of which another app's bar is `bar` at the top.
    fn strips_of(inset: Covers, bar: i32) -> Strips {
        Strips { inset, bars: Covers { top: bar, ..Covers::default() } }
    }

    #[test]
    fn a_push_reaches_the_page_by_its_bridge_or_by_the_old_name() {
        // public/boot.js since 0.1.15, and the name a page from before it knows.
        assert_eq!(
            host_push("{ performance: { value: 'full' } }"),
            "(function (p) { if (window.myroomHostProperties) window.myroomHostProperties(p); \
             else if (window.wallpaperPropertyListener) window.wallpaperPropertyListener.applyUserProperties(p) })\
             ({ performance: { value: 'full' } })"
        );
        assert_eq!(performance_push(true), host_push("{ performance: { value: 'reduced' } }"));
    }

    #[test]
    fn every_page_hears_which_monitor_it_is_on() {
        let screen = Screen {
            key: r"\\?\DISPLAY#DEL41A8#5&2b3c4d&0&UID4357#{e6f07b5f-ee97-4a90-b076-33f57bf4eaa7}".into(),
            name: monitor_label(2, 2560, 1440, false),
        };
        let pushed = layer_push(&strips_of(Covers { bottom: 48, ..Covers::default() }, 0), 1.0, Some(&screen));
        assert_eq!(
            pushed,
            host_push(
                r#"{ insettop: { value: 0 }, insetright: { value: 0 }, insetbottom: { value: 48 }, insetleft: { value: 0 }, bars: { value: { top: 0, right: 0, bottom: 0, left: 0 } }, seethrough: { value: true }, monitorkey: { value: "\\\\?\\DISPLAY#DEL41A8#5&2b3c4d&0&UID4357#{e6f07b5f-ee97-4a90-b076-33f57bf4eaa7}" }, monitorname: { value: "Monitor 2 · 2560×1440" } }"#
            )
        );
        // A name with a quote in it still makes one string, not broken script.
        let odd = Screen { key: "DISPLAY\"1".into(), name: "x".into() };
        assert!(layer_push(&Strips::default(), 1.0, Some(&odd)).contains(r#"{ value: "DISPLAY\"1" }"#));
    }

    #[test]
    fn a_monitor_is_called_what_the_tray_calls_it() {
        assert_eq!(monitor_label(2, 2560, 1440, false), "Monitor 2 · 2560×1440");
        assert_eq!(monitor_label(1, 2880, 1800, true), "Monitor 1 · 2880×1800 (primary)");
    }

    #[test]
    fn a_reload_on_the_room_reloads_it_in_place() {
        let on = |url: &str| on_the_room(&url.parse().unwrap());
        assert!(on("http://127.0.0.1:13180/#/room"));
        assert!(on("http://127.0.0.1:13180/#/room/ideas"));
        assert!(on(room_url().unwrap().as_str()));
        assert!(on(fresh_room_url(3).unwrap().as_str()));
        assert!(!on("http://127.0.0.1:13180/#/simple"));
        assert!(!on("http://127.0.0.1:13180/"));
        assert!(!on("http://127.0.0.1:13181/#/room"));
        assert!(!on("about:blank"));
    }

    #[test]
    fn a_reload_from_off_the_room_loads_a_new_document() {
        // Only the fragment differing is a same-document navigation: no new
        // page, no `painted`, the hidden window waits out REVEAL_TIMEOUT.
        let before_fragment = |url: tauri::Url| url.as_str().split('#').next().unwrap_or_default().to_string();
        let simple: tauri::Url = "http://127.0.0.1:13180/#/simple".parse().unwrap();
        let first = fresh_room_url(1).unwrap();
        let second = fresh_room_url(2).unwrap();
        assert_ne!(before_fragment(first.clone()), before_fragment(simple));
        assert_ne!(before_fragment(second), before_fragment(first.clone()));
        assert_eq!(first.fragment(), Some("/room"));
    }

    #[test]
    fn a_dimmed_display_is_still_on() {
        assert!(!display_shows(0));
        assert!(display_shows(1));
        assert!(display_shows(2));
    }

    #[test]
    fn spotlight_and_slideshows_are_repainted_never_set_again() {
        // Setting "the picture" again would freeze Spotlight's photo of the
        // day, or the slideshow's current slide, as a fixed picture.
        for raised in [false, true] {
            assert_eq!(restore_by(Some(2), raised), Restore::Repaint, "slideshow, raised {raised}");
            assert_eq!(restore_by(Some(3), raised), Restore::Repaint, "Spotlight, raised {raised}");
        }
        // The old layout keeps its WorkerW's last frame until a plain
        // picture or colour is set again: the one case it is needed.
        assert_eq!(restore_by(Some(0), false), Restore::Reapply);
        assert_eq!(restore_by(Some(1), false), Restore::Reapply);
        // The newer layout composes the wallpaper itself: nothing to set.
        assert_eq!(restore_by(Some(0), true), Restore::Repaint);
        assert_eq!(restore_by(Some(1), true), Restore::Repaint);
        // Unknown or unreadable is never taken for a plain picture.
        assert_eq!(restore_by(None, true), Restore::Repaint);
        assert_eq!(restore_by(None, false), Restore::Repaint);
        assert_eq!(restore_by(Some(4), false), Restore::Repaint);
        assert!(background_name(Some(3)).contains("Spotlight"));
        assert!(background_name(None).contains("unreadable"));
    }

    #[test]
    fn the_relay_runs_calls_in_order_off_the_calling_thread_and_outlives_a_panic() {
        let (told, heard) = mpsc::channel();
        let here = thread::current().id();
        relay(|| panic!("a relayed call that fails"));
        for n in 0..5 {
            let told = told.clone();
            relay(move || {
                let _ = told.send((n, thread::current().id()));
            });
        }
        let calls: Vec<_> = (0..5).map(|_| heard.recv_timeout(Duration::from_secs(5)).expect("relayed")).collect();
        assert_eq!(calls.iter().map(|(n, _)| *n).collect::<Vec<_>>(), vec![0, 1, 2, 3, 4]);
        assert!(calls.iter().all(|(_, thread)| *thread != here));
    }

    #[test]
    fn a_new_window_waits_for_its_paint_and_a_retired_one_never_shows_again() {
        // (No window behind these: `ShowWindowAsync` on none does nothing.
        // A show that would go through logs, so only refused ones are tried.)
        let reveal = Reveal::new("wallpaper-test");
        assert!(reveal.waiting() && !reveal.shown() && !reveal.overdue(), "put up hidden, waiting");
        reveal.retire();
        assert!(reveal.retired() && !reveal.waiting() && !reveal.shown());
        reveal.hide_until_painted("reloaded");
        assert!(!reveal.waiting(), "a retired window is not reloaded back into view");
        reveal.show(Some("page visible, frames drawn"));
        assert!(!reveal.shown(), "nor shown by its page's report");
        assert!(!reveal.overdue(), "nor by the timeout");
    }

    /// A click on the desktop long enough ago to have nothing to do with it.
    const LONG_AGO: u64 = 60_000;

    #[test]
    fn the_desktop_coming_to_the_front_hands_the_room_the_keys() {
        // Show desktop (Win+D), or the last window minimized or closed.
        assert!(desktop_takes_keys(Front::Desktop, false, false, false, LONG_AGO));
        assert!(desktop_takes_keys(Front::Nothing, false, false, false, LONG_AGO));
        // A click on the minimize button is a click elsewhere: it counts as long ago.
        assert!(desktop_takes_keys(Front::Nothing, false, false, false, DESKTOP_PRESS_SETTLES_MS));
    }

    #[test]
    fn a_click_on_the_desktop_keeps_its_own_say_over_the_keys() {
        // An icon, bare desktop with the icons shown, the desktop menu: the
        // foreground move just after is that click's, and its keys Explorer's.
        assert!(!desktop_takes_keys(Front::Desktop, false, false, false, 200));
        assert!(!desktop_takes_keys(Front::Desktop, false, false, true, LONG_AGO), "a button still held");
    }

    #[test]
    fn the_room_never_takes_keys_from_an_app_or_the_lock_screen() {
        assert!(!desktop_takes_keys(Front::Other, false, false, false, LONG_AGO));
        assert!(!desktop_takes_keys(Front::Desktop, false, true, false, LONG_AGO), "locked");
        // It has them already: nothing to do, nothing logged again.
        assert!(!desktop_takes_keys(Front::Desktop, true, false, false, LONG_AGO));
    }

}
