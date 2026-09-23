//! The companion record store, Rust edition. A deliberate mirror of
//! `companion/server.mjs` — same routes, same status codes, same on-disk
//! shape (`{ "collections": { name: { id: entity } } }`), same data file
//! (`%APPDATA%\MyRoom\data.json`), same sync password contract (loopback
//! callers are trusted, every other device presents `Bearer <password>`)
//! — so the desktop app and the Node script are interchangeable. If you
//! change the contract here, change it there and in
//! `src/adapters/companion/` too.

use std::{
    collections::HashMap,
    fs,
    io::{Read, Write},
    net::{IpAddr, TcpStream, ToSocketAddrs},
    path::{Component, Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread,
    time::Duration,
};

use serde_json::{json, Map, Value};
use tiny_http::{Header, Method, Request, Response, Server};

pub const HOST: &str = "127.0.0.1:13180";

// ---- sync password ---------------------------------------------------------
// Sharing on the Wi-Fi is gated by one shared secret, so only devices that
// were given it can read or write the dataset. It is a pairing code, not an
// account: the PC that holds the data shows it in Settings, every other
// device types it once. Callers on this PC (loopback) never need it — the
// Wallpaper Engine wallpaper cannot type, and same PC means same person.
const PASSWORD_ALPHABET: &[u8] = b"abcdefghjkmnpqrstuvwxyz23456789"; // no 0/o/1/l/i lookalikes
const PASSWORD_MIN_LENGTH: usize = 8;
const PASSWORD_MAX_LENGTH: usize = 64;
/// The 400 wording, identical to the Node server's.
const PASSWORD_RULE: &str = "8-64 plain characters (letters, digits, punctuation)";
/// Guessing is free until here; after this many wrong passwords from one
/// address every answer to it waits a second.
const FREE_GUESSES: u32 = 5;
const THROTTLE: Duration = Duration::from_millis(1000);

/// A readable pairing code like `k7mq-x2pd`.
fn generate_password() -> String {
    // 31 symbols: pick a byte below 248 (= 8 * 31) and reduce, so every
    // symbol is exactly as likely as every other; anything higher is redrawn.
    let mut code = String::with_capacity(9);
    while code.len() < 9 {
        if code.len() == 4 {
            code.push('-');
            continue;
        }
        let mut byte = [0u8; 1];
        // Std itself (HashMap seeding) treats a failing OS RNG as fatal; a
        // pairing code has no honest fallback either.
        getrandom::fill(&mut byte).expect("OS randomness unavailable");
        if byte[0] < 248 {
            code.push(PASSWORD_ALPHABET[(byte[0] % 31) as usize] as char);
        }
    }
    code
}

/// True for the loopback peer addresses the OS reports (IPv4, IPv6, mapped).
fn is_loopback_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_loopback(),
        IpAddr::V6(v6) => v6.is_loopback() || v6.to_ipv4_mapped().is_some_and(|v4| v4.is_loopback()),
    }
}

/// Trim + shape check; the password to store, or None if unusable.
/// Printable ASCII only: browsers refuse anything else in a header value,
/// and it keeps "length" meaning the same thing in both servers.
fn normalize_password(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if !(PASSWORD_MIN_LENGTH..=PASSWORD_MAX_LENGTH).contains(&trimmed.len()) {
        return None;
    }
    if !trimmed.bytes().all(|byte| (0x20..=0x7e).contains(&byte)) {
        return None;
    }
    Some(trimmed.to_string())
}

/// Byte-wise compare whose timing does not depend on where the inputs
/// differ, so a remote guesser learns nothing from response times.
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn header<'a>(request: &'a Request, name: &'static str) -> Option<&'a str> {
    request.headers().iter().find(|header| header.field.equiv(name)).map(|header| header.value.as_str())
}

fn bearer_token(request: &Request) -> Option<&str> {
    header(request, "authorization").and_then(|value| value.strip_prefix("Bearer "))
}

// ---- browser origin gate ---------------------------------------------------
// Loopback trust means any web page open on this PC could otherwise read
// and rewrite the dataset (CORS `*` lets it see the answers). So browser
// requests must come from the companion's own pages: the app it serves
// (Origin matches Host), the file:// wallpaper (Origin "null") or a browser
// extension. Non-browser callers (the MCP server, curl) send no Origin.

/// The Host header's name part: localhost, an IP literal, `name.local` or a bare machine name.
fn is_trusted_host(host_header: Option<&str>) -> bool {
    let Some(host) = host_header else { return false };
    let name = if host.starts_with('[') {
        // [::1]:13180
        &host[..host.find(']').map(|end| end + 1).unwrap_or(host.len())]
    } else {
        host.rsplit_once(':').filter(|(_, port)| port.bytes().all(|b| b.is_ascii_digit())).map(|(name, _)| name).unwrap_or(host)
    };
    if name == "localhost" || name.starts_with('[') || name.parse::<std::net::Ipv4Addr>().is_ok() {
        return true;
    }
    // A public DNS name could be rebound to 127.0.0.1 by an attacker's page;
    // mDNS `.local` and bare LAN names cannot, so those stay usable.
    !name.contains('.') || name.ends_with(".local")
}

