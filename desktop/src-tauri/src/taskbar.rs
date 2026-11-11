//! The taskbar and Start menu in the room's colours (tray → Match the
//! taskbar to the room). The room's page works its look out
//! (src/features/room/taskbarLook.ts) and says it over the `myroomHost`
//! binding — `{ "myroom": "look", "look": { "enabled", "looks" } }`, every
//! monitor's layer the same — and this checks it into fixed structs and
//! writes it to %APPDATA%\MyRoom\taskbar-theme.json, which the MyRoom
//! Windhawk mods read (docs/WINDHAWK.md). MyRoom never touches Explorer
//! itself: with the item off, the file says so and the mods give the
//! stock taskbar back.
//!
//! A room that follows the clock sends its whole day — a look from each
//! hour's start — so the mods switch by themselves while the wallpaper's
//! page is paused behind a maximized window, and after MyRoom quits.

use std::{
    fs, io,
    path::{Path, PathBuf},
    sync::Mutex,
    thread,
    time::Duration,
};

use serde::{Deserialize, Serialize};

const FILE_NAME: &str = "taskbar-theme.json";
/// The most looks the mods read (theirs: `kMaxLooks`).
const MAX_LOOKS: usize = 48;
const MINUTES_PER_DAY: u16 = 24 * 60;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Day,
    Dusk,
    Night,
    /// Clear mode: the glass over the desktop's own picture.
    Clear,
}

impl Phase {
    fn name(self) -> &'static str {
        match self {
            Phase::Day => "day",
            Phase::Dusk => "dusk",
            Phase::Night => "night",
            Phase::Clear => "clear",
        }
    }
}

/// One look, exactly as the file has it (the contract the mods read).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Look {
    /// Minutes after local midnight it starts; the latest start at or before now is in force, wrapping.
    pub from: u16,
    pub phase: Phase,
    pub dark: bool,
    /// #RRGGBB
    pub tint: String,
    /// 0 to 1.
    pub tint_opacity: f64,
    /// #RRGGBB, the solid colour with transparency effects off.
    pub fallback: String,
    /// #RRGGBB
    pub ink: String,
    /// #RRGGBB
    pub accent: String,
    /// #AARRGGBB, the top hairline.
    pub edge: String,
    /// 0 to 100.
    pub blur: f64,
    /// 0 to 32, the task buttons' corners.
    pub radius: f64,
}

/// What the room said: its looks, or that it has none to give.
#[derive(Clone, Debug, PartialEq, Deserialize)]
pub struct RoomLook {
    pub enabled: bool,
    pub looks: Vec<Look>,
}

#[derive(Serialize)]
struct ThemeFile<'a> {
    version: u8,
    enabled: bool,
    looks: &'a [Look],
}

/// The file with the feature off: the mods restore the stock taskbar.
pub fn off_body() -> String {
    body(false, &[])
}

fn body(enabled: bool, looks: &[Look]) -> String {
    serde_json::to_string(&ThemeFile { version: 1, enabled, looks }).unwrap_or_default()
}

fn colour(field: &str, text: &str, digits: usize) -> Result<(), String> {
    let fine = text.len() == digits + 1 && text.starts_with('#') && text[1..].bytes().all(|byte| byte.is_ascii_hexdigit());
    if fine {
        Ok(())
    } else {
        Err(format!("{field} {text:?} is not #{}", if digits == 6 { "RRGGBB" } else { "AARRGGBB" }))
    }
}

fn within(field: &str, value: f64, max: f64) -> Result<(), String> {
    if (0.0..=max).contains(&value) {
        Ok(())
    } else {
        Err(format!("{field} {value} is not 0 to {max}"))
    }
}

fn check(look: &Look) -> Result<(), String> {
    if look.from >= MINUTES_PER_DAY {
        return Err(format!("from {} is not a minute of the day", look.from));
    }
    colour("tint", &look.tint, 6)?;
    colour("fallback", &look.fallback, 6)?;
    colour("ink", &look.ink, 6)?;
    colour("accent", &look.accent, 6)?;
    colour("edge", &look.edge, 8)?;
    within("tintOpacity", look.tint_opacity, 1.0)?;
    within("blur", look.blur, 100.0)?;
    within("radius", look.radius, 32.0)
}

fn clock(minutes: u16) -> String {
    format!("{:02}:{:02}", minutes / 60, minutes % 60)
}

