//! MyRoom keeps itself up to date: it looks for a newer release on GitHub
//! a few minutes after it starts and every few hours from then on, fetches
//! that release's installer, makes sure it is the file GitHub says it is
//! (its size and SHA-256), and runs it unseen at a quiet moment — nobody
//! at the PC for a while, no MyRoom window open — which takes a few
//! seconds and leaves MyRoom running again. Settings → App shows where it
//! stands, can ask for it now, and can leave the installing to a click
//! (`GET` and `POST /api/updates`, for this PC's own pages only: server.rs).
//!
//! The fetching is Windows' own curl: https without another library in
//! the app, and nothing about this PC or its owner sent. To that, GitHub
//! answers "not found" where the repository is private; it is asked again
//! through GitHub's own command-line tool then, `gh`, when it is on this
//! PC and signed in to an account that can see it. The sign-in stays
//! `gh`'s: the app never asks for it, and never sees it.

use std::{
    fs,
    io::{self, Read},
    mem,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Output, Stdio},
    sync::{Arc, Condvar, Mutex},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};
use windows_sys::Win32::{
    System::SystemInformation::GetTickCount,
    UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
};

use crate::{server::Store, wallpaper::log};

const LATEST: &str = "https://api.github.com/repos/AbdulrahmanB27/MyRoom/releases/latest";
/// The repository, as `gh` is told it.
const REPOSITORY: &str = "github.com/AbdulrahmanB27/MyRoom";
/// The only place an installer is taken from.
const DOWNLOADS: &str = "https://github.com/AbdulrahmanB27/MyRoom/releases/download/";
const INSTALLER: &str = "MyRoom-setup.exe";
/// An installer is some 35 MB; nothing near this is one.
const LARGEST: u64 = 300 * 1024 * 1024;
/// companion.json key: install by itself (on unless turned off).
const SETTING: &str = "updatesInstall";
/// companion.json key: the version last installed, or tried. One that did
/// not take is left to a click, rather than tried again all day.
const TRIED: &str = "updatesTried";
/// The first look comes once the PC has settled after signing in.
const FIRST_LOOK: Duration = Duration::from_secs(180);
const LOOK_EVERY: Duration = Duration::from_secs(6 * 3600);
/// How often to see whether the moment is quiet, once there is one to install.
const QUIET_CHECK: Duration = Duration::from_secs(60);
/// Nobody has touched the PC for this long.
const QUIET: Duration = Duration::from_secs(300);
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// How long GitHub has to say what is out, and to hand it over.
const ANSWER_WITHIN: Duration = Duration::from_secs(60);
const FETCH_WITHIN: Duration = Duration::from_secs(1800);

/// A release that can be installed.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Release {
    tag: String,
    version: String,
    url: String,
    size: u64,
    sha256: String,
}

