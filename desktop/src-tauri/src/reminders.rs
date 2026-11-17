//! Reminders: Windows notifications for what is due (docs/COMPANION.md →
//! "Reminders"). The app is the alarm clock, never the brain: MyRoom's
//! pages work out what to say and when from the modules' own data
//! (src/features/reminders) and hand over a plan — `{ id, at, until, title,
//! body, path }` each — and this keeps it (%APPDATA%\MyRoom\reminders.json)
//! and raises each notification at its moment, once, whether a page is
//! awake, frozen behind a window, or gone.
//!
//! A plan is only as true as the data it was made from, so the store
//! counts its writes (`Store::rev`) and a plan names the count it was made
//! against. When they differ — a phone, another PC or an AI agent wrote,
//! with every page of this PC asleep — or the day has turned, and no page
//! brings a new plan by itself, the app opens MyRoom unseen at `#/reminders`
//! for the few seconds planning takes, and closes it.
//!
//! A click on a notification opens MyRoom's window where it points. It
//! arrives as a `myroom:` link (the toast's protocol activation), so it
//! works from the notification centre hours later, and after a restart.

use std::{
    collections::HashMap,
    fs,
    path::PathBuf,
    sync::{Arc, Mutex},
    thread,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

use crate::{server::Store, wallpaper::log};

/// companion.json key: this PC's choice, kept for its pages. Only `on` is read here.
pub const SETTING: &str = "reminders";
const FILE_NAME: &str = "reminders.json";
/// The app's identity to Windows' notifications: the bundle identifier,
/// which the installer's Start menu shortcut carries too.
const APP_ID: &str = "com.myroom.companion";
/// A development build's own. Windows keeps an identity's name and icon for
/// the session once it has shown a notification under it, so a build run out
/// of `target` must never speak as the installed app: the icon it would
/// register lives in the repository's `dist`.
const DEV_APP_ID: &str = "com.myroom.companion.dev";

/// (identity, the name Windows shows for it)
fn identity() -> (&'static str, &'static str) {
    if crate::is_development_build() {
        (DEV_APP_ID, "MyRoom (development)")
    } else {
        (APP_ID, "MyRoom")
    }
}
/// The link scheme a notification's click arrives by.
const SCHEME: &str = "myroom";
/// The window that plans unseen.
const HELPER: &str = "reminders";

/// The most notifications a plan may carry, and the longest its texts may be.
const MAX_ENTRIES: usize = 200;
const MAX_ID: usize = 200;
const MAX_TITLE: usize = 200;
const MAX_BODY: usize = 600;
const MAX_PATH: usize = 300;
/// How long a raised id is remembered: past any reminder's last moment.
const REMEMBER_MS: i64 = 4 * 24 * 60 * 60 * 1000;

const TICK: Duration = Duration::from_secs(5);
/// A page of this PC that is awake plans again within a couple of seconds
/// of a change; only when none has for this long is one opened unseen.
const SETTLE_MS: i64 = 20_000;
/// With something due and the plan out of date, a page is asked sooner.
const DUE_SETTLE_MS: i64 = 3_000;
/// The unseen page has this long to bring a plan.
const HELPER_TIMEOUT_MS: i64 = 40_000;
/// Something due is raised from the plan there is once it has waited this long for a newer one.
const RAISE_ANYWAY_MS: i64 = 45_000;

/// One notification, as the pages plan it (src/features/reminders/plan.ts).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Entry {
    /// What it is raised once by, ever.
    pub id: String,
    /// When to raise it: ms since 1970.
    pub at: i64,
    /// The last moment it is still worth raising.
    pub until: i64,
    pub title: String,
    /// One line, or several with '\n' between them.
    pub body: String,
    /// The app route a click opens ('/simple/tasks').
    pub path: String,
}

/// What reminders.json holds.
#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Kept {
    entries: Vec<Entry>,
    /// The local day the plan arrived on: a plan from yesterday is asked for again.
    planned_day: String,
    /// The ids raised, with when.
    raised: HashMap<String, i64>,
}

/// The plan, what was raised of it, and whether it is still true.
#[derive(Default)]
pub struct Reminders {
    kept: Kept,
    /// The data revision the plan was made against; None for one from before this start.
    planned_rev: Option<u64>,
    /// Plans taken since the start: how the loop knows one has arrived.
    plans: u64,
}

