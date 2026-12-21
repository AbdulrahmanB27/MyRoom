//! Desktop authorization. The browser receives only a consent URL. Codes return to a
//! one-use loopback listener; token exchange and refresh take place entirely in Rust.
use super::{
    now,
    providers::{self, json_payload, send},
    registration::{Registrations, APP, ROBLOX_REDIRECT, TODOIST_REDIRECT},
    Client, Grant, Mode, Provider, Result, MANIFEST,
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use serde::Deserialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    net::TcpListener,
    ptr, thread,
    time::{Duration, Instant},
};
use tiny_http::{Header, Method, Response, Server};
use url::Url;
use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};

const AUTHORIZE: &str =
    "The service could not complete sign-in. Check account access and try again.";
const NOT_CONFIGURED: &str = "Sign-in for this service is unavailable in this build of MyRoom.";
const EXPIRED: &str = "Account access expired. Reconnect in Online services.";
const TIMED_OUT: &str = "Sign-in timed out. Please try again.";
const SIGN_IN: Duration = Duration::from_secs(270);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Login {
    provider: Provider,
    mode: Mode,
}

impl Login {
    pub(super) fn grant(self, clients: Registrations) -> Result<Grant> {
        if self.mode != Mode::Oauth {
            return Err("Use the Sign in button to connect this service.");
        }
        let registration = clients.get(self.provider).ok_or(NOT_CONFIGURED)?;
        Ok(Grant {
            provider: self.provider,
            mode: self.mode,
            account: String::new(),
            access: String::new(),
            refresh: None,
            expires: None,
            client_id: registration.id.into(),
            client_secret: registration.desktop_secret.into(),
            application_client: true,
            validated: 0,
        })
    }
}

fn random() -> Result<String> {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes).map_err(|_| "Could not initialize browser sign-in.")?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

pub(super) fn open_store() -> Result<()> {
    launch(&Url::parse("https://abdulrahmanb27.github.io/MyRoom/").unwrap())
}

