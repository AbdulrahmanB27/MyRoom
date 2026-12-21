//! Optional online connector. Only the desktop's own loopback pages can make these calls.
//! Credentials never enter the data API. Only enabled, linked Twitch sessions need a heartbeat.
mod auth;
mod providers;
mod registration;
#[cfg(test)]
mod tests;
mod vault;

use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tiny_http::{Header, Method, Request, Response};
use vault::Vault;

type Result<T> = std::result::Result<T, &'static str>;
const OFF: &str = "Online connections are switched off.";
const BUSY: &str = "A connection is already in progress. Please wait for it to finish.";
const INVALID: &str = "Invalid online request.";
const UNAVAILABLE: &str = "Online connections are not installed. Run setup again to add them.";
const MANIFEST: &str = include_str!("../../windows/online.json");
const MAX_BODY: u64 = 1024 * 1024;

#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Provider {
    Google,
    Microsoft,
    Todoist,
    Twitch,
    Youtube,
    Play,
    Roblox,
}

impl Provider {
    const ALL: [Self; 7] = [
        Self::Google,
        Self::Microsoft,
        Self::Todoist,
        Self::Twitch,
        Self::Youtube,
        Self::Play,
        Self::Roblox,
    ];
    fn name(self) -> &'static str {
        match self {
            Self::Google => "google",
            Self::Microsoft => "microsoft",
            Self::Todoist => "todoist",
            Self::Twitch => "twitch",
            Self::Youtube => "youtube",
            Self::Play => "play",
            Self::Roblox => "roblox",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Mode {
    Oauth,
    Token,
    Key,
}

#[derive(Serialize, Deserialize)]
struct Grant {
    provider: Provider,
    mode: Mode,
    account: String,
    access: String,
    refresh: Option<String>,
    expires: Option<u64>,
    client_id: String,
    client_secret: String,
    // Grants created before app-owned sign-in must continue to use their original
    // client credentials, including when the current build has different clients.
    #[serde(default)]
    application_client: bool,
    validated: u64,
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

fn client() -> Result<Client> {
    Client::builder()
        .https_only(true)
        .timeout(Duration::from_secs(20))
        .connect_timeout(Duration::from_secs(8))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent(concat!("MyRoom/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|_| "Could not start the secure network client.")
}

pub struct Broker {
    vault: Option<Vault>,
    installed: bool,
    // Network requests may take a while. The generation lock is held only for local state,
    // so a settings toggle can cancel an outstanding sign-in before it saves a grant.
    generation: Mutex<u64>,
    connecting: Mutex<()>,
    refresh: Mutex<()>,
}

impl Broker {
    pub fn load(dist: &Path) -> Self {
        let manifest = dist.with_file_name("online.json");
        let installed =
            cfg!(debug_assertions) || fs::read_to_string(manifest).is_ok_and(|s| s == MANIFEST);
        let vault = std::env::var_os("LOCALAPPDATA")
            .map(|p| Vault(PathBuf::from(p).join("MyRoom").join("online")));
        Self {
            vault,
            installed,
            generation: Mutex::new(0),
            connecting: Mutex::new(()),
            refresh: Mutex::new(()),
        }
    }

    fn vault(&self) -> Result<&Vault> {
        self.vault.as_ref().ok_or("Local app data is unavailable.")
    }

    fn status(&self) -> Result<Value> {
        let mut providers = Map::new();
        let mut configured = Vec::new();
        let enabled = self.installed && self.vault()?.enabled();
        if self.installed {
            for p in Provider::ALL {
                if registration::APP.get(p).is_some() {
                    configured.push(p);
                }
                let info = match self.vault()?.read(p) {
                    Ok(Some(g)) => json!({"connected":true,"mode":g.mode,"account":g.account}),
                    Ok(None) => continue,
                    Err(_) => json!({"connected":false,"error":"Reconnect this account."}),
                };
                providers.insert(p.name().into(), info);
            }
        }
        Ok(
            json!({"installed":self.installed,"enabled":enabled,"providers":providers,"configured":configured}),
        )
    }

    /// Check only local consent and saved planner grants. Never wakes the network.
    pub fn has_sync_account(&self) -> bool {
        let Ok(_guard) = self.check(None) else {
            return false;
        };
        let Ok(vault) = self.vault() else {
            return false;
        };
        [Provider::Google, Provider::Microsoft, Provider::Todoist]
            .into_iter()
            .any(|provider| matches!(vault.read(provider), Ok(Some(_))))
    }

    fn check(&self, expected: Option<u64>) -> Result<MutexGuard<'_, u64>> {
        let generation = self.generation.lock().map_err(|_| OFF)?;
        if !self.installed || !self.vault()?.enabled() {
            return Err(OFF);
        }
        if expected.is_some_and(|id| id != *generation) {
            return Err("Connection changed. Please try again.");
        }
        Ok(generation)
    }

    /// Twitch requires validation on startup and hourly. Leave all other accounts idle.
    pub fn maintain_twitch(&self) -> Result<()> {
        let _lock = self.refresh.lock().map_err(|_| OFF)?;
        let id = *self.check(None)?;
        let Some(mut grant) = self.vault()?.read(Provider::Twitch)? else {
            return Ok(());
        };
        grant.validated = 0;
        let client = client()?;
        drop(self.check(Some(id))?);
        self.renew(&client, &mut grant, id)
    }

    fn renew(&self, client: &Client, grant: &mut Grant, id: u64) -> Result<()> {
        // Save rotated refresh tokens before any additional network calls. A transient
        // validation failure must not strand the user with a spent device grant.
        if auth::renew(client, grant)? {
            let _checked = self.check(Some(id))?;
            self.vault()?.save(grant)?;
        }
        if grant.provider == Provider::Twitch && now().saturating_sub(grant.validated) >= 3600 {
            drop(self.check(Some(id))?);
            auth::validate_twitch(client, grant)?;
            let _checked = self.check(Some(id))?;
            self.vault()?.save(grant)?;
        }
        Ok(())
    }

    fn command(&self, command: &str, data: Value) -> Result<Value> {
        if command == "status" {
            return self.status();
        }
        if !self.installed {
            return Err(UNAVAILABLE);
        }
        match command {
            "store" if data == json!({}) => {
                drop(self.check(None)?);
                auth::open_store()?;
                return Ok(json!({"opened":true}));
            }
            "enabled" | "disconnect" => {
                let mut generation = self.generation.lock().map_err(|_| OFF)?;
                if command == "enabled" {
                    self.vault()?
                        .enable(data["enabled"].as_bool().ok_or(INVALID)?)?;
                } else {
                    self.vault()?.forget(
                        serde_json::from_value(data["provider"].clone()).map_err(|_| INVALID)?,
                    )?;
                }
                *generation += 1;
            }
            "connect" => {
                let _connecting = self.connecting.try_lock().map_err(|_| BUSY)?;
                let id = *self.check(None)?;
                let grant = auth::connect(
                    &client()?,
                    serde_json::from_value(data).map_err(|_| INVALID)?,
                    || {
                        drop(self.check(Some(id))?);
                        Ok(())
                    },
                )?;
                let mut generation = self.check(Some(id))?;
                self.vault()?.save(&grant)?;
                *generation += 1;
            }
            "request" => {
                let request: providers::ApiRequest =
                    serde_json::from_value(data).map_err(|_| INVALID)?;
                let id = *self.check(None)?;
                if let Some(url) = request.public_lookup()? {
                    let client = client()?;
                    drop(self.check(Some(id))?);
                    let response = providers::api_response(providers::send(client.get(url))?)?;
                    drop(self.check(Some(id))?);
                    return Ok(response);
                }
                request.validate()?;
                let client = client()?;
                let grant = {
                    // Some services rotate their refresh tokens after a single use.
                    let _lock = self.refresh.lock().map_err(|_| OFF)?;
                    let mut g = {
                        let _checked = self.check(Some(id))?;
                        self.vault()?
                            .read(request.provider)?
                            .ok_or("Connect this account first.")?
                    };
                    if request
                        .expected_account
                        .as_ref()
                        .is_some_and(|s| s != &g.account)
                    {
                        return Err("The selected account has changed. Review the connection.");
                    }
                    self.renew(&client, &mut g, id)?;
                    g
                };
                drop(self.check(Some(id))?);
                let response = request.execute(&client, &grant)?;
                drop(self.check(Some(id))?);
                return Ok(response);
            }
            _ => return Err(INVALID),
        }
        self.status()
    }

    pub fn serve(&self, mut request: Request) {
        let url = request.url().to_owned();
        let command = url.strip_prefix("/api/online/").unwrap_or("");
        let status = command == "status";
        let answer = if !allowed(&request, status) {
            (
                403,
                json!({"error":"Open MyRoom on the PC where it is installed."}),
            )
        } else {
            let args = if status {
                Ok(Value::Null)
            } else {
                let mut bytes = Vec::new();
                match request
                    .as_reader()
                    .take(MAX_BODY + 1)
                    .read_to_end(&mut bytes)
                {
                    Ok(n) if n as u64 <= MAX_BODY => {
                        serde_json::from_slice(&bytes).map_err(|_| INVALID)
                    }
                    _ => Err("The online request is too large."),
                }
            };
            match args.and_then(|v| self.command(command, v)) {
                Ok(output) => (200, output),
                Err(message) => (400, json!({"error":message})),
            }
        };
        let response = Response::from_string(answer.1.to_string())
            .with_status_code(answer.0)
            .with_header(
                Header::from_bytes("Content-Type", "application/json; charset=utf-8").unwrap(),
            )
            .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
            .with_header(
                Header::from_bytes("Cross-Origin-Resource-Policy", "same-origin").unwrap(),
            );
        let _ = request.respond(response);
    }
}

pub(crate) fn allowed(request: &Request, status: bool) -> bool {
    if !request.remote_addr().is_some_and(|p| p.ip().is_loopback()) {
        return false;
    }
    let header = |name: &'static str| {
        request
            .headers()
            .iter()
            .find(|h| h.field.equiv(name))
            .map(|h| h.value.as_str())
    };
    let Some(host @ ("localhost:13180" | "127.0.0.1:13180")) = header("host") else {
        return false;
    };
    if header("x-myroom-online") != Some("1")
        || header("sec-fetch-site").is_some_and(|v| v != "same-origin")
    {
        return false;
    }
    let origin = header("origin");
    if origin.is_some_and(|v| v != format!("http://{host}")) {
        return false;
    }
    if status {
        return request.method() == &Method::Get;
    }
    request.method() == &Method::Post
        && origin.is_some()
        && header("content-type").is_some_and(|v| v.split(';').next() == Some("application/json"))
}