/// The room's look (`said["look"]`) checked: every field in range, at most
/// the mods' 48 looks, no two starting at once — sorted by start.
pub fn parse(look: &serde_json::Value) -> Result<RoomLook, String> {
    let mut room: RoomLook = serde_json::from_value(look.clone()).map_err(|error| error.to_string())?;
    if room.looks.len() > MAX_LOOKS {
        return Err(format!("{} looks, more than {MAX_LOOKS}", room.looks.len()));
    }
    if room.enabled && room.looks.is_empty() {
        return Err("no looks".into());
    }
    for look in &room.looks {
        check(look)?;
    }
    room.looks.sort_by_key(|look| look.from);
    if let Some(pair) = room.looks.windows(2).find(|pair| pair[0].from == pair[1].from) {
        return Err(format!("two looks start at {}", clock(pair[0].from)));
    }
    Ok(room)
}

/// The look in force `minutes` after midnight: the latest start at or before it, wrapping round.
fn look_at(looks: &[Look], minutes: u16) -> Option<&Look> {
    looks.iter().filter(|look| look.from <= minutes).max_by_key(|look| look.from).or_else(|| looks.iter().max_by_key(|look| look.from))
}

/// The log's line for a file written at `minutes` after midnight.
fn describe(enabled: bool, looks: &[Look], minutes: u16) -> String {
    let Some(now) = look_at(looks, minutes).filter(|_| enabled) else {
        return "taskbar look: off - the stock taskbar".into();
    };
    let shade = if now.dark { "dark" } else { "light" };
    if looks.len() == 1 {
        return format!("taskbar look: {} ({shade}, tint {}), all day", now.phase.name(), now.tint);
    }
    let day: Vec<String> = looks.iter().map(|look| format!("{} {}", look.phase.name(), clock(look.from))).collect();
    format!("taskbar look: {} now ({shade}, tint {}); {}", now.phase.name(), now.tint, day.join(", "))
}

/// The tray's wish, the room's last look, and the file last written — so a
/// look every layer says, or says again, is written once.
pub struct Taskbar {
    on: bool,
    room: Option<RoomLook>,
    written: Option<String>,
}

impl Taskbar {
    pub const fn new() -> Self {
        Taskbar { on: false, room: None, written: None }
    }

    /// At start: the tray's wish. Off with a file there, it is written off
    /// (a crash may have left it on); off with none, none is made. On, the
    /// file left from last time stands until the room speaks.
    fn start(&mut self, on: bool, file_exists: bool) -> Option<String> {
        self.on = on;
        if !on && !file_exists {
            self.written = Some(off_body());
        }
        self.due()
    }

    /// The room said its look.
    fn hear(&mut self, room: RoomLook) -> Option<String> {
        self.room = Some(room);
        self.due()
    }

    /// The tray item: on writes the room's last look at once, off the off file.
    fn switch(&mut self, on: bool) -> Option<String> {
        self.on = on;
        self.due()
    }

    /// The file to write now, if it isn't the one written last.
    fn due(&mut self) -> Option<String> {
        let next = if !self.on {
            off_body()
        } else {
            let room = self.room.as_ref()?;
            if room.enabled { body(true, &room.looks) } else { off_body() }
        };
        if self.written.as_ref() == Some(&next) {
            return None;
        }
        self.written = Some(next.clone());
        Some(next)
    }

    /// A write that failed: the next look said, or the next switch, tries again.
    fn forget(&mut self) {
        self.written = None;
    }

    /// What the log says about the file just written.
    fn describe(&self, minutes: u16) -> String {
        match self.room.as_ref().filter(|_| self.on) {
            Some(room) => describe(room.enabled, &room.looks, minutes),
            None => describe(false, &[], minutes),
        }
    }
}

static TASKBAR: Mutex<Taskbar> = Mutex::new(Taskbar::new());

fn file_path() -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var_os("APPDATA")?).join("MyRoom").join(FILE_NAME))
}

/// Write the file whole or not at all: a temporary file renamed over it,
/// as server.rs saves the data. A mod reading the file at that moment may
/// hold the rename up: tried a few times.
pub fn write_atomically(path: &Path, body: &str) -> io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, body)?;
    let mut tries = 0;
    loop {
        match fs::rename(&tmp, path) {
            Ok(()) => return Ok(()),
            Err(_) if tries < 3 => {
                tries += 1;
                thread::sleep(Duration::from_millis(30));
            }
            Err(error) => {
                let _ = fs::remove_file(&tmp);
                return Err(error);
            }
        }
    }
}

fn local_minutes() -> u16 {
    use windows_sys::Win32::System::SystemInformation::GetLocalTime;
    let now = unsafe {
        let mut now = std::mem::zeroed();
        GetLocalTime(&mut now);
        now
    };
    now.wHour * 60 + now.wMinute
}