fn launch(url: &Url) -> Result<()> {
    let wide: Vec<_> = url.as_str().encode_utf16().chain([0]).collect();
    // SAFETY: the URL is HTTPS on a fixed authorization or store host. ShellExecuteW borrows
    // a terminated UTF-16 string and opens the system default handler.
    let result = unsafe {
        ShellExecuteW(
            ptr::null_mut(),
            ptr::null(),
            wide.as_ptr(),
            ptr::null(),
            ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    if result as isize <= 32 {
        return Err("Could not launch your default browser.");
    }
    Ok(())
}

impl Provider {
    fn token_endpoint(self) -> &'static str {
        match self {
            Self::Google | Self::Youtube | Self::Play => "https://oauth2.googleapis.com/token",
            Self::Roblox => "https://apis.roblox.com/oauth/v1/token",
            Self::Microsoft => "https://login.microsoftonline.com/common/oauth2/v2.0/token",
            Self::Todoist => "https://api.todoist.com/oauth/access_token",
            Self::Twitch => "https://id.twitch.tv/oauth2/token",
        }
    }

    fn scope(self) -> String {
        serde_json::from_str::<Value>(MANIFEST).expect("bundled scopes")[self.name()]
            .as_str()
            .expect("configured provider")
            .to_owned()
    }
}

fn callback(
    server: &Server,
    redirect: &str,
    state: &str,
    active: &impl Fn() -> Result<()>,
) -> Result<String> {
    let end = Instant::now() + SIGN_IN;
    let host = redirect.trim_start_matches("http://");
    while Instant::now() < end {
        active()?;
        let Some(req) = server
            .recv_timeout(Duration::from_millis(350))
            .map_err(|_| AUTHORIZE)?
        else {
            continue;
        };
        if req.method() != &Method::Get
            || !req.url().starts_with("/?")
            || req.url().len() > 16384
            || !req
                .headers()
                .iter()
                .any(|h| h.field.equiv("Host") && h.value.as_str() == host)
        {
            let _ = req.respond(Response::empty(404));
            continue;
        }
        let args = Url::parse(&format!("{redirect}{}", req.url())).map_err(|_| AUTHORIZE)?;
        let get = |field: &str| {
            args.query_pairs()
                .find(|(k, _)| k == field)
                .map(|(_, v)| v.into_owned())
        };
        if get("state").as_deref() != Some(state) {
            let _ = req.respond(Response::empty(403));
            continue;
        }
        let code = get("code").filter(|s| !s.is_empty() && get("error").is_none());
        let _ = req.respond(
            Response::from_string(
                "Return to MyRoom to finish connecting. You can close this page.",
            )
            .with_header(Header::from_bytes("Cache-Control", "no-store").unwrap())
            .with_header(Header::from_bytes("Referrer-Policy", "no-referrer").unwrap()),
        );
        return code.ok_or("Sign-in was cancelled or declined.");
    }
    Err(TIMED_OUT)
}

fn authorize(client: &Client, grant: &Grant, active: &impl Fn() -> Result<()>) -> Result<Value> {
    let p = grant.provider;
    let endpoint = match p {
        Provider::Google | Provider::Youtube | Provider::Play => {
            "https://accounts.google.com/o/oauth2/v2/auth"
        }
        Provider::Roblox => "https://apis.roblox.com/oauth/v1/authorize",
        Provider::Microsoft => "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        Provider::Todoist => "https://app.todoist.com/oauth/authorize",
        Provider::Twitch => return device_code(client, grant, active),
    };
    let port = match p {
        Provider::Todoist => 13181,
        Provider::Roblox => 13182,
        _ => 0,
    };
    let listener = TcpListener::bind(("127.0.0.1", port))
        .map_err(|_| "Could not start the local sign-in listener. Check the available ports.")?;
    let port = listener.local_addr().map_err(|_| AUTHORIZE)?.port();
    let server = Server::from_listener(listener, None).map_err(|_| AUTHORIZE)?;
    let host = if p == Provider::Microsoft {
        "localhost"
    } else {
        "127.0.0.1"
    };
    let loopback = format!("http://{host}:{port}");
    // The provider-specific HTTPS callback pages forward only
    // the single-use code, state or denial to this fixed local listener. The PKCE
    // verifier and the resulting tokens stay on this PC.
    let redirect = match p {
        Provider::Todoist => TODOIST_REDIRECT,
        Provider::Roblox => ROBLOX_REDIRECT,
        _ => loopback.as_str(),
    };
    let state = random()?;
    let verifier = random()?;
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let mut url = Url::parse(endpoint).unwrap();
    url.query_pairs_mut()
        .append_pair("response_type", "code")
        .append_pair("client_id", &grant.client_id)
        .append_pair("scope", &p.scope())
        .append_pair("redirect_uri", redirect)
        .append_pair("state", &state)
        .append_pair("code_challenge_method", "S256")
        .append_pair("code_challenge", &challenge);
    if matches!(p, Provider::Google | Provider::Youtube | Provider::Play) {
        url.query_pairs_mut()
            .append_pair("access_type", "offline")
            .append_pair("prompt", "consent");
    }
    active()?;
    launch(&url)?;
    let code = callback(&server, &loopback, &state, active)?;
    active()?;
    let mut form = vec![
        ("grant_type", "authorization_code"),
        ("code", &code),
        ("redirect_uri", redirect),
        ("client_id", &grant.client_id),
        ("code_verifier", &verifier),
    ];
    if !grant.client_secret.is_empty() {
        form.push(("client_secret", &grant.client_secret));
    }
    let response = send(client.post(p.token_endpoint()).form(&form))?;
    if !response.status().is_success() {
        return Err(AUTHORIZE);
    }
    json_payload(response)
}

fn device_code(client: &Client, grant: &Grant, active: &impl Fn() -> Result<()>) -> Result<Value> {
    let scope = grant.provider.scope();
    let response = send(
        client
            .post("https://id.twitch.tv/oauth2/device")
            .form(&[("client_id", &grant.client_id), ("scopes", &scope)]),
    )?;
    if !response.status().is_success() {
        return Err("Twitch could not start device sign-in. Please try again later.");
    }
    let data = json_payload(response)?;
    let uri =
        Url::parse(data["verification_uri"].as_str().ok_or(AUTHORIZE)?).map_err(|_| AUTHORIZE)?;
    if uri.scheme() != "https"
        || uri.host_str() != Some("www.twitch.tv")
        || uri.path() != "/activate"
    {
        return Err(AUTHORIZE);
    }
    let code = data["device_code"].as_str().ok_or(AUTHORIZE)?;
    let interval = Duration::from_secs(data["interval"].as_u64().unwrap_or(5).clamp(5, 30));
    active()?;
    launch(&uri)?;
    let end = Instant::now() + SIGN_IN;
    while Instant::now() + interval < end {
        thread::sleep(interval);
        active()?;
        let response = send(client.post(grant.provider.token_endpoint()).form(&[
            ("client_id", grant.client_id.as_str()),
            ("scopes", &scope),
            ("device_code", code),
            ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
        ]))?;
        let success = response.status().is_success();
        let result = json_payload(response)?;
        if success {
            return Ok(result);
        }
        if result["message"] != "authorization_pending"
            && result["error"] != "authorization_pending"
        {
            return Err(AUTHORIZE);
        }
    }
    Err(TIMED_OUT)
}

fn accept(grant: &mut Grant, data: Value) -> Result<()> {
    grant.access = data["access_token"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or(AUTHORIZE)?
        .into();
    if let Some(refresh) = data["refresh_token"].as_str().filter(|s| !s.is_empty()) {
        grant.refresh = Some(refresh.to_owned());
    }
    grant.expires = data["expires_in"]
        .as_u64()
        .map(|secs| now().saturating_add(secs));
    Ok(())
}

pub(super) fn validate_twitch(client: &Client, grant: &mut Grant) -> Result<()> {
    let response = send(
        client
            .get("https://id.twitch.tv/oauth2/validate")
            .bearer_auth(&grant.access),
    )?;
    if response.status().as_u16() == 401 {
        return Err(EXPIRED);
    }
    if !response.status().is_success() {
        return Err("Twitch validation was unavailable. Try again later.");
    }
    let data = json_payload(response)?;
    if data["client_id"] != grant.client_id {
        return Err("The Twitch token and client ID do not match.");
    }
    if !grant.account.is_empty() && data["user_id"] != grant.account {
        return Err(EXPIRED);
    }
    grant.validated = now();
    Ok(())
}

pub fn connect(client: &Client, login: Login, active: impl Fn() -> Result<()>) -> Result<Grant> {
    let mut grant = login.grant(APP)?;
    active()?;
    let response = authorize(client, &grant, &active)?;
    accept(&mut grant, response)?;
    active()?;
    if grant.provider == Provider::Twitch {
        validate_twitch(client, &mut grant)?;
    }
    active()?;
    grant.account = providers::account(client, &grant)?;
    Ok(grant)
}

pub(super) fn refresh_form(
    grant: &mut Grant,
    clients: Registrations,
) -> Result<Vec<(&'static str, &str)>> {
    // A rotated Desktop credential is only valid for the same app-owned ID.
    // Keep the original grant usable across builds without that registration.
    if grant.application_client {
        if let Some(registration) = clients
            .get(grant.provider)
            .filter(|c| c.id == grant.client_id)
        {
            grant.client_secret = registration.desktop_secret.into();
        }
    }
    let mut form = vec![
        ("grant_type", "refresh_token"),
        ("refresh_token", grant.refresh.as_deref().ok_or(EXPIRED)?),
        ("client_id", grant.client_id.as_str()),
    ];
    if !grant.client_secret.is_empty() {
        form.push(("client_secret", &grant.client_secret));
    }
    Ok(form)
}

pub fn renew(client: &Client, grant: &mut Grant) -> Result<bool> {
    if grant.expires.is_some_and(|expiry| expiry <= now() + 60) {
        let endpoint = grant.provider.token_endpoint();
        let form = refresh_form(grant, APP)?;
        let response = send(client.post(endpoint).form(&form))?;
        if !response.status().is_success() {
            return Err(EXPIRED);
        }
        accept(grant, json_payload(response)?)?;
        grant.validated = 0;
        return Ok(true);
    }
    Ok(false)
}
