//! Auto-detect for Settings → Wallpaper margins: what else covers a
//! screen's edges, beyond the taskbar and app bars Windows keeps out of
//! the work area (those reach the page as insets already, wallpaper.rs
//! `layer_push`). A floating dock, an info strip, a Rainmeter-like bar,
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

/// Physical px covered along each edge of a screen, beyond its work area.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Covers {
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub left: i32,
}

/// How far the `windows` (their visible bounds) reach in over the edges of
/// `monitor`, past its work area `work`. A window counts when its middle is
/// on this monitor and it hugs an edge — reaches it, or the work area's
/// edge where a bar reserves a band — while thinner than a third of the
/// screen across it; one hugging two edges (a corner widget) counts once,
/// for the edge it is thinnest against. A window inside a band the work
/// area leaves out already (the bar itself) adds nothing.
pub fn covers(monitor: &RECT, work: &RECT, windows: &[RECT]) -> Covers {
    let (width, height) = (monitor.right - monitor.left, monitor.bottom - monitor.top);
    let mut found = Covers::default();
    if width <= 0 || height <= 0 {
        return found;
    }
    for window in windows {
        let (middle_x, middle_y) = ((window.left + window.right) / 2, (window.top + window.bottom) / 2);
        let within_x = (monitor.left..monitor.right).contains(&middle_x);
        if !within_x || !(monitor.top..monitor.bottom).contains(&middle_y) {
            continue;
        }
        // Its part on this monitor.
        let left = window.left.max(monitor.left);
        let top = window.top.max(monitor.top);
        let right = window.right.min(monitor.right);
        let bottom = window.bottom.min(monitor.bottom);
        if right <= left || bottom <= top {
            continue;
        }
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
            .filter(|&edge| edges[edge].0 && edges[edge].1 > 0 && edges[edge].2 < 1.0 / 3.0)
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

/// The visible bounds of every window that may cover a screen's edges:
/// top-level, shown, neither minimized nor maximized, not cloaked
/// (another virtual desktop, a suspended app), not this app's own, and
/// not the desktop or the taskbar — whose bands are out of the work area
/// already.
pub unsafe fn windows_now() -> Vec<RECT> {
    unsafe extern "system" fn visit(hwnd: HWND, lparam: LPARAM) -> i32 {
        let found = &mut *(lparam as *mut Vec<RECT>);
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
        if process == GetCurrentProcessId()
            || is_cloaked
            || matches!(class.as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd")
        {
            return 1;
        }
        // Without the invisible resize borders a frame has around it.
        let mut rect: RECT = mem::zeroed();
        let (rect_out, size) = (&mut rect as *mut RECT as *mut c_void, mem::size_of::<RECT>() as u32);
        if DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS as u32, rect_out, size) == 0
            || GetWindowRect(hwnd, &mut rect) != 0
        {
            found.push(rect);
        }
        1
    }
    let mut found = Vec::new();
    EnumWindows(Some(visit), &mut found as *mut Vec<RECT> as LPARAM);
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn rect(left: i32, top: i32, right: i32, bottom: i32) -> RECT {
        RECT { left, top, right, bottom }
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
        let dock = rect(660, 0, 1260, 56);
        assert_eq!(covers(&MONITOR, &WORK, &[dock]), Covers { top: 56, ..Covers::default() });
        // A few px short of the edge still hugs it.
        let floating = rect(660, 3, 1260, 59);
        assert_eq!(covers(&MONITOR, &WORK, &[floating]).top, 59);
    }

    #[test]
    fn strips_on_every_side_are_each_measured_from_their_edge() {
        let windows = [
            rect(0, 0, 1920, 30),
            rect(1860, 100, 1920, 900),
            rect(0, 200, 80, 800),
            rect(700, 980, 1200, 1032),
        ];
        // The bottom strip sits on the taskbar: it reaches 52 px over the work area.
        assert_eq!(covers(&MONITOR, &WORK, &windows), Covers { top: 30, right: 60, bottom: 52, left: 80 });
    }

    #[test]
    fn what_the_work_area_leaves_out_already_adds_nothing() {
        // The taskbar's own band, and an app bar the work area makes room for.
        let work = rect(0, 24, 1920, 1032);
        assert_eq!(covers(&MONITOR, &work, &[rect(0, 1032, 1920, 1080), rect(0, 0, 1920, 24)]), Covers::default());
        // A dock floating just under that app bar covers what is past it.
        assert_eq!(covers(&MONITOR, &work, &[rect(700, 26, 1200, 80)]).top, 56);
    }

    #[test]
    fn ordinary_windows_and_the_middle_of_the_screen_are_left_alone() {
        let windows = [
            // Snapped to the top half: a third of the screen or more.
            rect(0, 0, 1920, 516),
            // In the middle, touching nothing.
            rect(400, 300, 1400, 700),
            // Full screen.
            rect(0, 0, 1920, 1080),
        ];
        assert_eq!(covers(&MONITOR, &WORK, &windows), Covers::default());
    }

    #[test]
    fn a_corner_widget_counts_once_for_the_edge_it_is_thinnest_against() {
        // 300 wide (0.16 of the width) and 100 tall (0.09 of the height): the top.
        assert_eq!(covers(&MONITOR, &WORK, &[rect(0, 0, 300, 100)]), Covers { top: 100, ..Covers::default() });
    }

    #[test]
    fn windows_on_another_monitor_are_not_this_ones() {
        // The monitor to the left, whose frame overhangs onto this one by its border.
        let neighbour = rect(-1920, 0, 8, 1032);
        // And a strip at the top of the monitor to the right.
        let beyond = rect(1920, 0, 3840, 40);
        assert_eq!(covers(&MONITOR, &WORK, &[neighbour, beyond]), Covers::default());
    }

    #[test]
    fn a_monitor_away_from_the_origin_is_measured_from_its_own_edges() {
        let monitor = rect(1920, -200, 4480, 1240);
        let work = rect(1920, -200, 4480, 1192);
        assert_eq!(covers(&monitor, &work, &[rect(4400, 0, 4480, 900)]), Covers { right: 80, ..Covers::default() });
    }

    #[test]
    fn the_answer_is_in_css_px_rounded_up() {
        let found = Covers { top: 84, right: 0, bottom: 3, left: 0 };
        assert_eq!(push(found, 1.5), "{ edgecovers: { value: { top: 56, right: 0, bottom: 2, left: 0 } } }");
        assert_eq!(push(Covers::default(), 1.0), "{ edgecovers: { value: { top: 0, right: 0, bottom: 0, left: 0 } } }");
    }
}
