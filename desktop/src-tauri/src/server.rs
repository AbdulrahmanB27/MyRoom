//! The companion record store, Rust edition. A deliberate mirror of
//! `companion/server.mjs` — same routes, same status codes, same on-disk
//! shape (`{ "collections": { name: { id: entity } } }`), same data file
//! (`%APPDATA%\MyRoom\data.json`) — so the desktop app and the Node
//! script are interchangeable. If you change the contract here, change
//! it there and in `src/adapters/companion/` too.

use std::{
    collections::HashMap,
    fs,
    io::Read,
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

pub struct Store {
    /// collection name -> (entity id -> entity)
    data: Mutex<HashMap<String, Map<String, Value>>>,
    dirty: AtomicBool,
    path: PathBuf,
    /// companion.json next to the data file; shared with the Node server.
    config_file: PathBuf,
    /// LAN sharing as loaded at startup (this server binds once).
    lan: AtomicBool,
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
                    // Corrupt file: keep it untouched on disk, start empty in memory.
                    eprintln!("[companion] could not parse {} - starting empty (file left as-is)", path.display());
                }
            }
        }
        let config_file = path.parent().map(|p| p.join("companion.json")).unwrap_or_else(|| PathBuf::from("companion.json"));
        let lan = fs::read_to_string(&config_file)
            .ok()
            .and_then(|text| serde_json::from_str::<Value>(&text).ok())
            .and_then(|cfg| cfg.get("lan").and_then(Value::as_bool))
            .unwrap_or(false);
        Store { data: Mutex::new(data), dirty: AtomicBool::new(false), path, config_file, lan: AtomicBool::new(lan) }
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

/// Load the store, start the debounced save loop, and (unless another
/// companion already owns the port) serve the API + static build.
pub fn start(dist: PathBuf, data_file: PathBuf) -> Arc<Store> {
    let store = Arc::new(Store::load(data_file));

    let saver = store.clone();
    thread::spawn(move || loop {
        thread::sleep(Duration::from_millis(300));
        saver.flush();
    });

    let bind = if store.lan.load(Ordering::SeqCst) { "0.0.0.0:13180" } else { HOST };
    match Server::http(bind) {
        Ok(server) => {
            let handler = store.clone();
            thread::spawn(move || {
                for request in server.incoming_requests() {
                    handle(request, &handler, &dist);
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
    for (name, value) in [
        ("access-control-allow-origin", "*"),
        ("access-control-allow-methods", "GET,PUT,POST,DELETE,OPTIONS"),
        ("access-control-allow-headers", "content-type"),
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

fn read_body(request: &mut Request) -> Option<Value> {
    let mut bytes = Vec::new();
    request.as_reader().read_to_end(&mut bytes).ok()?;
    if bytes.is_empty() {
        return None;
    }
    serde_json::from_slice(&bytes).ok()
}

fn handle(mut request: Request, store: &Store, dist: &Path) {
    if *request.method() == Method::Options {
        return send_empty(request, 204);
    }
    let url = request.url().to_string();
    let pathname = url.split('?').next().unwrap_or("/").to_string();
    if pathname.starts_with("/api/") {
        handle_api(request, store, &pathname);
    } else {
        handle_static(request, dist, &pathname);
    }
}

fn handle_api(mut request: Request, store: &Store, pathname: &str) {
    let method = request.method().clone();
    let parts: Vec<String> = pathname.split('/').filter(|p| !p.is_empty()).map(percent_decode).collect();

    if pathname == "/api/ping" && method == Method::Get {
        return send_json(request, 200, json!({ "ok": true, "app": "myroom-companion", "version": 1 }));
    }
    if pathname == "/api/lan" && method == Method::Get {
        let lan = store.lan.load(Ordering::SeqCst);
        return send_json(request, 200, json!({ "lan": lan, "urls": if lan { lan_urls() } else { vec![] } }));
    }
    if pathname == "/api/lan" && method == Method::Post {
        // Persist for both servers; this one binds at startup, so the
        // change applies when the app next launches (restart: true).
        let next = read_body(&mut request).and_then(|b| b.get("lan").and_then(Value::as_bool)) == Some(true);
        store.lan.store(next, Ordering::SeqCst);
        let _ = fs::write(&store.config_file, json!({ "lan": next }).to_string());
        return send_json(
            request,
            200,
            json!({ "lan": next, "urls": if next { lan_urls() } else { vec![] }, "restart": true }),
        );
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
        let body = read_body(&mut request);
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
                let body = read_body(&mut request);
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