/// Write what `change` says is due, and say so in the log.
fn apply(change: impl FnOnce(&mut Taskbar, Option<&Path>) -> Option<String>) {
    let path = file_path();
    let mut taskbar = TASKBAR.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let Some(body) = change(&mut taskbar, path.as_deref()) else { return };
    let Some(path) = path else { return };
    match write_atomically(&path, &body) {
        Ok(()) => crate::wallpaper::log(&taskbar.describe(local_minutes())),
        Err(error) => {
            taskbar.forget();
            crate::wallpaper::log(&format!("taskbar look: not written ({error})"));
        }
    }
}

/// At start, with the tray's wish (companion.json `taskbarTheme`).
pub fn start(on: bool) {
    apply(|taskbar, path| taskbar.start(on, path.is_some_and(Path::exists)));
}

/// The tray item switched.
pub fn set_enabled(on: bool) {
    apply(|taskbar, _| {
        let due = taskbar.switch(on);
        if on && taskbar.room.is_none() {
            crate::wallpaper::log("taskbar look: on - waiting for the room to say its look");
        }
        due
    });
}

/// A layer's page said its look (wallpaper.rs `page_said`).
pub fn heard(said: &serde_json::Value) {
    match parse(&said["look"]) {
        Ok(room) => apply(|taskbar, _| taskbar.hear(room)),
        Err(why) => crate::wallpaper::log(&format!("taskbar look: ignored ({why})")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn look(from: u16, phase: &str) -> serde_json::Value {
        json!({
            "from": from, "phase": phase, "dark": phase != "day", "tint": "#3B2318", "tintOpacity": 0.66,
            "fallback": "#2E1B13", "ink": "#F6E6CF", "accent": "#F0A868", "edge": "#33F0A868", "blur": 18, "radius": 8
        })
    }

    fn day() -> serde_json::Value {
        json!({ "enabled": true, "looks": [look(1200, "night"), look(420, "day"), look(1020, "dusk")] })
    }

    fn with(field: &str, value: serde_json::Value) -> serde_json::Value {
        let mut one = look(420, "day");
        one[field] = value;
        json!({ "enabled": true, "looks": [one] })
    }

    #[test]
    fn a_look_is_read_into_the_files_fields_and_sorted_by_start() {
        let room = parse(&day()).unwrap();
        assert!(room.enabled);
        let starts: Vec<(u16, Phase)> = room.looks.iter().map(|look| (look.from, look.phase)).collect();
        assert_eq!(starts, [(420, Phase::Day), (1020, Phase::Dusk), (1200, Phase::Night)]);
        assert_eq!(room.looks[0].tint_opacity, 0.66);
        assert_eq!(room.looks[0].edge, "#33F0A868");
        // Clear mode's glass is a phase of its own; fields the file doesn't have are left behind.
        let mut clear = look(0, "clear");
        clear["extra"] = json!("ignored");
        let room = parse(&json!({ "enabled": true, "looks": [clear] })).unwrap();
        assert_eq!(room.looks[0].phase, Phase::Clear);
        assert!(!body(true, &room.looks).contains("extra"));
    }

    #[test]
    fn a_look_out_of_range_or_malformed_is_turned_away() {
        assert!(parse(&with("from", json!(1440))).unwrap_err().contains("from 1440"));
        assert!(parse(&with("from", json!(-1))).is_err());
        assert!(parse(&with("from", json!(420.5))).is_err());
        assert!(parse(&with("phase", json!("noon"))).is_err());
        assert!(parse(&with("tint", json!("#3B231"))).unwrap_err().contains("tint"));
        assert!(parse(&with("ink", json!("3B2318A"))).unwrap_err().contains("ink"));
        assert!(parse(&with("accent", json!("#GG2318"))).unwrap_err().contains("accent"));
        assert!(parse(&with("edge", json!("#F0A868"))).unwrap_err().contains("#AARRGGBB"));
        assert!(parse(&with("tintOpacity", json!(1.5))).unwrap_err().contains("tintOpacity"));
        assert!(parse(&with("blur", json!(101))).unwrap_err().contains("blur"));
        assert!(parse(&with("radius", json!(-2))).unwrap_err().contains("radius"));
        assert!(parse(&with("dark", json!("yes"))).is_err());
        let mut missing = look(420, "day");
        missing.as_object_mut().unwrap().remove("fallback");
        assert!(parse(&json!({ "enabled": true, "looks": [missing] })).is_err());
        assert!(parse(&json!({ "enabled": true, "looks": [look(420, "day"), look(420, "dusk")] }))
            .unwrap_err()
            .contains("07:00"));
        assert!(parse(&json!({ "enabled": true, "looks": [] })).is_err());
        let many: Vec<serde_json::Value> = (0..49).map(|minute| look(minute, "day")).collect();
        assert!(parse(&json!({ "enabled": true, "looks": many })).unwrap_err().contains("48"));
        assert!(parse(&json!("look")).is_err());
        // A room with no look to give says so with none.
        assert!(!parse(&json!({ "enabled": false, "looks": [] })).unwrap().enabled);
    }

    #[test]
    fn the_off_file_gives_the_stock_taskbar_back() {
        assert_eq!(off_body(), r#"{"version":1,"enabled":false,"looks":[]}"#);
        let mut taskbar = Taskbar::new();
        assert_eq!(taskbar.start(false, true), Some(off_body()), "a file left on is written off");
        let mut taskbar = Taskbar::new();
        assert_eq!(taskbar.start(false, false), None, "nobody's file is made");
        assert_eq!(taskbar.hear(parse(&day()).unwrap()), None, "and the room's look stays unwritten while off");
        // The room with no look to give, while on: the stock taskbar too.
        let mut taskbar = Taskbar::new();
        taskbar.start(true, false);
        assert_eq!(taskbar.hear(parse(&json!({ "enabled": false, "looks": [] })).unwrap()), Some(off_body()));
    }

    #[test]
    fn a_look_said_again_or_by_every_layer_is_written_once() {
        let mut taskbar = Taskbar::new();
        assert_eq!(taskbar.start(true, true), None, "on: last time's file stands until the room speaks");
        let written = taskbar.hear(parse(&day()).unwrap()).expect("the room's look is written");
        let file: serde_json::Value = serde_json::from_str(&written).unwrap();
        assert_eq!(file["version"], 1);
        assert_eq!(file["enabled"], true);
        assert_eq!(file["looks"][0]["from"], 420);
        assert_eq!(file["looks"][0]["tintOpacity"], 0.66);
        assert_eq!(taskbar.hear(parse(&day()).unwrap()), None, "the second monitor's layer says the same");
        let fixed = json!({ "enabled": true, "looks": [look(0, "night")] });
        assert!(taskbar.hear(parse(&fixed).unwrap()).is_some(), "a new look is");
        // A write that failed is tried again by the next say.
        taskbar.forget();
        assert!(taskbar.hear(parse(&fixed).unwrap()).is_some());
    }

    #[test]
    fn the_tray_item_writes_the_last_look_on_and_the_off_file_off() {
        let mut taskbar = Taskbar::new();
        taskbar.start(false, false);
        assert_eq!(taskbar.switch(true), None, "on, with nothing said yet: nothing to write");
        let mut taskbar = Taskbar::new();
        taskbar.start(false, false);
        taskbar.hear(parse(&day()).unwrap());
        let on = taskbar.switch(true).expect("on writes the room's last look at once");
        assert!(on.contains(r#""enabled":true"#));
        assert_eq!(taskbar.switch(false), Some(off_body()));
        assert_eq!(taskbar.switch(false), None);
        assert_eq!(taskbar.switch(true), Some(on));
    }

    #[test]
    fn the_log_says_the_look_in_force_wrapping_past_midnight() {
        let room = parse(&day()).unwrap();
        let line = describe(true, &room.looks, 18 * 60);
        assert_eq!(line, "taskbar look: dusk now (dark, tint #3B2318); day 07:00, dusk 17:00, night 20:00");
        assert!(describe(true, &room.looks, 3 * 60).starts_with("taskbar look: night now"));
        assert!(describe(true, &room.looks, 7 * 60).starts_with("taskbar look: day now (light"));
        let one = parse(&json!({ "enabled": true, "looks": [look(0, "clear")] })).unwrap();
        assert_eq!(describe(true, &one.looks, 600), "taskbar look: clear (dark, tint #3B2318), all day");
        assert_eq!(describe(false, &room.looks, 600), "taskbar look: off - the stock taskbar");
    }

    #[test]
    fn the_file_is_written_whole_through_a_temporary_one() {
        let dir = std::env::temp_dir().join(format!("myroom-taskbar-{}", std::process::id()));
        let path = dir.join("MyRoom").join(FILE_NAME);
        write_atomically(&path, &off_body()).unwrap();
        write_atomically(&path, r#"{"version":1}"#).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), r#"{"version":1}"#);
        assert!(!path.with_extension("json.tmp").exists());
        let _ = fs::remove_dir_all(dir);
    }
}
