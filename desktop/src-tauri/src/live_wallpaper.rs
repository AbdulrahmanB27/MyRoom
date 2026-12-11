//! Local, isolated host for the Chaos Tracker live wallpaper package.
//! The packaged page has its own origin and never runs in the MyRoom API origin.
use serde::Serialize;
use std::{
    collections::HashMap,
    fs,
    hash::{DefaultHasher, Hash, Hasher},
    io::{self, Cursor, Read, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, OnceLock},
    thread,
};
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};
use zip::ZipArchive;

const ORIGIN: &str = "http://127.0.0.1:13181";
const ENTRY_URL: &str = "http://127.0.0.1:13181/index.html";
const MAX_ZIP: usize = 32 * 1024 * 1024;
const MAX_TOTAL: u64 = 96 * 1024 * 1024;
const MAX_MEMBER: u64 = 24 * 1024 * 1024;
const MAX_MEMBERS: usize = 512;
const BRIDGE_PATH: &str = "__myroom/bridge.js";
const BRIDGE: &str = r#"(() => {
  const parentOrigin = (() => {
    try { return new URL(document.referrer).origin; } catch { return ''; }
  })();
  if (parent === window || !['http://127.0.0.1:13180', 'http://localhost:13180'].includes(parentOrigin)) return;
  const editable = 'textarea, [contenteditable]:not([contenteditable="false"]), input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="url"], input[type="tel"]';
  const control = 'button, label, select, input, textarea, a[href], dialog, [role="button"], [contenteditable], [data-myroom-interactive]';
  function under(target) {
    if (!(target instanceof Element) || target.closest('[data-myroom-desktop]')) return 'desktop';
    const field = target.closest(editable);
    if (field && !field.disabled && !field.readOnly) return 'text';
    return target.closest(control) ? 'room' : 'desktop';
  }
  let last = '';
  function send(phase, what) {
    if (phase === 'over' && last === what) return;
    last = what;
    parent.postMessage({ type: 'myroom-live-wallpaper-pointer', phase, what }, parentOrigin);
  }
  addEventListener('pointermove', event => send('over', under(event.target)), {capture:true, passive:true});
  addEventListener('pointerdown', event => send('down', under(event.target)), {capture:true, passive:true});
  document.documentElement.addEventListener('pointerleave', () => send('over', 'desktop'));
  function ready() {
    const notify = () => parent.postMessage({type: 'myroom-live-wallpaper-ready'}, parentOrigin);
    const root = document.getElementById('root');
    if (!root || root.firstElementChild) { notify(); return; }
    const observer = new MutationObserver(() => {
      if (!root.firstElementChild) return;
      observer.disconnect();
      notify();
    });
    observer.observe(root, {childList:true});
  }
  if (document.readyState === 'complete') ready();
  else addEventListener('load', ready, {once:true});
})();"#;

#[derive(Debug, PartialEq, Eq, Serialize, serde::Deserialize)]
#[serde(deny_unknown_fields)]
struct Manifest {
    version: u16,
    id: String,
    name: String,
    entry: String,
}

struct Package {
    manifest: Manifest,
    archive: Vec<u8>,
    revision: String,
    assets: HashMap<String, Arc<[u8]>>,
}

#[derive(Default)]
struct State {
    package: Option<Package>,
    enabled: bool,
}

#[derive(Serialize)]
struct Status<'a> {
    wallpaper: Option<&'a Manifest>,
    enabled: bool,
    src: &'static str,
    revision: &'a str,
}

struct LiveWallpaper {
    path: PathBuf,
    state: Mutex<State>,
}

static LIVE_WALLPAPER: OnceLock<Arc<LiveWallpaper>> = OnceLock::new();

pub fn start(data_dir: &Path) {
    let server = match Server::http("127.0.0.1:13181") {
        Ok(server) => server,
        Err(error) => {
            eprintln!("[live wallpaper] could not reserve port 13181: {error}");
            return;
        }
    };
    let path = data_dir.join("live-wallpaper.bin");
    let state = match load(&path) {
        Ok(state) => state,
        Err(error) => {
            eprintln!("[live wallpaper] existing archive could not be read: {error}");
            State::default()
        }
    };
    let live = Arc::new(LiveWallpaper {
        path,
        state: Mutex::new(state),
    });
    if LIVE_WALLPAPER.set(live.clone()).is_err() {
        return;
    }
    thread::spawn(move || {
        for request in server.incoming_requests() {
            live.serve_asset(request);
        }
    });
}