impl Reminders {
    /// A plan a page handed over, made against the data at `rev`.
    fn take(&mut self, rev: u64, entries: Vec<Entry>, today: &str) {
        self.kept.entries = entries;
        self.kept.planned_day = today.to_string();
        self.planned_rev = Some(rev);
        self.plans += 1;
    }

    /// Whether the plan is no longer the data's: made against another
    /// revision (or before this start), or on another day.
    fn stale(&self, rev: u64, today: &str) -> bool {
        self.planned_rev != Some(rev) || self.kept.planned_day != today
    }

    /// What to raise now: its moment has come, it is still good, it was never raised.
    fn due(&self, now: i64) -> Vec<Entry> {
        self.kept
            .entries
            .iter()
            .filter(|entry| entry.at <= now && now <= entry.until && !self.kept.raised.contains_key(&entry.id))
            .cloned()
            .collect()
    }

    /// These were raised: never again — and what is too old to matter is forgotten.
    fn raised(&mut self, ids: &[String], now: i64) {
        for id in ids {
            self.kept.raised.insert(id.clone(), now);
        }
        self.kept.raised.retain(|_, at| now - *at < REMEMBER_MS);
    }
}

fn text_field(entry: &Value, name: &str, max: usize) -> Result<String, String> {
    let text = entry.get(name).and_then(Value::as_str).ok_or_else(|| format!("an entry has no {name}"))?;
    if text.chars().count() > max {
        return Err(format!("an entry's {name} is longer than {max} characters"));
    }
    Ok(text.to_string())
}

fn moment(entry: &Value, name: &str) -> Result<i64, String> {
    // Pages send whole milliseconds; a float that is one is taken too.
    let value = entry.get(name).ok_or_else(|| format!("an entry has no {name}"))?;
    value
        .as_i64()
        .or_else(|| value.as_f64().filter(|ms| ms.is_finite() && ms.fract() == 0.0).map(|ms| ms as i64))
        .filter(|ms| *ms >= 0)
        .ok_or_else(|| format!("an entry's {name} is not a moment"))
}

/// A route of the app: '/…' in the characters routes are made of. It ends
/// up in a link and in the window's address, so nothing else is let through.
pub fn is_route(path: &str) -> bool {
    path.starts_with('/')
        && path.len() <= MAX_PATH
        && path.bytes().all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'/' | b'-' | b'_' | b'.' | b'~'))
}

/// A plan as a page sent it — `{ rev, entries }` — checked: every field
/// there and in bounds, no id twice.
pub fn parse_plan(body: &Value) -> Result<(u64, Vec<Entry>), String> {
    let rev = body.get("rev").and_then(Value::as_u64).ok_or("no rev")?;
    let list = body.get("entries").and_then(Value::as_array).ok_or("no entries")?;
    if list.len() > MAX_ENTRIES {
        return Err(format!("{} entries, more than {MAX_ENTRIES}", list.len()));
    }
    let mut entries = Vec::with_capacity(list.len());
    let mut ids = std::collections::HashSet::new();
    for entry in list {
        let id = text_field(entry, "id", MAX_ID)?;
        if id.is_empty() || !ids.insert(id.clone()) {
            return Err(format!("entry id {id:?} is empty or there twice"));
        }
        let title = text_field(entry, "title", MAX_TITLE)?;
        if title.trim().is_empty() {
            return Err(format!("entry {id:?} has no title"));
        }
        let path = text_field(entry, "path", MAX_PATH)?;
        if !is_route(&path) {
            return Err(format!("entry {id:?} opens {path:?}, which is no route of the app"));
        }
        let (at, until) = (moment(entry, "at")?, moment(entry, "until")?);
        if until < at {
            return Err(format!("entry {id:?} ends before it starts"));
        }
        entries.push(Entry { id, at, until, title, body: text_field(entry, "body", MAX_BODY)?, path });
    }
    Ok((rev, entries))
}

// ---- keeping time -----------------------------------------------------------

/// What the loop does this tick.
#[derive(Debug, Default, PartialEq)]
struct Step {
    /// Open MyRoom unseen to plan again.
    open: bool,
    /// Close it: it brought a plan, or took too long.
    close: bool,
    /// Raise what is due.
    raise: bool,
}