// ---- following another PC --------------------------------------------------
// Two PCs each running a companion have two datasets. "Follow" turns this
// one into a relay: every data request is forwarded to the other PC's
// companion with its sync password, so everything on this PC — wallpaper,
// extension, browser, MCP — shows that room. Nothing is copied; the data
// stays on the PC being followed.
const FOLLOW_TIMEOUT: Duration = Duration::from_secs(8);
/// Stamped on every relayed request. A companion that follows someone and
/// receives a stamped request refuses instead of relaying again — the
/// guard that stops A→B→A (or a PC following itself by name) from looping.
const RELAY_HEADER: &str = "x-myroom-relay";

#[derive(Clone)]
struct Follow {
    /// `http://host:port`
    url: String,
    password: String,
}

/// Data routes a follower relays; ping, sharing and follow itself stay local.
fn is_relayed(pathname: &str) -> bool {
    pathname == "/api/data"
        || pathname == "/api/import"
        || pathname == "/api/clear"
        || pathname == "/api/collection"
        || pathname.starts_with("/api/collection/")
}

/// `http://host:port` from whatever the user typed (port defaults to 13180), or None.
fn normalize_follow_url(value: &str) -> Option<String> {
    let text = value.trim();
    let rest = text.strip_prefix("http://").or_else(|| text.strip_prefix("HTTP://")).unwrap_or(text);
    if text.starts_with("https://") || rest.is_empty() {
        return None; // plain HTTP only: the companion speaks nothing else
    }
    let host_port = rest.split(['/', '?', '#']).next().unwrap_or("");
    let (host, port) = match host_port.rsplit_once(':') {
        Some((host, port)) if !host.contains(']') || host.ends_with(']') => (host, port.parse::<u16>().ok()?),
        _ => (host_port, 13180),
    };
    if host.is_empty() || host.contains(|c: char| c.is_whitespace() || c == '@') {
        return None;
    }
    Some(format!("http://{host}:{port}"))
}

/// One plain HTTP/1.1 exchange with another companion: (status, body).
fn http_exchange(origin: &str, method: &str, path: &str, bearer: &str, body: Option<&[u8]>) -> Result<(u16, Vec<u8>), String> {
    let host_port = origin.strip_prefix("http://").ok_or("only http:// companions can be followed")?;
    // Windows lists IPv6 first for LAN names; companions listen on IPv4, so
    // try those first and fall through the rest.
    let mut addresses: Vec<_> = host_port.to_socket_addrs().map_err(|error| error.to_string())?.collect();
    addresses.sort_by_key(|address| address.is_ipv6());
    let mut stream = None;
    let mut last_error = format!("{host_port} does not resolve");
    for address in addresses {
        match TcpStream::connect_timeout(&address, FOLLOW_TIMEOUT) {
            Ok(connected) => {
                stream = Some(connected);
                break;
            }
            Err(error) => last_error = error.to_string(),
        }
    }
    let mut stream = stream.ok_or(last_error)?;
    stream.set_read_timeout(Some(FOLLOW_TIMEOUT)).ok();
    stream.set_write_timeout(Some(FOLLOW_TIMEOUT)).ok();
    let mut head = format!("{method} {path} HTTP/1.1\r\nHost: {host_port}\r\nConnection: close\r\nAuthorization: Bearer {bearer}\r\n{RELAY_HEADER}: 1\r\n");
    if let Some(body) = body {
        head.push_str(&format!("Content-Type: application/json\r\nContent-Length: {}\r\n", body.len()));
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes()).map_err(|error| error.to_string())?;
    if let Some(body) = body {
        stream.write_all(body).map_err(|error| error.to_string())?;
    }
    let mut raw = Vec::new();
    stream.read_to_end(&mut raw).map_err(|error| error.to_string())?;
    let split = raw.windows(4).position(|window| window == b"\r\n\r\n").ok_or("malformed answer")?;
    let head = String::from_utf8_lossy(&raw[..split]).to_string();
    let status: u16 = head.split_whitespace().nth(1).and_then(|code| code.parse().ok()).ok_or("malformed status line")?;
    let chunked = head.lines().any(|line| line.to_ascii_lowercase().starts_with("transfer-encoding:") && line.to_ascii_lowercase().contains("chunked"));
    let body = &raw[split + 4..];
    Ok((status, if chunked { dechunk(body) } else { body.to_vec() }))
}

/// Join the pieces of a chunked body (sizes are hex lines before each piece).
fn dechunk(mut body: &[u8]) -> Vec<u8> {
    let mut out = Vec::new();
    while let Some(end) = body.windows(2).position(|window| window == b"\r\n") {
        let size = usize::from_str_radix(String::from_utf8_lossy(&body[..end]).trim().split(';').next().unwrap_or("0"), 16).unwrap_or(0);
        if size == 0 {
            break;
        }
        let start = end + 2;
        out.extend_from_slice(&body[start..(start + size).min(body.len())]);
        body = &body[(start + size + 2).min(body.len())..];
    }
    out
}

/// Ask a companion who we are to it, with a password: `(auth, following)`, or an error.
fn probe_upstream(url: &str, key: &str) -> Result<(String, bool), String> {
    let (status, body) = http_exchange(url, "GET", "/api/ping", key, None)
        .map_err(|_| format!("couldn't reach {url} — is that PC awake, on this network, and sharing?"))?;
    let answer: Value = serde_json::from_slice(&body).unwrap_or(Value::Null);
    if status == 403 && answer.get("error").and_then(Value::as_str) == Some("unexpected host") {
        return Err(format!("{url} only answers to its IP address or .local name — enter one of those"));
    }
    if status != 200 || answer.get("app").and_then(Value::as_str) != Some("myroom-companion") {
        return Err(format!("{url} is not a MyRoom companion"));
    }
    Ok((
        answer.get("auth").and_then(Value::as_str).unwrap_or("local").to_string(),
        answer.get("following").and_then(Value::as_bool).unwrap_or(false),
    ))
}