pub fn serve_api(mut request: Request) {
    let Some(live) = LIVE_WALLPAPER.get() else {
        return json_error(
            request,
            503,
            "The local live wallpaper host is unavailable.",
        );
    };
    if request.method() == &Method::Get {
        return live.respond_status(request, 200);
    }
    if header(&request, "x-myroom-live-wallpaper") != Some("1") {
        return json_error(
            request,
            403,
            "Live wallpapers can only be installed from MyRoom.",
        );
    }
    let result = match request.method() {
        &Method::Post if content_type(&request) == "application/zip" => {
            match read_body(&mut request, MAX_ZIP).and_then(parse_package) {
                Ok(package) => live.install(package),
                Err(error) => return json_error(request, 400, &error),
            }
        }
        &Method::Put if content_type(&request) == "application/json" => {
            let enabled = read_body(&mut request, 128)
                .ok()
                .and_then(|bytes| serde_json::from_slice::<serde_json::Value>(&bytes).ok())
                .and_then(|value| value.get("enabled").and_then(serde_json::Value::as_bool));
            match enabled {
                Some(enabled) => live.set_enabled(enabled),
                None => {
                    return json_error(request, 400, "Specify whether to use the live wallpaper.")
                }
            }
        }
        _ => return json_error(request, 405, "This request is not supported."),
    };
    match result {
        Ok(()) => live.respond_status(request, 200),
        Err(error) => {
            eprintln!("[live wallpaper] state could not be saved: {error}");
            json_error(
                request,
                409,
                "The wallpaper could not be saved on this device.",
            )
        }
    }
}

impl LiveWallpaper {
    fn respond_status(&self, request: Request, code: u16) {
        let state = self.state.lock().unwrap();
        let status = Status {
            wallpaper: state.package.as_ref().map(|package| &package.manifest),
            enabled: state.enabled,
            src: ENTRY_URL,
            revision: state
                .package
                .as_ref()
                .map_or("", |package| package.revision.as_str()),
        };
        json(request, code, &status);
    }

    fn install(&self, package: Package) -> io::Result<()> {
        let mut state = self.state.lock().unwrap();
        save(&self.path, &package.archive, true)?;
        *state = State {
            package: Some(package),
            enabled: true,
        };
        Ok(())
    }

    fn set_enabled(&self, enabled: bool) -> io::Result<()> {
        let mut state = self.state.lock().unwrap();
        if state.enabled == enabled {
            return Ok(());
        }
        let package = state
            .package
            .as_ref()
            .ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, "No saved wallpaper"))?;
        save(&self.path, &package.archive, enabled)?;
        state.enabled = enabled;
        Ok(())
    }

    fn serve_asset(&self, request: Request) {
        if header(&request, "host") != ORIGIN.strip_prefix("http://") {
            return json_error(request, 403, "Unexpected wallpaper host.");
        }
        if request.method() != &Method::Get && request.method() != &Method::Head {
            return json_error(request, 405, "This request is not supported.");
        }

        let path = request
            .url()
            .split('?')
            .next()
            .unwrap_or_default()
            .trim_start_matches('/');
        let name = if path.is_empty() { "index.html" } else { path };
        let body = if name == BRIDGE_PATH {
            Some(Arc::<[u8]>::from(BRIDGE.as_bytes()))
        } else {
            let state = self.state.lock().unwrap();
            state
                .package
                .as_ref()
                .and_then(|package| package.assets.get(name).cloned())
        };
        let Some(body) = body else {
            return json_error(request, 404, "Wallpaper file not found.");
        };
        let length = body.len();
        let response = Response::new(StatusCode(200), Vec::new(), Cursor::new(body), Some(length), None)
            .with_header(make_header("Content-Type", mime(name).unwrap_or("application/octet-stream")))
            .with_header(make_header("Cache-Control", "no-store"))
            .with_header(make_header("X-Content-Type-Options", "nosniff"))
            .with_header(make_header("Referrer-Policy", "same-origin"))
            .with_header(make_header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), display-capture=()"))
            .with_header(make_header(
                "Content-Security-Policy",
                "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; worker-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors http://127.0.0.1:13180 http://localhost:13180",
            ));
        let _ = request.respond(response);
    }
}

fn load(path: &Path) -> Result<State, String> {
    let mut file = match fs::File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(State::default()),
        Err(error) => return Err(error.to_string()),
    };
    let mut flag = [0];
    file.read_exact(&mut flag)
        .map_err(|error| error.to_string())?;
    if flag[0] > 1 {
        return Err("Invalid saved wallpaper state.".into());
    }
    let package = read_limited(file, MAX_ZIP).and_then(parse_package)?;
    Ok(State {
        package: Some(package),
        enabled: flag[0] == 1,
    })
}