/// How long the plan has been out of date, and the unseen page's comings and goings.
#[derive(Default)]
struct Watch {
    stale_since: Option<i64>,
    /// When the unseen page was opened, and how many plans had been taken by then.
    helper: Option<(i64, u64)>,
    /// Unseen pages in a row that left the plan out of date: each waits longer for the next.
    rounds: u32,
    next_helper: i64,
}

/// How long after an unseen page that didn't help the next may open: the
/// second at once (a follower's first read can itself bring news), then
/// ever less often — a WebView2 that won't load must not be tried all day.
fn helper_backoff(rounds: u32) -> i64 {
    match rounds {
        0 | 1 => 0,
        2 => 30_000,
        3 => 2 * 60_000,
        4 => 10 * 60_000,
        _ => 30 * 60_000,
    }
}

impl Watch {
    /// One tick: `on` — reminders are on; `stale` — the plan is out of date;
    /// `plans` — how many have been taken; `due` — something waits to be raised.
    fn step(&mut self, now: i64, on: bool, stale: bool, plans: u64, due: bool) -> Step {
        let mut step = Step::default();
        if !on {
            step.close = self.helper.take().is_some();
            *self = Watch::default();
            return step;
        }
        if !stale {
            step.close = self.helper.take().is_some();
            *self = Watch::default();
            step.raise = due;
            return step;
        }
        let since = *self.stale_since.get_or_insert(now);
        match self.helper {
            // It brought a plan, and the data has moved on since (or it was
            // made on a day now over): closed, and asked again later.
            Some((_, before)) if plans > before => {
                self.helper = None;
                step.close = true;
                self.rounds += 1;
                self.next_helper = now + helper_backoff(self.rounds);
            }
            Some((opened, _)) if now - opened >= HELPER_TIMEOUT_MS => {
                self.helper = None;
                step.close = true;
                self.rounds += 1;
                self.next_helper = now + helper_backoff(self.rounds + 1);
            }
            Some(_) => {}
            None => {
                let settle = if due { DUE_SETTLE_MS } else { SETTLE_MS };
                if now - since >= settle && now >= self.next_helper {
                    self.helper = Some((now, plans));
                    step.open = true;
                }
            }
        }
        // Late and possibly out of date beats never: the plan there is, is raised.
        step.raise = due && now - since >= RAISE_ANYWAY_MS;
        step
    }
}

fn now_ms() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|since| since.as_millis() as i64).unwrap_or(0)
}

/// Today, by this PC's clock: 'YYYY-MM-DD', as the pages write days.
fn local_day() -> String {
    use windows_sys::Win32::System::SystemInformation::GetLocalTime;
    let mut time = unsafe { std::mem::zeroed() };
    unsafe { GetLocalTime(&mut time) };
    format!("{:04}-{:02}-{:02}", time.wYear, time.wMonth, time.wDay)
}

struct Running {
    reminders: Reminders,
    file: PathBuf,
    /// Whether reminders are on: the choice's `on`, as last kept.
    on: bool,
}

static RUNNING: Mutex<Option<Running>> = Mutex::new(None);

fn save(running: &Running) {
    let body = serde_json::to_string(&running.reminders.kept).unwrap_or_default();
    if let Some(parent) = running.file.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let tmp = running.file.with_extension("json.tmp");
    if fs::write(&tmp, body).is_ok() {
        let _ = fs::rename(&tmp, &running.file);
    }
}

fn prefs_on(prefs: &Value) -> bool {
    prefs.get("on") == Some(&Value::Bool(true))
}

// ---- the routes (called by server.rs, for callers on this PC only) ----------

/// `GET /api/reminders`: that this companion raises reminders (the Node
/// script answers `supported: false`), this PC's choice, and the data
/// revision a plan made now is made against.
pub fn state(store: &Store) -> Value {
    json!({ "supported": true, "prefs": store.setting(SETTING).unwrap_or_else(|| json!({})), "rev": store.rev() })
}

/// `POST /api/reminders` `{ prefs }`: keep the choice. The plan is out of
/// date from here (another hour, another lead time), so the revision moves.
pub fn set_prefs(store: &Store, body: Option<&Value>) -> Result<Value, String> {
    let prefs = body.and_then(|body| body.get("prefs")).filter(|prefs| prefs.is_object()).ok_or("no prefs")?;
    if prefs.to_string().len() > 4096 {
        return Err("prefs too large".into());
    }
    store.set_setting(SETTING, prefs.clone());
    store.bump_rev();
    let on = prefs_on(prefs);
    if let Ok(mut running) = RUNNING.lock() {
        if let Some(running) = running.as_mut() {
            if running.on != on {
                log(if on { "reminders: on" } else { "reminders: off" });
            }
            running.on = on;
        }
    }
    Ok(state(store))
}

