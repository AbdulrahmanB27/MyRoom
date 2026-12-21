//! A tray-only desktop may have no page at all. Run the same planner code as the
//! UI in a short-lived, hidden WebView. The host owns the timer and the page's
//! lifetime. The page still enforces its device permissions and per-link checks.
use crate::server::Store;
use serde_json::{json, Value};
use std::{
    io::Read,
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tiny_http::{Header, Request, Response};

const HELPER: &str = "sync-helper";
const START_DELAY: Duration = Duration::from_secs(15);
const IDLE: Duration = Duration::from_secs(60);
const CLAIM_TIMEOUT: Duration = Duration::from_secs(45);
const RUN_TIMEOUT: Duration = Duration::from_secs(180);
const INTERVAL: Duration = Duration::from_secs(5 * 60);
const WATCH: Duration = Duration::from_secs(2);

struct Job {
    id: String,
    deadline: Instant,
    claimed: bool,
    completed: Option<bool>,
}

pub(crate) struct Schedule {
    next: Instant,
    job: Option<Job>,
    failures: u32,
}

#[derive(Debug, PartialEq)]
enum Step {
    Wait(Duration),
    Open(String),
    Close,
}

impl Schedule {
    pub(crate) fn new(now: Instant) -> Self {
        Self {
            next: now + START_DELAY,
            job: None,
            failures: 0,
        }
    }

    // No WebView or network call while idle. Check the vault only when due.
    fn tick(&mut self, now: Instant, ready: impl FnOnce() -> bool) -> Step {
        if let Some(job) = &self.job {
            if job.completed.is_none() && now < job.deadline {
                return Step::Wait(WATCH);
            }
            let success = job.completed == Some(true);
            self.job = None;
            self.defer(now, success);
            return Step::Close;
        }
        if now < self.next {
            return Step::Wait(self.next - now);
        }
        if !ready() {
            self.next = now + IDLE;
            self.failures = 0;
            return Step::Wait(IDLE);
        }
        let mut bytes = [0u8; 16];
        if getrandom::fill(&mut bytes).is_err() {
            self.defer(now, false);
            return Step::Wait(self.next - now);
        }
        let id = bytes.iter().map(|b| format!("{b:02x}")).collect::<String>();
        self.job = Some(Job {
            id: id.clone(),
            deadline: now + CLAIM_TIMEOUT,
            claimed: false,
            completed: None,
        });
        Step::Open(id)
    }

    fn defer(&mut self, now: Instant, success: bool) {
        self.failures = if success {
            0
        } else {
            (self.failures + 1).min(4)
        };
        self.next = now + INTERVAL * (1u32 << self.failures.saturating_sub(1)).min(6);
    }

    fn accept(&mut self, now: Instant, id: &str, completion: Option<bool>) -> bool {
        let Some(job) = &mut self.job else {
            return false;
        };
        if job.id != id
            || now >= job.deadline
            || job.completed.is_some()
            || job.claimed != completion.is_some()
        {
            return false;
        }
        if completion.is_some() {
            job.completed = completion;
        } else {
            job.claimed = true;
            job.deadline = now + RUN_TIMEOUT;
        }
        true
    }
}

fn command(request: &mut Request, store: &Store) -> (u16, Value) {
    if !crate::online::allowed(request, false) {
        return (
            403,
            json!({"error": "This helper is local to the desktop app."}),
        );
    }
    let claim = match request.url() {
        "/api/online/sync/claim" => true,
        "/api/online/sync/complete" => false,
        _ => return (404, json!({"error": "Unknown sync action."})),
    };
    let invalid = || (400, json!({"error": "Invalid sync job."}));
    let mut body = Vec::new();
    if request
        .as_reader()
        .take(513)
        .read_to_end(&mut body)
        .is_err()
        || body.len() > 512
    {
        return invalid();
    }
    let Ok(payload) = serde_json::from_slice::<Value>(&body) else {
        return invalid();
    };
    let Some(id) = payload.get("job").and_then(Value::as_str) else {
        return invalid();
    };
    let completion = if claim {
        None
    } else {
        let Some(ok) = payload.get("ok").and_then(Value::as_bool) else {
            return invalid();
        };
        Some(ok)
    };
    if (claim && !store.sync_ready())
        || !store
            .sync_jobs
            .lock()
            .is_ok_and(|mut jobs| jobs.accept(Instant::now(), id, completion))
    {
        return (409, json!({"error": "This sync job is no longer active."}));
    }
    (
        200,
        if claim {
            json!({"claimed":true})
        } else {
            json!({"ok":true})
        },
    )
}

pub(crate) fn serve(mut request: Request, store: &Store) {
    let (status, body) = command(&mut request, store);
    let response = Response::from_string(body.to_string())
        .with_status_code(status)
        .with_header(Header::from_bytes("Content-Type", "application/json; charset=utf-8").unwrap())
        .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
        .with_header(Header::from_bytes("Cross-Origin-Resource-Policy", "same-origin").unwrap());
    let _ = request.respond(response);
}

fn close(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window(HELPER) {
        let _ = window.destroy();
    }
}

fn open(app: &tauri::AppHandle, job: &str) -> bool {
    if app.get_webview_window(HELPER).is_some() {
        return false;
    }
    let Ok(url) = format!("{}/?sync={job}#/sync", crate::APP_URL).parse() else {
        return false;
    };
    WebviewWindowBuilder::new(app, HELPER, WebviewUrl::External(url))
        .title("MyRoom sync")
        .inner_size(480.0, 320.0)
        .visible(false)
        .focused(false)
        .skip_taskbar(true)
        .additional_browser_args(&crate::browser_args())
        .build()
        .is_ok()
}

pub(crate) fn start(app: tauri::AppHandle, store: Arc<Store>) {
    let result = thread::Builder::new()
        .name("planner-sync".into())
        .spawn(move || loop {
            let step = {
                let Ok(mut jobs) = store.sync_jobs.lock() else {
                    break;
                };
                jobs.tick(Instant::now(), || store.sync_ready())
            };
            // Window operations can wait for the main thread. Never hold a lock here.
            match step {
                Step::Wait(delay) => thread::sleep(delay),
                Step::Open(id) => {
                    if !open(&app, &id) {
                        crate::wallpaper::log("sync: could not open the background page");
                        if let Ok(mut jobs) = store.sync_jobs.lock() {
                            if let Some(job) = &mut jobs.job {
                                job.completed = Some(false);
                            }
                        }
                    }
                }
                Step::Close => close(&app),
            }
        });
    if result.is_err() {
        crate::wallpaper::log("sync: could not start the background scheduler");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn launch(schedule: &mut Schedule, now: Instant) -> String {
        let Step::Open(job) = schedule.tick(now, || true) else {
            panic!("expected a helper")
        };
        assert_eq!(job.len(), 32);
        assert!(job
            .bytes()
            .all(|c| c.is_ascii_digit() || matches!(c, b'a'..=b'f')));
        job
    }

    #[test]
    fn sleeps_while_idle_and_accepts_exactly_one_matching_claim_and_completion() {
        let mut now = Instant::now();
        let mut jobs = Schedule::new(now);
        assert_eq!(jobs.tick(now, || panic!()), Step::Wait(START_DELAY));
        now += START_DELAY;
        assert_eq!(jobs.tick(now, || false), Step::Wait(IDLE));
        now += IDLE;
        let id = launch(&mut jobs, now);
        assert!(!jobs.accept(now, &id, Some(true)));
        assert!(!jobs.accept(now, "another", None));
        assert!(jobs.accept(now, &id, None));
        assert!(!jobs.accept(now, &id, None));
        assert!(!jobs.accept(now, "another", Some(true)));
        assert_eq!(jobs.tick(now, || panic!()), Step::Wait(WATCH));
        assert!(jobs.accept(now, &id, Some(true)));
        assert!(!jobs.accept(now, &id, Some(true)));
        assert_eq!(jobs.tick(now, || panic!()), Step::Close);
        assert!(!jobs.accept(now, &id, None));
        assert_eq!(jobs.tick(now, || panic!()), Step::Wait(INTERVAL));
        let next = launch(&mut jobs, now + INTERVAL);
        assert_ne!(next, id);
        assert!(!jobs.accept(now + INTERVAL, &id, None));
    }

    #[test]
    fn expires_unclaimed_and_stuck_jobs_and_caps_retries_until_success() {
        let mut now = Instant::now();
        let mut jobs = Schedule::new(now);
        now += START_DELAY;
        let id = launch(&mut jobs, now);
        now += CLAIM_TIMEOUT;
        assert!(!jobs.accept(now, &id, None));
        assert_eq!(jobs.tick(now, || true), Step::Close);
        assert_eq!(jobs.tick(now, || true), Step::Wait(INTERVAL));
        now += INTERVAL;
        let id = launch(&mut jobs, now);
        assert!(jobs.accept(now, &id, None));
        now += RUN_TIMEOUT;
        assert!(!jobs.accept(now, &id, Some(true)));
        assert_eq!(jobs.tick(now, || true), Step::Close);
        for multiplier in [2, 4, 6, 6] {
            assert_eq!(jobs.tick(now, || true), Step::Wait(INTERVAL * multiplier));
            now += INTERVAL * multiplier;
            let id = launch(&mut jobs, now);
            assert!(jobs.accept(now, &id, None));
            assert!(jobs.accept(now, &id, Some(false)));
            assert_eq!(jobs.tick(now, || true), Step::Close);
        }
        now += 6 * INTERVAL;
        let id = launch(&mut jobs, now);
        assert!(jobs.accept(now, &id, None));
        assert!(jobs.accept(now, &id, Some(true)));
        assert_eq!(jobs.tick(now, || true), Step::Close);
        assert_eq!(jobs.tick(now, || true), Step::Wait(INTERVAL));
    }
}
