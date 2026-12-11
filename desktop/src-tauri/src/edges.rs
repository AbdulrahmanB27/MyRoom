//! What lies along a screen's edges.
//!
//! The strips Windows keeps out of the work area, for the taskbar and for
//! bars of other apps, reach the page as insets (wallpaper.rs
//! `layer_push`) — but a strip is only kept clear while its bar can be
//! seen (`strips`). Show desktop raises the desktop over a bar that is not
//! always on top, PowerToys' dock say, and Windows goes on reserving its
//! strip: the room used to stop short of the screen's edge there, under
//! nothing at all.
//!
//! And Auto-detect, for Settings → Wallpaper margins: what else covers the
//! edges (`covers`). A floating dock, an info strip, a Rainmeter-like bar,
//! PowerToys' dock when it reserves no space: visible windows that hug an
//! edge. The page asks through its binding (`{ myroom: 'edges' }`,
//! wallpaper.rs `page_said`) and hears the answer as a host push,
//! `edgecovers` (src/core/desktop/host.ts, `askEdgeCovers`).

use std::{ffi::c_void, mem};

use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, RECT},
    Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS},
    System::Threading::GetCurrentProcessId,
    UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed,
    },
};

/// How far short of an edge a window may stop and still hug it (physical px).
const SLACK: i32 = 4;
/// Reaching in over an edge by less than this is nothing to keep clear of
/// (CSS px): a hairline some app parks along the side of the screen, or a
/// frame's overhang. One of those once set a margin of 1 px.
const LEAST: f64 = 4.0;

/// Physical px along each edge of a screen.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Covers {
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub left: i32,
}

/// A window in front of the desktop: its visible bounds, and whether it is
/// the taskbar.
#[derive(Clone, Copy)]
pub struct Seen {
    pub rect: RECT,
    pub taskbar: bool,
}

/// The strips kept clear along a screen's edges: those Windows leaves out
/// of the work area whose bar can be seen.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Strips {
    /// All of them, the taskbar's included.
    pub inset: Covers,
    /// The part of each that is another app's bar, past the taskbar's own.
    pub bars: Covers,
}

impl Strips {
    /// The part of `monitor` inside these strips.
    pub fn clear(&self, monitor: &RECT) -> RECT {
        RECT {
            left: monitor.left + self.inset.left,
            top: monitor.top + self.inset.top,
            right: monitor.right - self.inset.right,
            bottom: monitor.bottom - self.inset.bottom,
        }
    }
}

fn reserved(monitor: &RECT, work: &RECT) -> Covers {
    Covers {
        top: (work.top - monitor.top).max(0),
        right: (monitor.right - work.right).max(0),
        bottom: (monitor.bottom - work.bottom).max(0),
        left: (work.left - monitor.left).max(0),
    }
}

/// The part of `window` on `monitor`, when its middle is there.
fn on(monitor: &RECT, window: &RECT) -> Option<RECT> {
    let (middle_x, middle_y) = ((window.left + window.right) / 2, (window.top + window.bottom) / 2);
    let within_x = (monitor.left..monitor.right).contains(&middle_x);
    if !within_x || !(monitor.top..monitor.bottom).contains(&middle_y) {
        return None;
    }
    let part = RECT {
        left: window.left.max(monitor.left),
        top: window.top.max(monitor.top),
        right: window.right.min(monitor.right),
        bottom: window.bottom.min(monitor.bottom),
    };
    (part.right > part.left && part.bottom > part.top).then_some(part)
}

/// Of the strips Windows keeps out of `monitor`'s work area `work`, the
/// ones a bar can be seen in: as deep as the deepest of `windows` (those in
/// front of the desktop) along that edge — thinner than a third of the
/// screen across it, like a bar is — and never past the strip itself. A
/// hairline (`LEAST`, at `scale` physical px per CSS px) is no bar: with
/// the desktop shown, one app's 1 px line lay along the top of the screen.
pub fn strips(monitor: &RECT, work: &RECT, windows: &[Seen], scale: f64) -> Strips {
    let least = ((LEAST * scale).round() as i32).max(1);
    let band = reserved(monitor, work);
    let (width, height) = (monitor.right - monitor.left, monitor.bottom - monitor.top);
    let mut all = Covers::default();
    let mut taskbar = Covers::default();
    for window in windows {
        let Some(part) = on(monitor, &window.rect) else { continue };
        let (tall, wide) = (part.bottom - part.top, part.right - part.left);
        let mut deepen = |pick: fn(&mut Covers) -> &mut i32, starts: bool, thin: bool, reach: i32| {
            if starts && thin && reach >= least {
                let deepest = pick(&mut all);
                *deepest = (*deepest).max(reach);
                if window.taskbar {
                    let deepest = pick(&mut taskbar);
                    *deepest = (*deepest).max(reach);
                }
            }
        };
        let (flat, narrow) = (tall * 3 < height, wide * 3 < width);
        deepen(|c| &mut c.top, part.top < work.top, flat, (part.bottom - monitor.top).min(band.top));
        deepen(|c| &mut c.right, part.right > work.right, narrow, (monitor.right - part.left).min(band.right));
        deepen(|c| &mut c.bottom, part.bottom > work.bottom, flat, (monitor.bottom - part.top).min(band.bottom));
        deepen(|c| &mut c.left, part.left < work.left, narrow, (part.right - monitor.left).min(band.left));
    }
    Strips {
        inset: all,
        bars: Covers {
            top: all.top - taskbar.top,
            right: all.right - taskbar.right,
            bottom: all.bottom - taskbar.bottom,
            left: all.left - taskbar.left,
        },
    }
}