/// Whom GitHub shows the releases to.
#[derive(Clone, Debug)]
enum Seen {
    ByAnyone,
    /// By the account signed in to this `gh`.
    Through(PathBuf),
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
enum Phase {
    #[default]
    Idle,
    Checking,
    Downloading,
    /// Its installer is here.
    Ready,
    Installing,
}

/// Why the last look came to nothing.
#[derive(Clone, Debug, PartialEq, Eq)]
enum Problem {
    /// GitHub shows the releases to nobody signed out, and there is no `gh` here to ask with.
    Private,
    /// There is, but no account is signed in to it.
    SignedOut,
    /// The account signed in to it is not shown them either.
    NoAccess,
    /// GitHub could not be reached.
    Offline,
    Other(String),
}

#[derive(Default)]
struct Updates {
    phase: Phase,
    ready: Option<(Release, PathBuf)>,
    checked_at: Option<u64>,
    problem: Option<Problem>,
    /// Asked for from Settings.
    check_now: bool,
    install_now: bool,
}

static UPDATES: Mutex<Updates> = Mutex::new(Updates {
    phase: Phase::Idle,
    ready: None,
    checked_at: None,
    problem: None,
    check_now: false,
    install_now: false,
});
static ASKED: Condvar = Condvar::new();

fn note(change: impl FnOnce(&mut Updates)) {
    if let Ok(mut updates) = UPDATES.lock() {
        change(&mut updates);
    }
}

/// Look for updates from now on. A copy run out of the build directory
/// looks only when asked, and installs nothing.
pub fn start(app: AppHandle, store: Arc<Store>, development: bool) {
    let version = app.package_info().version.to_string();
    let _ = thread::Builder::new().name("updates".into()).spawn(move || {
        let mut look_at = Instant::now() + FIRST_LOOK;
        loop {
            let (check, install, ready) = {
                let Ok(mut updates) = UPDATES.lock() else { return };
                if !updates.check_now && !updates.install_now {
                    let wait = if updates.ready.is_some() {
                        QUIET_CHECK
                    } else {
                        look_at.saturating_duration_since(Instant::now()).max(Duration::from_secs(1))
                    };
                    updates = match ASKED.wait_timeout(updates, wait) {
                        Ok((updates, _)) => updates,
                        Err(_) => return,
                    };
                }
                let due = Instant::now() >= look_at;
                if due {
                    look_at = Instant::now() + LOOK_EVERY;
                }
                let due = due && !development;
                (mem::take(&mut updates.check_now) || due, mem::take(&mut updates.install_now), updates.ready.clone())
            };
            if check {
                look_at = Instant::now() + LOOK_EVERY;
                look(&version);
            }
            if let Some((release, file)) = ready {
                let by_itself = !development && installs_by_itself(&store) && !tried(&store, &release) && quiet(&app);
                if install || by_itself {
                    install_release(&app, &store, &release, &file, development);
                }
            }
        }
    });
}

// ---- Settings ---------------------------------------------------------------

fn tried(store: &Store, release: &Release) -> bool {
    store.setting(TRIED).is_some_and(|version| version == release.version.as_str())
}

fn installs_by_itself(store: &Store) -> bool {
    store.setting(SETTING).and_then(|value| value.as_bool()).unwrap_or(true)
}

/// `GET /api/updates`: where it stands.
pub fn state(store: &Store) -> Value {
    let mut answer = json!({ "supported": true, "version": env!("CARGO_PKG_VERSION"), "auto": installs_by_itself(store) });
    if let Ok(updates) = UPDATES.lock() {
        answer["phase"] = json!(match updates.phase {
            Phase::Idle => "idle",
            Phase::Checking => "checking",
            Phase::Downloading => "downloading",
            Phase::Ready => "ready",
            Phase::Installing => "installing",
        });
        answer["ready"] = json!(updates.ready.as_ref().map(|(release, _)| &release.version));
        answer["failed"] = json!(updates.ready.as_ref().is_some_and(|(release, _)| tried(store, release)));
        answer["checkedAt"] = json!(updates.checked_at);
        answer["problem"] = match &updates.problem {
            None => Value::Null,
            Some(Problem::Private) => json!("private"),
            Some(Problem::SignedOut) => json!("signed-out"),
            Some(Problem::NoAccess) => json!("no-access"),
            Some(Problem::Offline) => json!("offline"),
            Some(Problem::Other(what)) => json!(what),
        };
    }
    answer
}

/// `POST /api/updates` `{ auto? , check?, install? }`.
pub fn ask(store: &Store, body: Option<&Value>) -> Result<Value, String> {
    let body = body.ok_or("nothing to do")?;
    if let Some(auto) = body.get("auto") {
        store.set_setting(SETTING, json!(auto.as_bool().ok_or("auto is true or false")?));
    }
    let wants = |what: &str| body.get(what).and_then(Value::as_bool) == Some(true);
    note(|updates| {
        if wants("check") && updates.phase == Phase::Idle {
            updates.check_now = true;
            updates.phase = Phase::Checking;
        }
        updates.install_now |= wants("install") && updates.ready.is_some();
    });
    ASKED.notify_all();
    Ok(state(store))
}

// ---- looking ----------------------------------------------------------------

fn look(version: &str) {
    note(|updates| {
        updates.phase = Phase::Checking;
        updates.problem = None;
    });
    let found = latest().and_then(|(release, seen)| match release {
        Some(release) if newer(&release.version, version) => {
            note(|updates| updates.phase = Phase::Downloading);
            log(&format!("updates: {} is out, fetching it", release.version));
            download(&release, &seen).map(|file| Some((release, file)))
        }
        _ => Ok(None),
    });
    note(|updates| {
        updates.checked_at = SystemTime::now().duration_since(UNIX_EPOCH).ok().map(|since| since.as_millis() as u64);
        match found {
            Ok(found) => {
                updates.phase = if found.is_some() { Phase::Ready } else { Phase::Idle };
                if let Some((release, _)) = &found {
                    log(&format!("updates: {} is ready to install", release.version));
                }
                updates.ready = found;
            }
            Err(problem) => {
                log(&format!("updates: {problem:?}"));
                // One fetched before is still good.
                updates.phase = if updates.ready.is_some() { Phase::Ready } else { Phase::Idle };
                updates.problem = Some(problem);
            }
        }
    });
}

fn curl() -> Command {
    let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
    let mut command = Command::new(Path::new(&windows).join("System32").join("curl.exe"));
    command.creation_flags(CREATE_NO_WINDOW);
    command.args(["--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https"]);
    command.args(["--user-agent", "MyRoom", "--connect-timeout", "20"]);
    command
}

/// GitHub's own command-line tool, where its installer puts it or on the PATH.
fn gh() -> Option<PathBuf> {
    let usual = std::env::var_os("ProgramFiles").map(|programs| Path::new(&programs).join("GitHub CLI"));
    let path = std::env::var_os("PATH").unwrap_or_default();
    usual
        .into_iter()
        .chain(std::env::split_paths(&path).filter(|dir| dir.is_absolute()))
        .map(|dir| dir.join("gh.exe"))
        .find(|exe| exe.is_file())
}

/// Ask through `gh`, as the account signed in to it.
fn signed_in(gh: &Path, args: &[&str], within: Duration) -> Result<Output, Problem> {
    let mut command = Command::new(gh);
    command.creation_flags(CREATE_NO_WINDOW);
    command.env("GH_PROMPT_DISABLED", "1").env("GH_NO_UPDATE_NOTIFIER", "1").args(args);
    let answer = run(command, within).map_err(|error| Problem::Other(format!("gh would not start: {error}")))?;
    if answer.status.success() {
        Ok(answer)
    } else {
        Err(refusal(answer.status.code(), &String::from_utf8_lossy(&answer.stderr)))
    }
}

/// Run to its end, or be stopped after `within`: one that hung would be
/// the last look this app ever took.
fn run(mut command: Command, within: Duration) -> io::Result<Output> {
    let mut child = command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn()?;
    fn all_of(pipe: Option<impl Read + Send + 'static>) -> thread::JoinHandle<Vec<u8>> {
        thread::spawn(move || {
            let mut said = Vec::new();
            if let Some(mut pipe) = pipe {
                let _ = pipe.read_to_end(&mut said);
            }
            said
        })
    }
    let (stdout, stderr) = (all_of(child.stdout.take()), all_of(child.stderr.take()));
    let end = Instant::now() + within;
    let status = loop {
        if let Some(status) = child.try_wait()? {
            break status;
        }
        if Instant::now() >= end {
            let _ = child.kill();
            break child.wait()?;
        }
        thread::sleep(Duration::from_millis(50));
    };
    Ok(Output { status, stdout: stdout.join().unwrap_or_default(), stderr: stderr.join().unwrap_or_default() })
}

/// What `gh` meant by failing.
fn refusal(code: Option<i32>, said: &str) -> Problem {
    const UNREACHED: [&str; 5] = ["error connecting to", "dial tcp", "proxyconnect", "timeout", "TLS handshake"];
    if code == Some(4) || said.contains("HTTP 401") {
        Problem::SignedOut
    } else if said.contains("HTTP 404") || said.contains("HTTP 403") {
        Problem::NoAccess
    } else if said.trim().is_empty() || UNREACHED.iter().any(|sign| said.contains(sign)) {
        Problem::Offline
    } else {
        Problem::Other(said.trim().lines().next().unwrap_or_default().chars().take(160).collect())
    }
}

/// The newest release, when it has an installer this can check, and who
/// may fetch it.
fn latest() -> Result<(Option<Release>, Seen), Problem> {
    let answer = curl()
        .args(["--max-time", &ANSWER_WITHIN.as_secs().to_string(), "--max-filesize", "4194304"])
        .args(["--write-out", "\n%{http_code}", "--header", "Accept: application/vnd.github+json", LATEST])
        .output()
        .map_err(|error| Problem::Other(format!("curl would not start: {error}")))?;
    if !answer.status.success() {
        return Err(Problem::Offline);
    }
    let said = String::from_utf8_lossy(&answer.stdout);
    let (body, status) = said.rsplit_once('\n').unwrap_or((&said, ""));
    match status.trim() {
        "200" => Ok((release_in(body), Seen::ByAnyone)),
        // Nobody signed out is shown it.
        "404" => {
            let gh = gh().ok_or(Problem::Private)?;
            let answer = signed_in(&gh, &["api", "--hostname", "github.com", LATEST], ANSWER_WITHIN)?;
            Ok((release_in(&String::from_utf8_lossy(&answer.stdout)), Seen::Through(gh)))
        }
        status => Err(Problem::Other(format!("GitHub answered {status}"))),
    }
}

/// The installable release in GitHub's answer. Without a checksum to hold
/// the download to, or from anywhere else, it is none.
fn release_in(body: &str) -> Option<Release> {
    let release: Value = serde_json::from_str(body).ok()?;
    if release["draft"] == true || release["prerelease"] == true {
        return None;
    }
    let tag = release["tag_name"].as_str()?.to_string();
    let version = tag.trim_start_matches('v').to_string();
    numbers(&version)?;
    let asset = release["assets"].as_array()?.iter().find(|asset| asset["name"] == INSTALLER)?;
    let url = asset["browser_download_url"].as_str()?.to_string();
    let size = asset["size"].as_u64().filter(|size| (1..=LARGEST).contains(size))?;
    let sha256 = asset["digest"].as_str()?.strip_prefix("sha256:")?.to_ascii_lowercase();
    let whole = sha256.len() == 64 && sha256.bytes().all(|byte| byte.is_ascii_hexdigit());
    (url.starts_with(DOWNLOADS) && whole).then_some(Release { tag, version, url, size, sha256 })
}

/// `0.1.21` as numbers, to compare.
fn numbers(version: &str) -> Option<[u64; 3]> {
    let mut parts = version.split('.').map(|part| part.parse::<u64>().ok());
    let numbers = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(numbers)
}

fn newer(version: &str, than: &str) -> bool {
    matches!((numbers(version), numbers(than)), (Some(version), Some(than)) if version > than)
}

fn download(release: &Release, seen: &Seen) -> Result<PathBuf, Problem> {
    let other = |what: &str, error: io::Error| Problem::Other(format!("{what}: {error}"));
    let dir = std::env::temp_dir().join("myroom-update");
    let file = dir.join(format!("MyRoom-{}-setup.exe", release.version));
    if is_the_file(release, &file) {
        return Ok(file);
    }
    // Earlier ones are of no more use.
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).map_err(|error| other("no room for the update", error))?;
    let part = file.with_extension("part");
    let fetched = match seen {
        Seen::ByAnyone => curl()
            .args(["--fail", "--max-time", &FETCH_WITHIN.as_secs().to_string()])
            .args(["--max-filesize", &release.size.to_string(), "--output"])
            .arg(&part)
            .arg(&release.url)
            .output()
            .map_err(|error| other("curl would not start", error))
            .and_then(|answer| answer.status.success().then_some(()).ok_or(Problem::Offline)),
        Seen::Through(gh) => {
            let to = part.to_string_lossy();
            let fetch = ["release", "download", &release.tag, "--repo", REPOSITORY, "--pattern", INSTALLER, "--clobber", "--output", &to];
            signed_in(gh, &fetch, FETCH_WITHIN).map(|_| ())
        }
    };
    if let Err(problem) = fetched {
        let _ = fs::remove_file(&part);
        return Err(problem);
    }
    if !is_the_file(release, &part) {
        let _ = fs::remove_file(&part);
        return Err(Problem::Other("the download was not the file GitHub described".into()));
    }
    fs::rename(&part, &file).map_err(|error| other("the download could not be kept", error))?;
    Ok(file)
}