/// `PUT /api/reminders/plan` `{ rev, entries }`: a page's plan, in place of the one before.
pub fn take_plan(body: Option<&Value>) -> Result<(), String> {
    let (rev, entries) = parse_plan(body.ok_or("no plan")?)?;
    let mut running = RUNNING.lock().map_err(|_| "reminders are not running")?;
    let running = running.as_mut().ok_or("reminders are not running")?;
    running.reminders.take(rev, entries, &local_day());
    save(running);
    Ok(())
}

/// `POST /api/reminders/test`: one notification now, to see what they look like.
pub fn test() -> Result<(), String> {
    raise(&Entry {
        id: "test".into(),
        at: 0,
        until: 0,
        title: "MyRoom".into(),
        body: "This is what a reminder looks like.".into(),
        path: "/".into(),
    })
}

// ---- the notification itself ------------------------------------------------

fn escape_xml(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());
    for character in text.chars() {
        match character {
            '&' => escaped.push_str("&amp;"),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '"' => escaped.push_str("&quot;"),
            '\'' => escaped.push_str("&apos;"),
            // What XML 1.0 has no place for (a stray control character in a title).
            c if (c as u32) < 0x20 && !matches!(c, '\t' | '\n' | '\r') => {}
            c => escaped.push(c),
        }
    }
    escaped
}

/// The link a notification's click arrives by.
fn link_to(path: &str) -> String {
    format!("{SCHEME}:open?path={path}")
}

/// The route a `myroom:` link asks for — one this app wrote, and nothing else.
pub fn link_path(argument: &str) -> Option<String> {
    let (scheme, rest) = argument.split_once(':')?;
    if !scheme.eq_ignore_ascii_case(SCHEME) {
        return None;
    }
    let path = rest.trim_start_matches('/').strip_prefix("open?path=")?;
    is_route(path).then(|| path.to_string())
}

/// A toast as Windows reads it: the title, then up to two lines of text — a
/// morning with more lines than that has the rest share the last — and the
/// link its click opens.
fn toast_xml(entry: &Entry) -> String {
    let mut lines = entry.body.lines().map(str::trim).filter(|line| !line.is_empty());
    let first = lines.next();
    let rest = lines.collect::<Vec<_>>().join(" · ");
    let mut texts = format!("<text>{}</text>", escape_xml(&entry.title));
    for line in first.into_iter().chain((!rest.is_empty()).then_some(rest.as_str())) {
        texts.push_str(&format!("<text>{}</text>", escape_xml(line)));
    }
    format!(
        r#"<toast activationType="protocol" launch="{}"><visual><binding template="ToastGeneric">{texts}</binding></visual></toast>"#,
        escape_xml(&link_to(&entry.path))
    )
}

/// Show one notification.
fn raise(entry: &Entry) -> Result<(), String> {
    use windows::{
        core::HSTRING,
        Data::Xml::Dom::XmlDocument,
        UI::Notifications::{ToastNotification, ToastNotificationManager},
    };
    let shown = (|| -> windows::core::Result<()> {
        let document = XmlDocument::new()?;
        document.LoadXml(&HSTRING::from(toast_xml(entry)))?;
        let toast = ToastNotification::CreateToastNotification(&document)?;
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(identity().0))?.Show(&toast)
    })();
    shown.map_err(|error| error.to_string())
}

/// Whether Windows will show this app's notifications at all, in a word for the log.
fn windows_allows() -> &'static str {
    use windows::{
        core::HSTRING,
        UI::Notifications::{NotificationSetting, ToastNotificationManager},
    };
    let setting = ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(identity().0)).and_then(|notifier| notifier.Setting());
    match setting {
        Ok(NotificationSetting::Enabled) => "allowed",
        Ok(NotificationSetting::DisabledForApplication) => "switched off for MyRoom in Windows' notification settings",
        Ok(NotificationSetting::DisabledForUser) => "switched off in Windows' notification settings",
        Ok(NotificationSetting::DisabledByGroupPolicy) => "switched off by group policy",
        Ok(_) => "switched off",
        // An identity Windows has shown nothing under yet has no setting to read.
        Err(_) => "not asked about yet",
    }
}