// One local file keeps the package and its enabled flag committed together.
fn save(path: &Path, archive: &[u8], enabled: bool) -> io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let staged = path.with_extension("tmp");
    let mut file = fs::File::create(&staged)?;
    file.write_all(&[u8::from(enabled)])?;
    file.write_all(archive)?;
    file.sync_all()?;
    drop(file);
    fs::rename(&staged, path)
}

fn read_body(request: &mut Request, max: usize) -> Result<Vec<u8>, String> {
    if request.body_length().is_some_and(|length| length > max) {
        return Err("The uploaded wallpaper exceeds the size limit.".into());
    }
    read_limited(request.as_reader(), max)
}

fn read_limited(reader: impl Read, max: usize) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    reader
        .take((max + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|_| "Could not read the wallpaper package.".to_string())?;
    if bytes.len() > max {
        return Err("The wallpaper package exceeds the size limit.".into());
    }
    Ok(bytes)
}

fn archive_name(name: &str) -> bool {
    let name = name.strip_suffix('/').unwrap_or(name);
    name.len() <= 240
        && name.split('/').all(|part| {
            !part.is_empty()
                && !part.starts_with('.')
                && !part.ends_with('.')
                && part != "__myroom"
                && part
                    .bytes()
                    .all(|char| char.is_ascii_alphanumeric() || matches!(char, b'-' | b'_' | b'.'))
        })
}

fn parse_package(archive: Vec<u8>) -> Result<Package, String> {
    let mut zip =
        ZipArchive::new(Cursor::new(&archive)).map_err(|_| "Choose a valid live wallpaper ZIP.")?;
    if zip.len() > MAX_MEMBERS {
        return Err("The wallpaper package has too many files.".into());
    }
    let mut assets = HashMap::<String, Arc<[u8]>>::new();
    let mut total = 0;
    for index in 0..zip.len() {
        let mut member = zip
            .by_index(index)
            .map_err(|_| "Could not read a file in the wallpaper ZIP.")?;
        let name = member.name().to_string();
        if !archive_name(&name) || member.is_symlink() {
            return Err("The wallpaper ZIP contains an unsupported path or symlink.".into());
        }
        if member.is_dir() {
            continue;
        }
        if mime(&name).is_none() || (name.ends_with(".html") && name != "index.html") {
            return Err(format!("Unsupported wallpaper file: {name}"));
        }
        if member.size() > MAX_MEMBER {
            return Err(format!("Wallpaper file exceeds the size limit: {name}"));
        }
        let bytes = read_limited(&mut member, MAX_MEMBER as usize)?;
        total += bytes.len() as u64;
        if total > MAX_TOTAL {
            return Err("The uncompressed wallpaper exceeds the size limit.".into());
        }
        if assets.insert(name, bytes.into()).is_some() {
            return Err("The wallpaper ZIP contains a duplicate file.".into());
        }
    }
    drop(zip);

    let bytes = assets
        .remove("wallpaper.json")
        .ok_or("The ZIP has no wallpaper.json manifest.")?;
    let manifest = serde_json::from_slice::<Manifest>(&bytes)
        .map_err(|_| "The wallpaper.json manifest is invalid.")?;
    if manifest.version != 1 || manifest.id != "chaos-tracker" || manifest.entry != "index.html" {
        return Err(
            "This MyRoom version supports version 1 Chaos Tracker wallpaper packages.".into(),
        );
    }
    if manifest.name.trim().is_empty()
        || manifest.name.chars().count() > 80
        || manifest.name.chars().any(char::is_control)
    {
        return Err("The wallpaper name is invalid.".into());
    }
    let index = assets
        .get_mut("index.html")
        .ok_or("The ZIP has no root index.html.")?;
    let document = std::str::from_utf8(index).map_err(|_| "index.html must be UTF-8.")?;
    let lower = document.to_ascii_lowercase();
    let head = lower
        .find("<head>")
        .ok_or("index.html must have a <head> element.")?
        + "<head>".len();
    let loaded = format!(
        "{}\n<script defer src=\"/{BRIDGE_PATH}\"></script>{}",
        &document[..head],
        &document[head..]
    );
    *index = loaded.into_bytes().into();

    let mut digest = DefaultHasher::new();
    archive.hash(&mut digest);
    let revision = format!("{:016x}", digest.finish());
    Ok(Package {
        manifest,
        archive,
        revision,
        assets,
    })
}