/// Whether a follow target is this very companion (by any of its addresses).
fn is_self(url: &str) -> bool {
    let Some(host_port) = url.strip_prefix("http://") else { return false };
    if !host_port.ends_with(":13180") {
        return false;
    }
    let host = host_port.rsplit_once(':').map(|(host, _)| host.trim_matches(|c| c == '[' || c == ']')).unwrap_or("");
    if host == "localhost" || host == "127.0.0.1" || host == "::1" {
        return true;
    }
    let own: Vec<String> = lan_urls().iter().filter_map(|own| own.strip_prefix("http://")?.rsplit_once(':').map(|(h, _)| h.to_string())).collect();
    if own.iter().any(|candidate| candidate == host) {
        return true;
    }
    match host_port.to_socket_addrs() {
        Ok(addresses) => addresses.into_iter().any(|address| address.ip().is_loopback() || own.iter().any(|o| o == &address.ip().to_string())),
        Err(_) => false,
    }
}

/// Whether a request's Origin (if any) is one of the companion's own pages.
fn is_allowed_origin(origin: Option<&str>, host_header: Option<&str>) -> bool {
    let Some(origin) = origin else { return true };
    if origin == "null" || ["chrome-extension://", "moz-extension://", "safari-web-extension://"].iter().any(|scheme| origin.starts_with(scheme)) {
        return true;
    }
    // scheme://host[:port] — compare the host[:port] part with Host.
    match (origin.split_once("://"), host_header) {
        (Some((_, rest)), Some(host)) => rest.split('/').next() == Some(host),
        _ => false,
    }
}

pub struct Store {
    /// collection name -> (entity id -> entity)
    data: Mutex<HashMap<String, Map<String, Value>>>,
    dirty: AtomicBool,
    path: PathBuf,
    /// companion.json next to the data file; shared with the Node server.
    config_file: PathBuf,
    /// LAN sharing as the settings UI sees it (toggled live via /api/lan).
    lan: AtomicBool,
    /// The flag this process bound with; a different one needs a restart.
    bound_lan: bool,
    /// The sync password remote devices must present; None until sharing
    /// is first turned on (it is then kept across on/off toggles).
    password: Mutex<Option<String>>,
    /// Wrong guesses per remote address; cleared by a right one.
    failures: Mutex<HashMap<IpAddr, u32>>,
    /// The PC this one relays to, or None for its own data.
    follow: Mutex<Option<Follow>>,
}

/// What a caller is to this companion, as `/api/ping` reports it.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Auth {
    Local,
    Ok,
    Required,
    Off,
}

impl Auth {
    fn as_str(self) -> &'static str {
        match self {
            Auth::Local => "local",
            Auth::Ok => "ok",
            Auth::Required => "required",
            Auth::Off => "off",
        }
    }
}

impl Store {
    fn load(path: PathBuf) -> Self {
        let mut data = HashMap::new();
        if let Ok(text) = fs::read_to_string(&path) {
            match serde_json::from_str::<Value>(&text) {
                Ok(Value::Object(mut root)) => {
                    if let Some(Value::Object(collections)) = root.remove("collections") {
                        for (name, rows) in collections {
                            if let Value::Object(rows) = rows {
                                data.insert(name, rows);
                            }
                        }
                    }
                }
                _ => {
                    // Corrupt file: set it aside (the first save would overwrite it), start empty.
                    set_aside_unreadable(&path);
                }
            }
        }
        let config_file = path.parent().map(|p| p.join("companion.json")).unwrap_or_else(|| PathBuf::from("companion.json"));
        let config = read_config(&config_file);
        let lan = config.get("lan").and_then(Value::as_bool).unwrap_or(false);
        let mut password = config.get("password").and_then(Value::as_str).and_then(normalize_password);
        let follow = config.get("follow").and_then(|follow| {
            Some(Follow {
                url: normalize_follow_url(follow.get("url")?.as_str()?)?,
                password: normalize_password(follow.get("password")?.as_str()?)?,
            })
        });
        // Sharing never runs open: a missing password is generated on the spot.
        let generated = lan && password.is_none();
        if generated {
            password = Some(generate_password());
        }
        let store = Store {
            data: Mutex::new(data),
            dirty: AtomicBool::new(false),
            path,
            config_file,
            lan: AtomicBool::new(lan),
            bound_lan: lan,
            password: Mutex::new(password),
            failures: Mutex::new(HashMap::new()),
            follow: Mutex::new(follow),
        };
        if generated {
            store.save_config();
        }
        store
    }

    /// Persist lan + password into companion.json, keeping any other keys
    /// (and dropping "password" entirely when there is none, like the Node
    /// server's JSON.stringify does with undefined).
    fn save_config(&self) {
        let mut config = read_config(&self.config_file);
        config.insert("lan".into(), Value::Bool(self.lan.load(Ordering::SeqCst)));
        match self.follow.lock().unwrap().as_ref() {
            Some(follow) => config.insert("follow".into(), json!({ "url": follow.url, "password": follow.password })),
            None => config.remove("follow"),
        };
        match self.password.lock().unwrap().as_deref() {
            Some(password) => config.insert("password".into(), Value::String(password.to_string())),
            None => config.remove("password"),
        };
        if let Some(parent) = self.config_file.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(&self.config_file, Value::Object(config).to_string());
    }