// ---- what Windows knows of the app -----------------------------------------

/// Write one string value under HKCU\Software\Classes; `name` None is the key's default value.
fn set_class_value(key: &str, name: Option<&str>, value: &str) {
    use windows_sys::Win32::System::Registry::{RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ};
    let key = crate::wide(&format!(r"Software\Classes\{key}"));
    let name = name.map(crate::wide);
    let data = crate::wide(value);
    unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            key.as_ptr(),
            name.as_ref().map_or(std::ptr::null(), |name| name.as_ptr()),
            REG_SZ,
            data.as_ptr().cast(),
            (data.len() * 2) as u32,
        );
    }
}

/// The executable a registered command starts: its first, quoted word.
fn command_exe(command: &str) -> Option<&str> {
    command.strip_prefix('"')?.split_once('"').map(|(exe, _)| exe)
}

/// Tell Windows who raises these notifications — a name and an icon for
/// the identity, so a toast says MyRoom whether or not a Start menu
/// shortcut carries it — and where a `myroom:` link goes: this executable.
/// Like the login entry, an installed copy points the link at itself on
/// every start. A development build does so only while nothing that still
/// exists is registered: it must not take the clicks from an installed copy.
fn register(icon: Option<PathBuf>) {
    let (id, name) = identity();
    let identity = format!(r"AppUserModelId\{id}");
    set_class_value(&identity, Some("DisplayName"), name);
    // Windows shows no icon for a path it has to work out (`…\..\..\dist\…`, a
    // development build's), so the plain one is written — without the `\\?\`
    // a canonical path comes with, which nothing reading the registry expects.
    if let Some(icon) = icon.and_then(|icon| fs::canonicalize(icon).ok()) {
        let path = icon.display().to_string();
        set_class_value(&identity, Some("IconUri"), path.strip_prefix(r"\\?\").unwrap_or(&path));
    }
    let Ok(exe) = std::env::current_exe() else { return };
    let command_key = format!(r"Software\Classes\{SCHEME}\shell\open\command");
    if crate::is_development_build() {
        let registered = crate::registry_value(&command_key, "").map(|bytes| crate::utf16_text(&bytes));
        let lives = registered.as_deref().and_then(command_exe).is_some_and(|exe| std::path::Path::new(exe).is_file());
        if lives {
            return;
        }
    }
    set_class_value(SCHEME, None, "URL:MyRoom");
    set_class_value(SCHEME, Some("URL Protocol"), "");
    set_class_value(&format!(r"{SCHEME}\shell\open\command"), None, &format!("\"{}\" \"%1\"", exe.display()));
}

// ---- the loop ---------------------------------------------------------------

fn open_helper(app: &tauri::AppHandle, serial: u64) {
    if app.get_webview_window(HELPER).is_some() {
        return;
    }
    // A new address each time: the page must load, not come back from a cache.
    let Ok(url) = format!("{}/?plan={serial}#/reminders", crate::APP_URL).parse() else { return };
    let built = WebviewWindowBuilder::new(app, HELPER, WebviewUrl::External(url))
        .title("MyRoom reminders")
        .inner_size(480.0, 320.0)
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .additional_browser_args(&crate::browser_args())
        .build();
    if let Err(error) = built {
        log(&format!("reminders: the page that plans unseen would not open: {error}"));
    }
}

fn close_helper(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window(HELPER) {
        let _ = window.destroy();
    }
}

/// Start keeping time. `data_dir`: where data.json lives; `icon`: the app's icon as a file.
pub fn start(app: tauri::AppHandle, store: Arc<Store>, data_dir: PathBuf, icon: Option<PathBuf>) {
    let file = data_dir.join(FILE_NAME);
    let kept: Kept = fs::read_to_string(&file).ok().and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default();
    let on = store.setting(SETTING).is_some_and(|prefs| prefs_on(&prefs));
    if let Ok(mut running) = RUNNING.lock() {
        *running = Some(Running { reminders: Reminders { kept, ..Reminders::default() }, file, on });
    }
    thread::Builder::new()
        .name("reminders".into())
        .spawn(move || {
            register(icon);
            if on {
                log(&format!("reminders: on; Windows notifications: {}", windows_allows()));
            }
            let mut watch = Watch::default();
            let mut helper_serial = 0u64;
            let mut said_stale = false;
            loop {
                thread::sleep(TICK);
                let (now, today, rev) = (now_ms(), local_day(), store.rev());
                // Decided under the lock, done outside it: a window call may wait on the main thread.
                let (step, due) = {
                    let Ok(mut running) = RUNNING.lock() else { continue };
                    let Some(running) = running.as_mut() else { continue };
                    // Only a companion that answers the port hears from pages; riding on
                    // another one, there is no plan to keep and nobody to ask.
                    let on = running.on && store.is_serving();
                    let due = if on { running.reminders.due(now) } else { Vec::new() };
                    let stale = running.reminders.stale(rev, &today);
                    let step = watch.step(now, on, stale, running.reminders.plans, !due.is_empty());
                    if step.raise {
                        let ids: Vec<String> = due.iter().map(|entry| entry.id.clone()).collect();
                        running.reminders.raised(&ids, now);
                        save(running);
                    }
                    (step, due)
                };
                if step.close {
                    close_helper(&app);
                }
                if step.open {
                    helper_serial += 1;
                    if !said_stale {
                        // Once: after that it is routine.
                        log("reminders: no page of this PC planned after a change; planning unseen");
                        said_stale = true;
                    }
                    open_helper(&app, helper_serial);
                }
                if step.raise {
                    for entry in &due {
                        match raise(entry) {
                            // The id says which reminder it was — a day, a module — never its words.
                            Ok(()) => log(&format!("reminders: raised {}", entry.id)),
                            Err(error) => log(&format!("reminders: {} not raised: {error}", entry.id)),
                        }
                    }
                }
            }
        })
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(id: &str, at: i64, until: i64) -> Entry {
        Entry { id: id.into(), at, until, title: "Dentist".into(), body: "15:00".into(), path: "/simple/calendar".into() }
    }

    #[test]
    fn a_plan_is_checked_before_it_is_kept() {
        let plan = json!({ "rev": 7, "entries": [
            { "id": "morning:2026-11-17", "at": 1000, "until": 2000.0, "title": "Today", "body": "3 tasks\nDentist", "path": "/room/dashboard" },
        ]});
        let (rev, entries) = parse_plan(&plan).unwrap();
        assert_eq!(rev, 7);
        assert_eq!(entries, vec![Entry {
            id: "morning:2026-11-17".into(),
            at: 1000,
            until: 2000,
            title: "Today".into(),
            body: "3 tasks\nDentist".into(),
            path: "/room/dashboard".into(),
        }]);
        assert_eq!(parse_plan(&json!({ "rev": 1, "entries": [] })).unwrap().1, vec![]);

        let with = |change: Value| {
            let mut entry = plan["entries"][0].clone();
            for (key, value) in change.as_object().unwrap() {
                entry[key] = value.clone();
            }
            parse_plan(&json!({ "rev": 7, "entries": [entry] }))
        };
        assert!(parse_plan(&json!({ "entries": [] })).is_err(), "a plan names the revision it was made against");
        assert!(parse_plan(&json!({ "rev": 1 })).is_err());
        assert!(with(json!({ "path": "https://evil.example.com" })).is_err(), "a click only opens a route of the app");
        assert!(with(json!({ "path": "/simple/tasks?x=<script>" })).is_err());
        assert!(with(json!({ "path": "simple/tasks" })).is_err());
        assert!(with(json!({ "title": " " })).is_err());
        assert!(with(json!({ "id": "" })).is_err());
        assert!(with(json!({ "until": 999 })).is_err(), "it cannot end before it starts");
        assert!(with(json!({ "at": 1000.5 })).is_err());
        assert!(with(json!({ "at": "soon" })).is_err());
        assert!(with(json!({ "body": "x".repeat(MAX_BODY + 1) })).is_err());
        let twice = json!({ "rev": 7, "entries": [plan["entries"][0], plan["entries"][0]] });
        assert!(parse_plan(&twice).is_err(), "an id is raised once: it is there once");
        let many: Vec<Value> = (0..=MAX_ENTRIES).map(|index| json!({ "id": index.to_string(), "at": 1, "until": 2, "title": "t", "body": "", "path": "/" })).collect();
        assert!(parse_plan(&json!({ "rev": 1, "entries": many })).is_err());
    }

    #[test]
    fn what_is_due_is_raised_once_and_only_while_it_is_good() {
        let mut reminders = Reminders::default();
        reminders.take(1, vec![entry("morning", 1000, 5000), entry("dentist", 3000, 3500)], "2026-11-17");
        let ids = |reminders: &Reminders, now| reminders.due(now).into_iter().map(|entry| entry.id).collect::<Vec<_>>();
        assert!(ids(&reminders, 999).is_empty());
        assert_eq!(ids(&reminders, 1000), ["morning"]);
        assert_eq!(ids(&reminders, 3200), ["morning", "dentist"]);
        // Asleep through the dentist: on waking only the morning is still worth showing.
        assert_eq!(ids(&reminders, 4000), ["morning"]);
        assert!(ids(&reminders, 5001).is_empty());
        reminders.raised(&["morning".into()], 1000);
        assert_eq!(ids(&reminders, 3200), ["dentist"]);
        // The same plan made again raises nothing twice.
        reminders.take(2, vec![entry("morning", 1000, 5000), entry("dentist", 3000, 3500)], "2026-11-17");
        assert_eq!(ids(&reminders, 3200), ["dentist"]);
        // What was raised is remembered past its last moment, then forgotten.
        reminders.raised(&["dentist".into()], 3200);
        assert_eq!(reminders.kept.raised.len(), 2);
        reminders.raised(&[], 1000 + REMEMBER_MS);
        assert_eq!(reminders.kept.raised.keys().collect::<Vec<_>>(), ["dentist"]);
    }

    #[test]
    fn a_plan_is_out_of_date_once_the_data_or_the_day_has_moved() {
        let mut reminders = Reminders::default();
        assert!(reminders.stale(0, "2026-11-17"), "no plan yet");
        reminders.take(4, vec![], "2026-11-17");
        assert!(!reminders.stale(4, "2026-11-17"));
        assert!(reminders.stale(5, "2026-11-17"), "a write since");
        assert!(reminders.stale(4, "2026-11-18"), "a new day");
        // A plan read back from the file at start was made against no revision of this run.
        let kept = Kept { planned_day: "2026-11-17".into(), ..Kept::default() };
        assert!(Reminders { kept, ..Reminders::default() }.stale(4, "2026-11-17"));
    }

    #[test]
    fn a_fresh_plan_raises_at_once_and_needs_no_page() {
        let mut watch = Watch::default();
        assert_eq!(watch.step(0, true, false, 1, false), Step::default());
        assert_eq!(watch.step(5_000, true, false, 1, true), Step { raise: true, ..Step::default() });
        // Off: nothing is raised, whatever is due.
        assert_eq!(watch.step(10_000, false, true, 1, true), Step::default());
    }

    #[test]
    fn a_page_is_opened_unseen_only_when_none_plans_by_itself() {
        let mut watch = Watch::default();
        // Out of date: awake pages get their moment first.
        assert_eq!(watch.step(0, true, true, 1, false), Step::default());
        assert_eq!(watch.step(15_000, true, true, 1, false), Step::default());
        // One did: nothing was opened.
        assert_eq!(watch.step(20_000, true, false, 2, false), Step::default());
        // Out of date again, and nobody comes: opened at 20 s.
        assert_eq!(watch.step(100_000, true, true, 2, false), Step::default());
        assert_eq!(watch.step(120_000, true, true, 2, false), Step { open: true, ..Step::default() });
        assert_eq!(watch.step(125_000, true, true, 2, false), Step::default(), "it is given time");
        // Its plan arrives and is the data's: closed.
        assert_eq!(watch.step(130_000, true, false, 3, false), Step { close: true, ..Step::default() });
        assert_eq!(watch.step(135_000, true, false, 3, false), Step::default());
    }

    #[test]
    fn something_due_asks_sooner_and_is_raised_anyway_if_no_plan_comes() {
        let mut watch = Watch::default();
        assert_eq!(watch.step(0, true, true, 1, true), Step::default());
        assert_eq!(watch.step(5_000, true, true, 1, true), Step { open: true, ..Step::default() });
        // The page never answers: given up on at 40 s, and what is due is raised from the old plan at 45 s.
        assert_eq!(watch.step(40_000, true, true, 1, true), Step::default());
        assert_eq!(watch.step(45_000, true, true, 1, true), Step { close: true, raise: true, ..Step::default() });
        // Raised: nothing waits any more. The next page waits its turn — 30 s, then ever longer.
        assert_eq!(watch.step(50_000, true, true, 1, false), Step::default());
        assert_eq!(watch.step(75_000, true, true, 1, false), Step { open: true, ..Step::default() });
        assert_eq!(watch.step(115_000, true, true, 1, false), Step { close: true, ..Step::default() });
        assert_eq!(watch.step(200_000, true, true, 1, false), Step::default(), "two minutes after the second");
        assert_eq!(watch.step(235_000, true, true, 1, false), Step { open: true, ..Step::default() });
    }

    #[test]
    fn a_plan_that_is_already_out_of_date_closes_the_page_and_asks_again() {
        let mut watch = Watch::default();
        watch.step(0, true, true, 1, false);
        assert_eq!(watch.step(20_000, true, true, 1, false), Step { open: true, ..Step::default() });
        // It brought a plan, but the data moved while it read (a follower's read brought news).
        assert_eq!(watch.step(25_000, true, true, 2, false), Step { close: true, ..Step::default() });
        // Asked again at once; a second such round waits half a minute, so it cannot spin.
        assert_eq!(watch.step(30_000, true, true, 2, false), Step { open: true, ..Step::default() });
        assert_eq!(watch.step(35_000, true, true, 3, false), Step { close: true, ..Step::default() });
        assert_eq!(watch.step(40_000, true, true, 3, false), Step::default());
        assert_eq!(watch.step(65_000, true, true, 3, false), Step { open: true, ..Step::default() });
        // Fresh at last: everything starts over.
        assert_eq!(watch.step(70_000, true, false, 4, false), Step { close: true, ..Step::default() });
        assert_eq!(watch.rounds, 0);
    }

    #[test]
    fn a_toast_says_the_title_and_two_lines_and_opens_its_route() {
        let morning = Entry {
            id: "morning:2026-11-17".into(),
            at: 0,
            until: 0,
            title: "Today · Tue, Nov 17".into(),
            body: "3 tasks to do today, 1 overdue\nMum's birthday · Dentist 3:00 PM\n".into(),
            path: "/room/dashboard".into(),
        };
        assert_eq!(
            toast_xml(&morning),
            concat!(
                r#"<toast activationType="protocol" launch="myroom:open?path=/room/dashboard"><visual><binding template="ToastGeneric">"#,
                "<text>Today · Tue, Nov 17</text><text>3 tasks to do today, 1 overdue</text><text>Mum&apos;s birthday · Dentist 3:00 PM</text>",
                "</binding></visual></toast>"
            )
        );
        let odd = Entry { title: "R&D <sync> \"now\"\u{1}".into(), body: "a\nb\nc".into(), ..morning.clone() };
        let xml = toast_xml(&odd);
        assert!(xml.contains("<text>R&amp;D &lt;sync&gt; &quot;now&quot;</text><text>a</text><text>b · c</text>"), "{xml}");
        let bare = Entry { body: String::new(), ..morning };
        assert!(toast_xml(&bare).contains("<text>Today · Tue, Nov 17</text></binding>"));
    }

    #[test]
    fn a_link_opens_only_a_route_this_app_wrote() {
        assert_eq!(link_path(&link_to("/simple/calendar/event/3f2a-b1")).as_deref(), Some("/simple/calendar/event/3f2a-b1"));
        assert_eq!(link_path("MyRoom://open?path=/room/dashboard").as_deref(), Some("/room/dashboard"));
        assert_eq!(link_path("myroom:open?path=/").as_deref(), Some("/"));
        assert_eq!(link_path("--autostart"), None);
        assert_eq!(link_path("https://example.com/#/simple"), None);
        assert_eq!(link_path("myroom:open?path=simple"), None);
        assert_eq!(link_path("myroom:open?path=/simple/../x?y=1"), None);
        assert_eq!(link_path("myroom:open?path=/a\" onload=\"x"), None);
        assert_eq!(link_path("myroom:run?path=/simple"), None);
        assert!(is_route("/simple/tasks/task/0b8e_1.2~3"));
        assert!(!is_route(&format!("/{}", "a".repeat(MAX_PATH))));
    }

    #[test]
    fn a_registered_command_names_its_executable() {
        assert_eq!(command_exe(r#""C:\Program Files\MyRoom\myroom-desktop.exe" "%1""#), Some(r"C:\Program Files\MyRoom\myroom-desktop.exe"));
        assert_eq!(command_exe(r"C:\MyRoom\myroom-desktop.exe %1"), None);
        assert_eq!(command_exe(""), None);
    }
}