fn mime(name: &str) -> Option<&'static str> {
    Some(match name.rsplit_once('.')?.1 {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "png" => "image/png",
        "jpeg" | "jpg" => "image/jpeg",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "avif" => "image/avif",
        "glb" => "model/gltf-binary",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "webm" => "video/webm",
        "mp4" => "video/mp4",
        _ => return None,
    })
}

fn content_type(request: &Request) -> &str {
    header(request, "content-type")
        .unwrap_or_default()
        .split(';')
        .next()
        .unwrap_or_default()
}

fn header<'a>(request: &'a Request, name: &'static str) -> Option<&'a str> {
    request
        .headers()
        .iter()
        .find(|header| header.field.equiv(name))
        .map(|header| header.value.as_str())
}

fn make_header(name: &str, value: &str) -> Header {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("static HTTP header")
}

fn json(request: Request, code: u16, value: &impl Serialize) {
    let response = Response::from_data(serde_json::to_vec(value).unwrap())
        .with_status_code(StatusCode(code))
        .with_header(make_header("Content-Type", "application/json"))
        .with_header(make_header("Cache-Control", "no-store"))
        .with_header(make_header("X-Content-Type-Options", "nosniff"));
    let _ = request.respond(response);
}

fn json_error(request: Request, code: u16, message: &str) {
    json(request, code, &serde_json::json!({ "error": message }));
}

#[cfg(test)]
mod tests {
    use super::*;
    use zip::{write::SimpleFileOptions, ZipWriter};

    const MANIFEST: &[u8] =
        br#"{"version":1,"id":"chaos-tracker","name":"Chaos Tracker","entry":"index.html"}"#;

    fn zip(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut archive = ZipWriter::new(Cursor::new(Vec::new()));
        for (name, bytes) in files {
            archive
                .start_file(*name, SimpleFileOptions::default())
                .unwrap();
            archive.write_all(bytes).unwrap();
        }
        archive.finish().unwrap().into_inner()
    }

    #[test]
    fn accepts_local_assets_and_injects_only_the_wallpaper_bridge() {
        let archive = zip(&[
            ("wallpaper.json", MANIFEST),
            (
                "index.html",
                b"<!doctype html><html><head><title>Chaos</title></head></html>",
            ),
            ("assets/world.glb", b"mesh bytes"),
        ]);
        let package = parse_package(archive).ok().unwrap();
        assert_eq!(package.manifest.id, "chaos-tracker");
        assert_eq!(package.assets["assets/world.glb"].as_ref(), b"mesh bytes");
        let html = std::str::from_utf8(&package.assets["index.html"]).unwrap();
        assert!(html.starts_with("<!doctype html>"));
        assert!(html.contains(r#"<script defer src="/__myroom/bridge.js"></script>"#));
    }

    #[test]
    fn rejects_untrusted_paths_and_missing_or_wrong_manifest() {
        for name in [
            "../outside",
            "/absolute",
            "C:/windows",
            "assets\\bad",
            "assets//bad",
            "__myroom/bridge.js",
            "assets/../bad",
        ] {
            assert!(!archive_name(name), "{name}");
        }
        assert!(parse_package(zip(&[("index.html", b"<head></head>")])).is_err());
        assert!(parse_package(zip(&[
            ("wallpaper.json", b"{}"),
            ("index.html", b"<head></head>")
        ]))
        .is_err());
        assert!(parse_package(zip(&[
            ("wallpaper.json", MANIFEST),
            ("index.html", b"<head></head>"),
            ("../index.html", b"<head></head>"),
        ]))
        .is_err());
    }

    #[test]
    fn replacing_a_saved_package_keeps_the_selection_and_zip_together() {
        let dir =
            std::env::temp_dir().join(format!("myroom-live-wallpaper-{}", std::process::id()));
        let path = dir.join("live-wallpaper.bin");
        let archive = zip(&[
            ("wallpaper.json", MANIFEST),
            ("index.html", b"<head></head>"),
        ]);
        save(&path, &archive, true).unwrap();
        let loaded = load(&path).unwrap();
        assert!(loaded.enabled);
        assert_eq!(loaded.package.unwrap().archive, archive);
        save(&path, &archive, false).unwrap();
        let disabled = load(&path).unwrap();
        assert!(!disabled.enabled);
        assert_eq!(disabled.package.unwrap().archive, archive);
        fs::remove_file(path).unwrap();
    }
}