    /// A desktop-app preference kept in companion.json next to the sharing
    /// settings (both servers preserve keys they don't know).
    pub fn setting(&self, key: &str) -> Option<Value> {
        read_config(&self.config_file).remove(key)
    }

    pub fn set_setting(&self, key: &str, value: Value) {
        let mut config = read_config(&self.config_file);
        config.insert(key.into(), value);
        if let Some(parent) = self.config_file.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(&self.config_file, Value::Object(config).to_string());
    }

    /// True when the request carries the current password as a bearer token.
    fn caller_has_password(&self, request: &Request) -> bool {
        let password = self.password.lock().unwrap();
        match (password.as_deref(), bearer_token(request)) {
            (Some(expected), Some(given)) => constant_time_eq(expected.as_bytes(), given.as_bytes()),
            _ => false,
        }
    }

    /// Classify the caller — and slow a guesser down. Returns the answer
    /// plus how long to wait before sending it (the request thread sleeps,
    /// never the accept loop).
    fn authorize(&self, request: &Request) -> (Auth, Option<Duration>) {
        let Some(peer) = request.remote_addr().map(|addr| addr.ip()) else { return (Auth::Required, None) };
        if is_loopback_ip(peer) {
            return (Auth::Local, None);
        }
        if !self.lan.load(Ordering::SeqCst) {
            return (Auth::Off, None);
        }
        let mut failures = self.failures.lock().unwrap();
        if self.caller_has_password(request) {
            failures.remove(&peer);
            return (Auth::Ok, None);
        }
        let count = failures.entry(peer).or_insert(0);
        *count += 1;
        if *count == FREE_GUESSES + 1 {
            eprintln!("[companion] repeated wrong sync passwords from {peer}");
        }
        (Auth::Required, (*count > FREE_GUESSES).then_some(THROTTLE))
    }

    /// `{ lan, urls, password?, restart }` — the shape GET and POST /api/lan
    /// answer with. `restart` is true while the live flag differs from the
    /// one this process bound with (this server binds once).
    fn lan_state(&self) -> Map<String, Value> {
        let lan = self.lan.load(Ordering::SeqCst);
        let mut state = Map::new();
        state.insert("lan".into(), Value::Bool(lan));
        state.insert("urls".into(), json!(if lan { lan_urls() } else { vec![] }));
        if let Some(password) = self.password.lock().unwrap().as_deref() {
            state.insert("password".into(), Value::String(password.to_string()));
        }
        state.insert("restart".into(), Value::Bool(lan != self.bound_lan));
        state
    }

    fn save(&self) {
        let collections: Map<String, Value> = {
            let data = self.data.lock().unwrap();
            data.iter().map(|(name, rows)| (name.clone(), Value::Object(rows.clone()))).collect()
        };
        let body = json!({ "collections": collections }).to_string();
        if let Some(parent) = self.path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let tmp = self.path.with_extension("json.tmp");
        // Atomic like the Node server: write the temp file, then rename over.
        if fs::write(&tmp, body).is_ok() {
            let _ = fs::rename(&tmp, &self.path);
        }
    }

    fn mark_dirty(&self) {
        self.dirty.store(true, Ordering::SeqCst);
    }

    /// Write now if anything changed; called on quit and by the save loop.
    pub fn flush(&self) {
        if self.dirty.swap(false, Ordering::SeqCst) {
            self.save();
        }
    }
}

/// companion.json as an object; missing reads as empty. The file is
/// hand-edited now and then: a byte-order mark (Notepad, PowerShell's
/// `-Encoding utf8`) is not corruption, and a file that really cannot be
/// read is set aside rather than treated as empty — every save merges
/// onto what was read, and would overwrite the password with the rest.
fn read_config(config_file: &Path) -> Map<String, Value> {
    let parsed = fs::read_to_string(config_file)
        .ok()
        .and_then(|text| serde_json::from_str::<Value>(text.trim_start_matches('\u{feff}')).ok())
        .and_then(|value| match value {
            Value::Object(map) => Some(map),
            _ => None,
        });
    match parsed {
        Some(map) => map,
        None => {
            set_aside_unreadable(config_file);
            Map::new()
        }
    }
}

/// Move a file that exists but cannot be parsed to `<name>.unreadable`,
/// so the next save starts a fresh one without destroying what was there.
fn set_aside_unreadable(path: &Path) {
    if fs::metadata(path).map(|meta| meta.len() > 0).unwrap_or(false) {
        let aside = path.with_file_name(format!("{}.unreadable", path.file_name().and_then(|name| name.to_str()).unwrap_or("file")));
        if fs::rename(path, &aside).is_ok() {
            eprintln!("[companion] could not parse {} - kept aside as {}, starting empty", path.display(), aside.display());
        }
    }
}