/// How far the `windows` reach in over the edges of `monitor`, past the
/// part of it that is clear already (`work`: its work area, or what is
/// inside its `strips`). A window counts when its middle is on this monitor
/// and it hugs an edge — reaches it, or `work`'s edge where a bar takes a
/// strip — while thinner than a third of the screen across it; one hugging
/// two edges (a corner widget) counts once, for the edge it is thinnest
/// against. A window inside a strip that is left out already (the bar
/// itself) adds nothing, nor does a hairline (`LEAST`, at `scale` physical
/// px per CSS px).
pub fn covers(monitor: &RECT, work: &RECT, windows: &[Seen], scale: f64) -> Covers {
    let (width, height) = (monitor.right - monitor.left, monitor.bottom - monitor.top);
    let least = (LEAST * scale).round() as i32;
    let mut found = Covers::default();
    if width <= 0 || height <= 0 {
        return found;
    }
    for window in windows {
        let Some(RECT { left, top, right, bottom }) = on(monitor, &window.rect) else { continue };
        let tall = (bottom - top) as f64 / height as f64;
        let wide = (right - left) as f64 / width as f64;
        // (hugs it, how far it reaches past the work area, how thin it is across it)
        let edges = [
            (top <= work.top + SLACK, bottom - work.top, tall),
            (right >= work.right - SLACK, work.right - left, wide),
            (bottom >= work.bottom - SLACK, work.bottom - top, tall),
            (left <= work.left + SLACK, right - work.left, wide),
        ];
        let thinnest = (0..4)
            .filter(|&edge| edges[edge].0 && edges[edge].1 >= least.max(1) && edges[edge].2 < 1.0 / 3.0)
            .min_by(|&a, &b| edges[a].2.total_cmp(&edges[b].2));
        if let Some(edge) = thinnest {
            let slot = match edge {
                0 => &mut found.top,
                1 => &mut found.right,
                2 => &mut found.bottom,
                _ => &mut found.left,
            };
            *slot = (*slot).max(edges[edge].1);
        }
    }
    found
}

/// The answer for the page, in CSS px (`scale`: physical px per CSS px):
/// the properties of a host push.
pub fn push(covers: Covers, scale: f64) -> String {
    let css = |pixels: i32| (pixels as f64 / scale).ceil().max(0.0);
    format!(
        "{{ edgecovers: {{ value: {{ top: {}, right: {}, bottom: {}, left: {} }} }} }}",
        css(covers.top),
        css(covers.right),
        css(covers.bottom),
        css(covers.left)
    )
}