/// Whether `file` is this release's installer, byte for byte.
fn is_the_file(release: &Release, file: &Path) -> bool {
    fs::read(file).is_ok_and(|bytes| {
        let sum: String = Sha256::digest(&bytes).iter().map(|byte| format!("{byte:02x}")).collect();
        bytes.len() as u64 == release.size && sum == release.sha256
    })
}

// ---- installing -------------------------------------------------------------

/// Nobody at the PC, and nothing of MyRoom's open in front of them.
fn quiet(app: &AppHandle) -> bool {
    let open = app.webview_windows().into_iter().any(|(label, window)| {
        !label.starts_with("wallpaper") && window.is_visible().unwrap_or(false)
    });
    let mut last = LASTINPUTINFO { cbSize: mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    let idle = unsafe {
        if GetLastInputInfo(&mut last) == 0 {
            return false;
        }
        GetTickCount().wrapping_sub(last.dwTime)
    };
    !open && Duration::from_millis(idle.into()) >= QUIET
}

fn install_release(app: &AppHandle, store: &Store, release: &Release, file: &Path, development: bool) {
    // Looked at again just before it runs: it has been lying about.
    if development || !is_the_file(release, file) {
        let why = if development { "this is a development build" } else { "the installer is not what was fetched" };
        log(&format!("updates: not installing {}: {why}", release.version));
        return note(|updates| {
            updates.phase = Phase::Idle;
            updates.ready = None;
            updates.problem = Some(Problem::Other(why.into()));
        });
    }
    let Ok(exe) = std::env::current_exe() else { return };
    note(|updates| updates.phase = Phase::Installing);
    store.set_setting(TRIED, json!(release.version));
    store.flush();
    let started = Command::new("cmd").creation_flags(CREATE_NO_WINDOW).raw_arg(install_line(file, &exe)).spawn();
    match started {
        Ok(_) => {
            log(&format!("updates: installing {}", release.version));
            app.exit(0);
        }
        Err(error) => {
            log(&format!("updates: the installer would not start: {error}"));
            note(|updates| {
                updates.phase = Phase::Ready;
                updates.problem = Some(Problem::Other("the installer would not start".into()));
            });
        }
    }
}

/// What `cmd` is asked: run the installer to its end, showing nothing and
/// asking nothing (the 3D rooms as they were chosen last: windows/hooks.nsh),
/// then start MyRoom as Windows does at sign-in — whatever became of the
/// installing, so a failed one never leaves the PC without its room.
fn install_line(installer: &Path, exe: &Path) -> String {
    format!(
        r#"/d /s /c ""{}" /S /UPDATE & start "" "{}" {}""#,
        installer.display(),
        exe.display(),
        crate::QUIET_START
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(change: impl FnOnce(&mut Value)) -> String {
        let mut release = json!({
            "tag_name": "v0.1.21",
            "draft": false,
            "prerelease": false,
            "assets": [
                { "name": "myroom-extension.zip", "browser_download_url": "x", "size": 1, "digest": null },
                {
                    "name": "MyRoom-setup.exe",
                    "browser_download_url": format!("{DOWNLOADS}v0.1.21/MyRoom-setup.exe"),
                    "size": 5,
                    "digest": "sha256:2CF24DBA5FB0A30E26E83B2AC5B9E29E1B161E5C1FA7425E73043362938B9824",
                },
            ],
        });
        change(&mut release);
        release.to_string()
    }

    #[test]
    fn a_release_is_its_installer() {
        let release = release_in(&answer(|_| {})).unwrap();
        assert_eq!((release.tag.as_str(), release.version.as_str()), ("v0.1.21", "0.1.21"));
        assert_eq!(release.size, 5);
        assert!(release.sha256.starts_with("2cf24dba"));
    }

    #[test]
    fn what_cannot_be_checked_is_not_installed() {
        assert_eq!(release_in("not json"), None);
        assert_eq!(release_in(&answer(|release| release["prerelease"] = json!(true))), None);
        assert_eq!(release_in(&answer(|release| release["tag_name"] = json!("nightly"))), None);
        // No checksum, or one that is not whole.
        assert_eq!(release_in(&answer(|release| release["assets"][1]["digest"] = Value::Null)), None);
        assert_eq!(release_in(&answer(|release| release["assets"][1]["digest"] = json!("sha256:2cf24d"))), None);
        // From somewhere else.
        let elsewhere = json!("https://example.com/MyRoom-setup.exe");
        assert_eq!(release_in(&answer(|release| release["assets"][1]["browser_download_url"] = elsewhere)), None);
        assert_eq!(release_in(&answer(|release| release["assets"][1]["size"] = json!(LARGEST + 1))), None);
    }

    #[test]
    fn gh_failing_is_understood() {
        // As gh 2.105 says it.
        let first_time = "To get started with GitHub CLI, please run:  gh auth login";
        assert_eq!(refusal(Some(4), first_time), Problem::SignedOut);
        assert_eq!(refusal(Some(1), "gh: Bad credentials (HTTP 401)"), Problem::SignedOut);
        assert_eq!(refusal(Some(1), "gh: Not Found (HTTP 404)"), Problem::NoAccess);
        let cut_off = "Post \"https://api.github.com/graphql\": dial tcp 127.0.0.1:9: connectex: No connection could be made";
        assert_eq!(refusal(Some(1), cut_off), Problem::Offline);
        // Stopped for taking too long, it says nothing.
        assert_eq!(refusal(Some(1), ""), Problem::Offline);
        assert_eq!(refusal(Some(1), "no assets match the file pattern\nmore"), Problem::Other("no assets match the file pattern".into()));
    }

    #[test]
    fn one_that_hangs_is_stopped() {
        let cmd = |line: &str| {
            let mut command = Command::new("cmd");
            command.creation_flags(CREATE_NO_WINDOW).args(["/d", "/c", line]);
            command
        };
        let answer = run(cmd("echo out& echo err>&2& exit 3"), Duration::from_secs(20)).unwrap();
        assert_eq!(answer.status.code(), Some(3));
        assert_eq!(String::from_utf8_lossy(&answer.stdout).trim(), "out");
        assert_eq!(String::from_utf8_lossy(&answer.stderr).trim(), "err");
        let mut slow = Command::new("ping");
        slow.creation_flags(CREATE_NO_WINDOW).args(["-n", "30", "127.0.0.1"]);
        let started = Instant::now();
        assert!(!run(slow, Duration::from_millis(400)).unwrap().status.success());
        assert!(started.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn versions_are_compared_by_number() {
        assert!(newer("0.1.21", "0.1.20"));
        assert!(newer("0.1.100", "0.1.20"));
        assert!(newer("0.2.0", "0.1.99"));
        assert!(!newer("0.1.20", "0.1.20"));
        assert!(!newer("0.1.9", "0.1.20"));
        assert!(!newer("0.1", "0.1.20"));
    }

    #[test]
    fn a_download_is_held_to_its_checksum() {
        let file = std::env::temp_dir().join(format!("myroom-update-test-{}", std::process::id()));
        let release = release_in(&answer(|_| {})).unwrap();
        fs::write(&file, "hello").unwrap();
        assert!(is_the_file(&release, &file));
        fs::write(&file, "hellp").unwrap();
        assert!(!is_the_file(&release, &file));
        fs::remove_file(&file).unwrap();
        assert!(!is_the_file(&release, &file));
    }

    #[test]
    fn the_installer_is_followed_by_myroom_whatever_becomes_of_it() {
        // Really through cmd: two of its own commands stand in, at paths with spaces in them.
        let dir = std::env::temp_dir().join(format!("myroom update test {}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let (setup, app) = (dir.join("set up.cmd"), dir.join("my room.cmd"));
        fs::write(&setup, "@echo %* > \"%~dp0setup.txt\"\r\n@exit /b 3\r\n").unwrap();
        fs::write(&app, "@echo %* > \"%~dp0app.txt\"\r\n@exit\r\n").unwrap();
        // (A batch file takes its caller with it unless it is called.)
        let line = install_line(&setup, &app).replacen("/c \"", "/c \"call ", 1);
        Command::new("cmd").creation_flags(CREATE_NO_WINDOW).raw_arg(line).status().unwrap();
        let mut said = None;
        // (A busy PC can take most of a minute to open the second one.)
        for _ in 0..600 {
            said = fs::read_to_string(dir.join("app.txt")).ok().filter(|text| !text.is_empty());
            if said.is_some() {
                break;
            }
            thread::sleep(Duration::from_millis(100));
        }
        assert_eq!(fs::read_to_string(dir.join("setup.txt")).unwrap().trim(), "/S /UPDATE");
        assert_eq!(said.unwrap().trim(), "--autostart");
        let _ = fs::remove_dir_all(&dir);
    }
}