/// Load the store, start the debounced save loop, and (unless another
/// companion already owns the port) serve the API + static build.
pub fn start(dist: PathBuf, data_file: PathBuf) -> Arc<Store> {
    let store = Arc::new(Store::load(data_file));

    let saver = store.clone();
    thread::spawn(move || loop {
        thread::sleep(Duration::from_millis(300));
        saver.flush();
    });

    let bind = if store.bound_lan { "0.0.0.0:13180" } else { HOST };
    match Server::http(bind) {
        Ok(server) => {
            let handler = store.clone();
            thread::spawn(move || {
                let dist = Arc::new(dist);
                for request in server.incoming_requests() {
                    // One thread per request: a throttled password guess
                    // waits on its own thread, never in the accept loop.
                    let (store, dist) = (handler.clone(), dist.clone());
                    thread::spawn(move || handle(request, &store, &dist));
                }
            });
        }
        Err(error) => {
            // The Node companion (or another instance) is serving - ride on it.
            eprintln!("[companion] not binding {HOST} ({error}); assuming a companion is already running");
        }
    }
    store
}

/// The machine's primary LAN address, via the UDP-connect trick (no
/// packets are sent). Std-only; Rust has no interface enumeration.
fn lan_urls() -> Vec<String> {
    use std::net::UdpSocket;
    let Ok(socket) = UdpSocket::bind("0.0.0.0:0") else { return vec![] };
    if socket.connect("8.8.8.8:80").is_err() {
        return vec![];
    }
    match socket.local_addr() {
        Ok(addr) => vec![format!("http://{}:13180", addr.ip())],
        Err(_) => vec![],
    }
}

fn valid_name(name: &str) -> bool {
    !name.is_empty() && name.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-'))
}

fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if let (Some(hi), Some(lo)) = (
                bytes.get(i + 1).and_then(|b| (*b as char).to_digit(16)),
                bytes.get(i + 2).and_then(|b| (*b as char).to_digit(16)),
            ) {
                out.push((hi * 16 + lo) as u8);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn cors<R: Read>(mut response: Response<R>) -> Response<R> {
    // Open CORS lets the extension and file:// wallpaper in; the sync
    // password (not the origin) is what gates remote callers.
    for (name, value) in [
        ("access-control-allow-origin", "*"),
        ("access-control-allow-methods", "GET,PUT,POST,DELETE,OPTIONS"),
        ("access-control-allow-headers", "content-type, authorization"),
    ] {
        response = response.with_header(Header::from_bytes(name.as_bytes(), value.as_bytes()).unwrap());
    }
    response
}

fn send_json(request: Request, status: u16, body: Value) {
    // Live data: no browser or service worker may ever serve it stale.
    let response = Response::from_string(body.to_string())
        .with_status_code(status)
        .with_header(Header::from_bytes(&b"content-type"[..], &b"application/json; charset=utf-8"[..]).unwrap())
        .with_header(Header::from_bytes(&b"cache-control"[..], &b"no-store"[..]).unwrap());
    let _ = request.respond(cors(response));
}

fn send_empty(request: Request, status: u16) {
    let _ = request.respond(cors(Response::empty(status)));
}

/// Ok(None) for an empty body, Err for one that isn't JSON (a 400, like Node).
fn read_body(request: &mut Request) -> Result<Option<Value>, String> {
    let mut bytes = Vec::new();
    request.as_reader().read_to_end(&mut bytes).map_err(|error| error.to_string())?;
    if bytes.is_empty() {
        return Ok(None);
    }
    serde_json::from_slice(&bytes).map(Some).map_err(|error| error.to_string())
}

/// The body, or the 400 already sent (`None` — the caller returns).
fn body_or_400(request: &mut Request) -> Result<Option<Value>, ()> {
    read_body(request).map_err(|_| ())
}

/// Forward a data request to the followed PC and relay its answer.
fn relay(mut request: Request, follow: &Follow, url: &str) {
    let method = request.method().to_string();
    let body = if method == "GET" || method == "HEAD" {
        None
    } else {
        let mut bytes = Vec::new();
        let _ = request.as_reader().read_to_end(&mut bytes);
        (!bytes.is_empty()).then_some(bytes)
    };
    match http_exchange(&follow.url, &method, url, &follow.password, body.as_deref()) {
        Err(_) => send_json(request, 502, json!({ "error": format!("couldn't reach the room on {}", follow.url) })),
        // Never relay a 401: the client would treat it as its own password
        // going stale. The follower's Settings shows the real reason instead.
        Ok((401 | 403, _)) => send_json(
            request,
            502,
            json!({ "error": format!("the room on {} refused the sync password — check it under Settings", follow.url) }),
        ),
        Ok((508, _)) => send_json(
            request,
            502,
            json!({ "error": format!("the room on {} follows another PC — follow that one instead", follow.url) }),
        ),
        Ok((status, body)) => {
            let response = Response::from_data(body)
                .with_status_code(status)
                .with_header(Header::from_bytes(&b"content-type"[..], &b"application/json; charset=utf-8"[..]).unwrap())
                .with_header(Header::from_bytes(&b"cache-control"[..], &b"no-store"[..]).unwrap());
            let _ = request.respond(cors(response));
        }
    }
}

fn handle(request: Request, store: &Store, dist: &Path) {
    if *request.method() == Method::Options {
        return send_empty(request, 204);
    }
    let url = request.url().to_string();
    let pathname = url.split('?').next().unwrap_or("/").to_string();
    if pathname.starts_with("/api/") {
        handle_api(request, store, &pathname, &url);
    } else {
        // Static files stay open: the app shell must load before a device
        // can show the password prompt.
        handle_static(request, dist, &pathname);
    }
}

fn handle_api(mut request: Request, store: &Store, pathname: &str, url: &str) {
    let method = request.method().clone();
    let parts: Vec<String> = pathname.split('/').filter(|p| !p.is_empty()).map(percent_decode).collect();
    if !is_trusted_host(header(&request, "host")) {
        return send_json(request, 403, json!({ "error": "unexpected host" }));
    }
    if !is_allowed_origin(header(&request, "origin"), header(&request, "host")) {
        return send_json(request, 403, json!({ "error": "origin not allowed" }));
    }
    let (auth, wait) = store.authorize(&request);
    if let Some(wait) = wait {
        thread::sleep(wait);
    }
    let local = auth == Auth::Local;

    // Discovery stays open: it tells a device whether it still owes the
    // password, and reveals nothing but "a MyRoom companion lives here".
    if pathname == "/api/ping" && method == Method::Get {
        let following = store.follow.lock().unwrap().is_some();
        return send_json(request, 200, json!({ "ok": true, "app": "myroom-companion", "version": 1, "auth": auth.as_str(), "following": following }));
    }
    // Sharing and the password are managed on the PC that holds the data.
    if pathname == "/api/lan" && !local {
        return send_json(request, 403, json!({ "error": "sharing is managed on the PC that holds the data" }));
    }
    if pathname == "/api/lan" && method == Method::Get {
        return send_json(request, 200, Value::Object(store.lan_state()));
    }
    if pathname == "/api/follow" && !local {
        return send_json(request, 403, json!({ "error": "following is managed on this PC" }));
    }
    if pathname == "/api/follow" && method == Method::Get {
        let url = store.follow.lock().unwrap().as_ref().map(|follow| follow.url.clone());
        return send_json(request, 200, json!({ "url": url }));
    }
    if pathname == "/api/follow" && method == Method::Post {
        let body = match read_body(&mut request) {
            Ok(body) => body.unwrap_or(Value::Null),
            Err(error) => return send_json(request, 400, json!({ "error": error })),
        };
        if body.get("url") == Some(&Value::Null) {
            *store.follow.lock().unwrap() = None;
            store.save_config();
            return send_json(request, 200, json!({ "url": null }));
        }
        let Some(target) = body.get("url").and_then(Value::as_str).and_then(normalize_follow_url) else {
            return send_json(request, 400, json!({ "error": "enter the other PC's address, like 192.168.1.20:13180" }));
        };
        let Some(key) = body.get("password").and_then(Value::as_str).and_then(normalize_password) else {
            return send_json(request, 400, json!({ "error": format!("password must be {PASSWORD_RULE}") }));
        };
        if is_self(&target) {
            return send_json(request, 400, json!({ "error": "that's this PC — enter the other one's address" }));
        }
        return match probe_upstream(&target, &key) {
            Err(error) => send_json(request, 502, json!({ "error": error })),
            Ok((auth, _)) if auth == "required" => send_json(request, 401, json!({ "error": "that room's sync password didn't match" })),
            Ok((auth, _)) if auth == "off" => send_json(request, 409, json!({ "error": "sharing is switched off on that PC" })),
            Ok((_, true)) => send_json(request, 409, json!({ "error": "that PC follows another room itself — follow that one instead" })),
            Ok(_) => {
                *store.follow.lock().unwrap() = Some(Follow { url: target.clone(), password: key });
                store.save_config();
                send_json(request, 200, json!({ "url": target }))
            }
        };
    }
    if pathname == "/api/lan" && method == Method::Post {
        let body = match read_body(&mut request) {
            Ok(body) => body,
            Err(error) => return send_json(request, 400, json!({ "error": error })),
        };
        let field = |name: &str| body.as_ref().and_then(|b| b.get(name));
        {
            let mut password = store.password.lock().unwrap();
            if let Some(value) = field("password") {
                let Some(next) = value.as_str().and_then(normalize_password) else {
                    return send_json(request, 400, json!({ "error": format!("password must be {PASSWORD_RULE}") }));
                };
                *password = Some(next);
            }
            if field("regenerate") == Some(&Value::Bool(true)) {
                *password = Some(generate_password());
            }
            // Absent `lan` keeps the current flag; only the flag needs a
            // restart (this server binds once), a password change is live.
            let next_lan = field("lan").and_then(Value::as_bool).unwrap_or(store.lan.load(Ordering::SeqCst));
            if next_lan && password.is_none() {
                *password = Some(generate_password());
            }
            store.lan.store(next_lan, Ordering::SeqCst);
        }
        store.save_config();
        return send_json(request, 200, Value::Object(store.lan_state()));
    }
    match auth {
        Auth::Off => return send_json(request, 401, json!({ "error": "sharing is switched off" })),
        Auth::Required => return send_json(request, 401, json!({ "error": "sync password required" })),
        Auth::Local | Auth::Ok => {}
    }
    if is_relayed(pathname) {
        // Copy the target out so the lock never waits on a slow upstream.
        let follow = store.follow.lock().unwrap().clone();
        if let Some(follow) = follow {
            // A follower has nothing of its own to hand out: devices that paired
            // with it must pair with the PC it follows instead.
            if !local {
                return send_json(request, 409, json!({ "error": "this PC follows another room — pair with that PC instead" }));
            }
            if header(&request, RELAY_HEADER).is_some() {
                return send_json(request, 508, json!({ "error": "relay loop: this PC follows another PC" }));
            }
            return relay(request, &follow, url);
        }
    }
    if pathname == "/api/data" && method == Method::Get {
        let data = store.data.lock().unwrap();
        let collections: Map<String, Value> = data
            .iter()
            .map(|(name, rows)| (name.clone(), Value::Array(rows.values().cloned().collect())))
            .collect();
        drop(data);
        return send_json(request, 200, json!({ "collections": collections }));
    }
    if pathname == "/api/import" && method == Method::Post {
        let Ok(body) = body_or_400(&mut request) else {
            return send_json(request, 400, json!({ "error": "body is not JSON" }));
        };
        let mode = body.as_ref().and_then(|b| b.get("mode")).and_then(Value::as_str).unwrap_or("merge");
        if let Some(Value::Object(collections)) = body.as_ref().and_then(|b| b.get("collections")).cloned() {
            let mut data = store.data.lock().unwrap();
            for (name, entities) in collections {
                let Value::Array(entities) = entities else { continue };
                if !valid_name(&name) {
                    continue;
                }
                let table = data.entry(name).or_default();
                if mode == "replace" {
                    table.clear();
                }
                for entity in entities {
                    if let Some(id) = entity.get("id").and_then(Value::as_str) {
                        table.insert(id.to_string(), entity.clone());
                    }
                }
            }
        }
        store.mark_dirty();
        return send_json(request, 200, json!({ "ok": true }));
    }
    if pathname == "/api/clear" && method == Method::Post {
        store.data.lock().unwrap().clear();
        store.mark_dirty();
        return send_json(request, 200, json!({ "ok": true }));
    }
    if parts.len() >= 3 && parts[1] == "collection" && valid_name(&parts[2]) {
        let name = parts[2].clone();
        let id = parts.get(3).cloned();
        match (id, method) {
            (None, Method::Get) => {
                let data = store.data.lock().unwrap();
                let rows: Vec<Value> = data.get(&name).map(|t| t.values().cloned().collect()).unwrap_or_default();
                drop(data);
                return send_json(request, 200, Value::Array(rows));
            }
            (Some(id), Method::Get) => {
                let data = store.data.lock().unwrap();
                let entity = data.get(&name).and_then(|t| t.get(&id)).cloned();
                drop(data);
                return match entity {
                    Some(entity) => send_json(request, 200, entity),
                    None => send_json(request, 404, json!({ "error": "not found" })),
                };
            }
            (Some(id), Method::Put) => {
                let Ok(body) = body_or_400(&mut request) else {
                    return send_json(request, 400, json!({ "error": "body is not JSON" }));
                };
                let Some(entity) = body else {
                    return send_json(request, 400, json!({ "error": "entity id mismatch" }));
                };
                if entity.get("id").and_then(Value::as_str) != Some(id.as_str()) {
                    return send_json(request, 400, json!({ "error": "entity id mismatch" }));
                }
                store.data.lock().unwrap().entry(name).or_default().insert(id, entity.clone());
                store.mark_dirty();
                return send_json(request, 200, entity);
            }
            (Some(id), Method::Delete) => {
                if let Some(table) = store.data.lock().unwrap().get_mut(&name) {
                    table.remove(&id);
                }
                store.mark_dirty();
                return send_empty(request, 204);
            }
            _ => {}
        }
    }
    send_json(request, 404, json!({ "error": "unknown api route" }))
}

fn mime_for(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "webmanifest" => "application/manifest+json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

fn handle_static(request: Request, dist: &Path, pathname: &str) {
    if *request.method() != Method::Get {
        return send_json(request, 404, json!({ "error": "not found" }));
    }
    let requested = percent_decode(if pathname == "/" { "/index.html" } else { pathname });
    let relative = PathBuf::from(requested.trim_start_matches('/'));
    let escapes = relative.components().any(|c| !matches!(c, Component::Normal(_)));
    let file_path = dist.join(&relative);
    let file_path = if escapes || !file_path.is_file() {
        // Hash routing: any unknown path boots the app shell.
        dist.join("index.html")
    } else {
        file_path
    };
    match fs::read(&file_path) {
        Ok(bytes) => {
            let response = Response::from_data(bytes)
                .with_header(Header::from_bytes(&b"content-type"[..], mime_for(&file_path).as_bytes()).unwrap());
            let _ = request.respond(cors(response));
        }
        Err(_) => send_json(request, 404, json!({ "error": "not found" })),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ip(text: &str) -> IpAddr {
        text.parse().unwrap()
    }

    #[test]
    fn trusts_every_loopback_spelling_and_nothing_else() {
        assert!(is_loopback_ip(ip("127.0.0.1")));
        assert!(is_loopback_ip(ip("127.9.9.9")));
        assert!(is_loopback_ip(ip("::1")));
        assert!(is_loopback_ip(ip("::ffff:127.0.0.1")));
        assert!(!is_loopback_ip(ip("192.168.1.5")));
        assert!(!is_loopback_ip(ip("::ffff:192.168.1.5")));
        assert!(!is_loopback_ip(ip("10.0.0.1")));
    }

    #[test]
    fn reads_a_config_that_starts_with_a_byte_order_mark() {
        let dir = std::env::temp_dir().join(format!("myroom-bom-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("companion.json");
        fs::write(&file, "\u{feff}{\"lan\":true,\"password\":\"k7mq-x2pd\"}").unwrap();
        let config = read_config(&file);
        fs::remove_dir_all(&dir).unwrap();
        assert_eq!(config.get("password").and_then(Value::as_str), Some("k7mq-x2pd"));
        assert_eq!(config.get("lan"), Some(&Value::Bool(true)));
    }

    #[test]
    fn sets_an_unreadable_config_aside_instead_of_overwriting_it() {
        let dir = std::env::temp_dir().join(format!("myroom-unreadable-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("companion.json");
        fs::write(&file, "{\"lan\":true,\"password\":\"k7mq-x2pd\",}").unwrap();
        let config = read_config(&file);
        let aside = fs::read_to_string(dir.join("companion.json.unreadable"));
        let original = file.exists();
        fs::remove_dir_all(&dir).unwrap();
        assert!(config.is_empty());
        assert!(!original);
        assert_eq!(aside.unwrap(), "{\"lan\":true,\"password\":\"k7mq-x2pd\",}");
    }

    #[test]
    fn normalizes_passwords_trimmed_8_to_64_printable_ascii() {
        assert_eq!(normalize_password("  k7mq-x2pd ").as_deref(), Some("k7mq-x2pd"));
        assert_eq!(normalize_password("my room key").as_deref(), Some("my room key"));
        assert_eq!(normalize_password(&"a".repeat(64)).as_deref(), Some("a".repeat(64).as_str()));
        assert_eq!(normalize_password("abcdefg"), None);
        assert_eq!(normalize_password("   "), None);
        assert_eq!(normalize_password(&"a".repeat(65)), None);
        assert_eq!(normalize_password("пароль-2024"), None);
        assert_eq!(normalize_password("room🔑key-1"), None);
        assert_eq!(normalize_password("tab\there-1"), None);
    }

    #[test]
    fn answers_only_to_hosts_an_attacker_cannot_rebind() {
        assert!(is_trusted_host(Some("localhost:13180")));
        assert!(is_trusted_host(Some("127.0.0.1:13180")));
        assert!(is_trusted_host(Some("192.168.1.204:13180")));
        assert!(is_trusted_host(Some("[::1]:13180")));
        assert!(is_trusted_host(Some("study-pc.local:13180")));
        assert!(is_trusted_host(Some("STUDY-PC:13180")));
        assert!(!is_trusted_host(Some("evil.example.com:13180")));
        assert!(!is_trusted_host(None));
    }

    #[test]
    fn lets_in_only_own_pages_the_wallpaper_and_extensions() {
        let host = Some("localhost:13180");
        assert!(is_allowed_origin(None, host));
        assert!(is_allowed_origin(Some("null"), host));
        assert!(is_allowed_origin(Some("chrome-extension://abcdef"), host));
        assert!(is_allowed_origin(Some("moz-extension://abcdef"), host));
        assert!(is_allowed_origin(Some("http://localhost:13180"), host));
        assert!(is_allowed_origin(Some("http://192.168.1.204:13180"), Some("192.168.1.204:13180")));
        assert!(!is_allowed_origin(Some("https://evil.example.com"), host));
        assert!(!is_allowed_origin(Some("http://localhost:5173"), host));
        assert!(!is_allowed_origin(Some("garbage"), host));
    }

    #[test]
    fn generates_readable_unambiguous_pairing_codes() {
        let mut seen = std::collections::HashSet::new();
        for _ in 0..50 {
            let code = generate_password();
            let bytes = code.as_bytes();
            assert_eq!(bytes.len(), 9, "{code}");
            assert_eq!(bytes[4], b'-', "{code}");
            for (i, byte) in bytes.iter().enumerate() {
                if i != 4 {
                    assert!(PASSWORD_ALPHABET.contains(byte), "{code}");
                }
            }
            assert!(normalize_password(&code).is_some());
            seen.insert(code);
        }
        assert!(seen.len() > 45);
    }

    #[test]
    fn normalizes_follow_addresses_like_the_node_server() {
        assert_eq!(normalize_follow_url("192.168.1.20").as_deref(), Some("http://192.168.1.20:13180"));
        assert_eq!(normalize_follow_url(" 192.168.1.20:13180 ").as_deref(), Some("http://192.168.1.20:13180"));
        assert_eq!(normalize_follow_url("http://study-pc.local:13180/").as_deref(), Some("http://study-pc.local:13180"));
        assert_eq!(normalize_follow_url(""), None);
        assert_eq!(normalize_follow_url("https://x"), None);
    }

    #[test]
    fn relays_only_data_routes() {
        assert!(is_relayed("/api/data"));
        assert!(is_relayed("/api/collection/ideas.ideas"));
        assert!(is_relayed("/api/import"));
        assert!(!is_relayed("/api/ping"));
        assert!(!is_relayed("/api/lan"));
        assert!(!is_relayed("/api/follow"));
    }

    #[test]
    fn dechunks_a_chunked_body() {
        assert_eq!(dechunk(b"5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n"), b"hello world");
    }

    #[test]
    fn compares_passwords_in_constant_time() {
        assert!(constant_time_eq(b"k7mq-x2pd", b"k7mq-x2pd"));
        assert!(!constant_time_eq(b"k7mq-x2pd", b"k7mq-x2pe"));
        assert!(!constant_time_eq(b"k7mq-x2pd", b"k7mq-x2p"));
        assert!(!constant_time_eq(b"", b"a"));
        assert!(constant_time_eq(b"", b""));
    }
}