/// Every window that may cover a screen's edges: top-level, in front of the
/// desktop, shown, neither minimized nor maximized, not cloaked (another
/// virtual desktop, a suspended app) and not this app's own. `EnumWindows`
/// goes top to bottom, so the desktop ends the list (wallpaper.rs
/// `Stacked::Desktop`): what is behind it covers nothing anyone can see.
pub unsafe fn windows_now() -> Vec<Seen> {
    unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> i32 {
        let found = &mut *(lparam as *mut Vec<Seen>);
        if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 || IsZoomed(hwnd) != 0 {
            return 1;
        }
        let mut process = 0u32;
        GetWindowThreadProcessId(hwnd, &mut process);
        let mut cloaked = 0u32;
        let cloaked_out = &mut cloaked as *mut u32 as *mut c_void;
        let is_cloaked = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED as u32, cloaked_out, 4) == 0 && cloaked != 0;
        let mut buffer = [0u16; 64];
        let length = GetClassNameW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32) as usize;
        let class = String::from_utf16_lossy(&buffer[..length]);
        if matches!(class.as_str(), "Progman" | "WorkerW") {
            return 0;
        }
        if process == GetCurrentProcessId() || is_cloaked {
            return 1;
        }
        // Without the invisible resize borders a frame has around it.
        let mut rect: RECT = mem::zeroed();
        let (rect_out, size) = (&mut rect as *mut RECT as *mut c_void, mem::size_of::<RECT>() as u32);
        if DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS as u32, rect_out, size) == 0
            || GetWindowRect(hwnd, &mut rect) != 0
        {
            found.push(Seen { rect, taskbar: matches!(class.as_str(), "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") });
        }
        1
    }
    let mut found = Vec::new();
    EnumWindows(Some(visit), &mut found as *mut Vec<Seen> as LPARAM);
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn rect(left: i32, top: i32, right: i32, bottom: i32) -> RECT {
        RECT { left, top, right, bottom }
    }
    const fn app(left: i32, top: i32, right: i32, bottom: i32) -> Seen {
        Seen { rect: rect(left, top, right, bottom), taskbar: false }
    }
    const fn taskbar(left: i32, top: i32, right: i32, bottom: i32) -> Seen {
        Seen { rect: rect(left, top, right, bottom), taskbar: true }
    }
    fn covers(monitor: &RECT, work: &RECT, windows: &[Seen]) -> Covers {
        super::covers(monitor, work, windows, 1.0)
    }

    fn strips(monitor: &RECT, work: &RECT, windows: &[Seen]) -> Strips {
        super::strips(monitor, work, windows, 1.0)
    }

    /// A 1920×1080 monitor with the taskbar's 48 px kept out at the bottom.
    const MONITOR: RECT = rect(0, 0, 1920, 1080);
    const WORK: RECT = rect(0, 0, 1920, 1032);

    #[test]
    fn nothing_on_the_screen_covers_nothing() {
        assert_eq!(covers(&MONITOR, &WORK, &[]), Covers::default());
    }

    #[test]
    fn a_floating_dock_along_the_top_covers_the_top() {
        // PowerToys' dock, reserving no space: 600 wide, 56 tall, at the top edge.
        let dock = app(660, 0, 1260, 56);
        assert_eq!(covers(&MONITOR, &WORK, &[dock]), Covers { top: 56, ..Covers::default() });
        // A few px short of the edge still hugs it.
        let floating = app(660, 3, 1260, 59);
        assert_eq!(covers(&MONITOR, &WORK, &[floating]).top, 59);
    }

    #[test]
    fn strips_on_every_side_are_each_measured_from_their_edge() {
        let windows = [
            app(0, 0, 1920, 30),
            app(1860, 100, 1920, 900),
            app(0, 200, 80, 800),
            app(700, 980, 1200, 1032),
        ];
        // The bottom strip sits on the taskbar: it reaches 52 px over the work area.
        assert_eq!(covers(&MONITOR, &WORK, &windows), Covers { top: 30, right: 60, bottom: 52, left: 80 });
    }

    #[test]
    fn what_the_work_area_leaves_out_already_adds_nothing() {
        // The taskbar's own band, and an app bar the work area makes room for.
        let work = rect(0, 24, 1920, 1032);
        assert_eq!(covers(&MONITOR, &work, &[taskbar(0, 1032, 1920, 1080), app(0, 0, 1920, 24)]), Covers::default());
        // A dock floating just under that app bar covers what is past it.
        assert_eq!(covers(&MONITOR, &work, &[app(700, 26, 1200, 80)]).top, 56);
    }

    #[test]
    fn ordinary_windows_and_the_middle_of_the_screen_are_left_alone() {
        let windows = [
            // Snapped to the top half: a third of the screen or more.
            app(0, 0, 1920, 516),
            // In the middle, touching nothing.
            app(400, 300, 1400, 700),
            // Full screen.
            app(0, 0, 1920, 1080),
        ];
        assert_eq!(covers(&MONITOR, &WORK, &windows), Covers::default());
    }

    #[test]
    fn a_corner_widget_counts_once_for_the_edge_it_is_thinnest_against() {
        // 300 wide (0.16 of the width) and 100 tall (0.09 of the height): the top.
        assert_eq!(covers(&MONITOR, &WORK, &[app(0, 0, 300, 100)]), Covers { top: 100, ..Covers::default() });
    }

    #[test]
    fn windows_on_another_monitor_are_not_this_ones() {
        // The monitor to the left, whose frame overhangs onto this one by its border.
        let neighbour = app(-1920, 0, 8, 1032);
        // And a strip at the top of the monitor to the right.
        let beyond = app(1920, 0, 3840, 40);
        assert_eq!(covers(&MONITOR, &WORK, &[neighbour, beyond]), Covers::default());
    }

    #[test]
    fn a_monitor_away_from_the_origin_is_measured_from_its_own_edges() {
        let monitor = rect(1920, -200, 4480, 1240);
        let work = rect(1920, -200, 4480, 1192);
        assert_eq!(covers(&monitor, &work, &[app(4400, 0, 4480, 900)]), Covers { right: 80, ..Covers::default() });
    }

    #[test]
    fn a_hairline_along_an_edge_is_nothing_to_keep_clear_of() {
        assert_eq!(covers(&MONITOR, &WORK, &[app(0, 0, 1, 1080), app(1917, 0, 1920, 1080)]), Covers::default());
        // 6 physical px are 3 CSS px on a screen at 200%.
        assert_eq!(super::covers(&MONITOR, &WORK, &[app(0, 0, 6, 1080)], 2.0), Covers::default());
        assert_eq!(covers(&MONITOR, &WORK, &[app(0, 0, 6, 1080)]).left, 6);
    }

    /// The taskbar at the bottom, and a bar's 24 px kept out at the top.
    const WORK_UNDER_A_BAR: RECT = rect(0, 24, 1920, 1032);
    const TASKBAR: Seen = taskbar(0, 1032, 1920, 1080);

    #[test]
    fn a_strip_is_kept_clear_while_its_bar_can_be_seen() {
        let bar = app(0, 0, 1920, 24);
        let seen = strips(&MONITOR, &WORK_UNDER_A_BAR, &[TASKBAR, bar]);
        assert_eq!(seen.inset, Covers { top: 24, bottom: 48, ..Covers::default() });
        assert_eq!(seen.bars, Covers { top: 24, ..Covers::default() });
        let clear = seen.clear(&MONITOR);
        assert_eq!((clear.left, clear.top, clear.right, clear.bottom), (0, 24, 1920, 1032));
    }

    #[test]
    fn a_strip_with_no_bar_in_front_of_the_desktop_is_the_rooms() {
        // Show desktop: the bar is behind the desktop now, Windows still reserves its strip.
        let seen = strips(&MONITOR, &WORK_UNDER_A_BAR, &[TASKBAR]);
        assert_eq!(seen.inset, Covers { bottom: 48, ..Covers::default() });
        assert_eq!(seen.bars, Covers::default());
        // The windows under that bar — maximized would be left out of the list — are no bar.
        let app_window = app(0, 24, 1920, 700);
        assert_eq!(strips(&MONITOR, &WORK_UNDER_A_BAR, &[TASKBAR, app_window]), seen);
        // Nor does a hairline along the edge.
        assert_eq!(strips(&MONITOR, &WORK_UNDER_A_BAR, &[TASKBAR, app(0, 0, 1920, 1)]), seen);
        // Nor is one dragged up under the edge, half the screen tall.
        assert_eq!(strips(&MONITOR, &WORK_UNDER_A_BAR, &[TASKBAR, app(200, -8, 900, 600)]), seen);
    }

    #[test]
    fn a_bar_is_never_deeper_than_the_strip_kept_for_it() {
        // Its window is taller than what it reserves: its shadow hangs over the desktop.
        let seen = strips(&MONITOR, &WORK_UNDER_A_BAR, &[TASKBAR, app(0, 0, 1920, 40)]);
        assert_eq!(seen.inset.top, 24);
        // A taskbar drawn taller than its strip, likewise.
        assert_eq!(strips(&MONITOR, &WORK, &[taskbar(0, 1000, 1920, 1080)]).inset.bottom, 48);
        // And one that reserves nothing (it hides itself) takes nothing.
        assert_eq!(strips(&MONITOR, &MONITOR, &[TASKBAR]), Strips::default());
    }

    #[test]
    fn a_bar_on_top_of_the_taskbar_is_the_part_past_the_taskbar() {
        let work = rect(0, 0, 1920, 1000);
        let seen = strips(&MONITOR, &work, &[TASKBAR, app(0, 1000, 1920, 1032)]);
        assert_eq!(seen.inset.bottom, 80);
        assert_eq!(seen.bars.bottom, 32);
        assert_eq!(strips(&MONITOR, &work, &[TASKBAR]).inset.bottom, 48);
    }

    #[test]
    fn each_monitor_has_its_own_strips() {
        let second = rect(1920, 0, 3840, 1080);
        let work = rect(1920, 24, 3840, 1032);
        let windows = [TASKBAR, app(0, 0, 1920, 24), taskbar(1920, 1032, 3840, 1080)];
        assert_eq!(strips(&second, &work, &windows).inset, Covers { bottom: 48, ..Covers::default() });
    }

    #[test]
    fn the_answer_is_in_css_px_rounded_up() {
        let found = Covers { top: 84, right: 0, bottom: 3, left: 0 };
        assert_eq!(push(found, 1.5), "{ edgecovers: { value: { top: 56, right: 0, bottom: 2, left: 0 } } }");
        assert_eq!(push(Covers::default(), 1.0), "{ edgecovers: { value: { top: 0, right: 0, bottom: 0, left: 0 } } }");
    }
}
