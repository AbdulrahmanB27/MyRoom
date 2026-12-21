//! Closed set of provider operations. The page supplies paths and parameters, never a URL,
//! an Authorization header or a redirect target. Authentication endpoints are native-only.
use super::{Client, Grant, Mode, Provider, Result, INVALID};
use reqwest::blocking::{RequestBuilder, Response};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{collections::BTreeMap, io::Read};
use url::Url;

const LIMIT: u64 = 8 * 1024 * 1024;
const NETWORK: &str = "Could not reach the service. Check your connection and try again.";
const REPLY: &str = "Unexpected or oversized reply from the service.";

pub fn send(request: RequestBuilder) -> Result<Response> {
    request.send().map_err(|_| NETWORK)
}

pub fn json_payload(response: Response) -> Result<Value> {
    let mut bytes = Vec::new();
    response
        .take(LIMIT + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| NETWORK)?;
    if bytes.len() as u64 > LIMIT {
        return Err(REPLY);
    }
    if bytes.is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_slice(&bytes).map_err(|_| REPLY)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ApiRequest {
    pub provider: Provider,
    method: String,
    path: String,
    #[serde(default)]
    query: BTreeMap<String, String>,
    body: Option<Value>,
    if_match: Option<String>,
    request_id: Option<String>,
    pub expected_account: Option<String>,
}

fn safe_segment(s: &str) -> bool {
    if s.is_empty() || s.len() > 2048 || s == "." || s == ".." {
        return false;
    }
    // Reject separators, dot segments and nested escapes even if percent-encoded.
    let mut chars = s.bytes();
    while let Some(c) = chars.next() {
        if c == b'%' {
            let (Some(a), Some(b)) = (chars.next(), chars.next()) else {
                return false;
            };
            let (Some(a), Some(b)) = ((a as char).to_digit(16), (b as char).to_digit(16)) else {
                return false;
            };
            if matches!(a * 16 + b, 0..=31 | 37 | 46 | 47 | 92 | 127) {
                return false;
            }
        } else if !c.is_ascii_alphanumeric() && !b"@-_~.!='()*".contains(&c) {
            return false;
        }
    }
    true
}

fn origin(provider: Provider, method: &str, path: &str) -> Result<&'static str> {
    let pieces: Vec<&str> = path.strip_prefix('/').ok_or(INVALID)?.split('/').collect();
    if !pieces.iter().all(|s| safe_segment(s)) {
        return Err(INVALID);
    }
    let route = pieces.as_slice();
    let ok = match provider {
        Provider::Google => matches!(
            (method, route),
            (
                "GET",
                ["oauth2", "v2", "userinfo"]
                    | ["calendar", "v3", "users", "me", "calendarList"]
                    | ["tasks", "v1", "users", "@me", "lists"]
            ) | (
                "GET" | "POST",
                ["calendar", "v3", "calendars", _, "events"] | ["tasks", "v1", "lists", _, "tasks"]
            ) | (
                "GET" | "PATCH",
                ["calendar", "v3", "calendars", _, "events", _]
                    | ["tasks", "v1", "lists", _, "tasks", _]
            )
        ),
        Provider::Microsoft => matches!(
            (method, route),
            ("GET", ["v1.0", "me"] | ["v1.0", "me", "todo", "lists"])
                | ("GET" | "POST", ["v1.0", "me", "todo", "lists", _, "tasks"])
                | (
                    "GET" | "PATCH",
                    ["v1.0", "me", "todo", "lists", _, "tasks", _]
                )
        ),
        Provider::Todoist => matches!(
            (method, route),
            (
                "GET",
                ["api", "v1", "user" | "projects"]
                    | ["api", "v1", "tasks", "completed", "by_completion_date"]
            ) | (
                "GET" | "POST",
                ["api", "v1", "tasks"] | ["api", "v1", "tasks", _]
            ) | ("POST", ["api", "v1", "tasks", _, "close" | "reopen"])
        ),
        Provider::Twitch => {
            method == "GET"
                && matches!(
                    path,
                    "/helix/users"
                        | "/helix/channels/followers"
                        | "/helix/streams"
                        | "/helix/videos"
                        | "/helix/subscriptions"
                )
        }
        Provider::Youtube => {
            method == "GET" && matches!(path, "/youtube/v3/channels" | "/v2/reports")
        }
    };
    if !ok {
        return Err("This provider operation is not supported.");
    }
    Ok(match provider {
        Provider::Google if path.starts_with("/tasks/") => "https://tasks.googleapis.com",
        Provider::Youtube if path == "/v2/reports" => "https://youtubeanalytics.googleapis.com",
        Provider::Google | Provider::Youtube => "https://www.googleapis.com",
        Provider::Microsoft => "https://graph.microsoft.com",
        Provider::Todoist => "https://api.todoist.com",
        Provider::Twitch => "https://api.twitch.tv",
    })
}

impl ApiRequest {
    pub fn validate(&self) -> Result<()> {
        origin(self.provider, &self.method, &self.path)?;
        if self.query.keys().any(|k| {
            !matches!(
                k.as_str(),
                "login"
                    | "broadcaster_id"
                    | "first"
                    | "user_id"
                    | "type"
                    | "part"
                    | "mine"
                    | "id"
                    | "forHandle"
                    | "ids"
                    | "startDate"
                    | "endDate"
                    | "metrics"
                    | "dimensions"
                    | "sort"
                    | "minAccessRole"
                    | "pageToken"
                    | "maxResults"
                    | "showCompleted"
                    | "showHidden"
                    | "showDeleted"
                    | "singleEvents"
                    | "timeMin"
                    | "timeMax"
                    | "orderBy"
                    | "eventTypes"
                    | "updatedMin"
                    | "$select"
                    | "$skiptoken"
                    | "$skipToken"
                    | "$skip"
                    | "$top"
                    | "$orderby"
                    | "$filter"
                    | "limit"
                    | "project_id"
                    | "cursor"
                    | "since"
                    | "until"
            )
        }) {
            return Err("Unsupported provider query.");
        }
        if self.method == "GET" && self.body.is_some() {
            return Err(INVALID);
        }
        if let Some(body) = &self.body {
            // Keep writes scoped to the fields the planner can actually review.
            let allowed: &[&str] = match self.provider {
                Provider::Google if self.path.starts_with("/calendar/") => {
                    &["summary", "description", "start", "end"]
                }
                Provider::Google => &["title", "notes", "due", "status", "completed"],
                Provider::Microsoft => &["title", "body", "dueDateTime", "status"],
                Provider::Todoist => &[
                    "content",
                    "description",
                    "project_id",
                    "due_date",
                    "due_string",
                    "due_lang",
                ],
                _ => return Err(INVALID),
            };
            if !body
                .as_object()
                .is_some_and(|m| m.keys().all(|k| allowed.contains(&k.as_str())))
            {
                return Err(INVALID);
            }
        }
        Ok(())
    }

    pub fn execute(&self, client: &Client, grant: &Grant) -> Result<Value> {
        self.validate()?;
        if grant.provider != self.provider {
            return Err(INVALID);
        }
        let base = origin(self.provider, &self.method, &self.path)?;
        let mut url = Url::parse(&format!("{base}{}", self.path)).map_err(|_| INVALID)?;
        if !self.query.is_empty() {
            url.query_pairs_mut().extend_pairs(self.query.iter());
        }
        let method = self.method.parse().map_err(|_| INVALID)?;
        let mut req = client.request(method, url);
        if grant.mode == Mode::Key {
            if self.path != "/youtube/v3/channels" || self.query.contains_key("mine") {
                return Err("Use YouTube sign-in to view your own analytics.");
            }
            req = req.header("X-Goog-Api-Key", &grant.access);
        } else {
            req = req.bearer_auth(&grant.access);
        }
        if self.provider == Provider::Twitch {
            req = req.header("Client-Id", &grant.client_id);
        }
        if let Some(tag) = &self.if_match {
            req = req.header("If-Match", tag);
        }
        if let Some(id) = &self.request_id {
            req = req.header("X-Request-Id", id);
        }
        if let Some(body) = &self.body {
            req = req.json(body);
        }
        let response = send(req)?;
        let status = response.status().as_u16();
        // Error payloads can echo credentials. The status is enough for the app to handle them.
        if !response.status().is_success() {
            return Ok(json!({"status":status,"data":null}));
        }
        let etag = response
            .headers()
            .get("etag")
            .and_then(|v| v.to_str().ok())
            .map(str::to_owned);
        let mut data = json_payload(response)?;
        if matches!(
            self.path.as_str(),
            "/oauth2/v2/userinfo" | "/v1.0/me" | "/api/v1/user"
        ) {
            // Some providers include account secrets and personal metadata in a full profile.
            data = json!({"id":identity(&data["id"])?});
        }
        Ok(json!({"status":status,"data":data,"etag":etag}))
    }
}

fn identity(id: &Value) -> Result<String> {
    match id {
        Value::String(id) if !id.is_empty() => Ok(id.clone()),
        Value::Number(id) => Ok(id.to_string()),
        _ => Err("The service did not return an account ID."),
    }
}

pub fn account(client: &Client, grant: &Grant) -> Result<String> {
    let (path, query): (&str, &[(&str, &str)]) = match grant.provider {
        Provider::Google => ("/oauth2/v2/userinfo", &[]),
        Provider::Microsoft => ("/v1.0/me", &[("$select", "id")]),
        Provider::Todoist => ("/api/v1/user", &[]),
        Provider::Twitch => ("/helix/users", &[]),
        Provider::Youtube if grant.mode == Mode::Key => (
            "/youtube/v3/channels",
            &[("part", "id"), ("id", "UCBR8-60-B28hp2BmDPdntcQ")],
        ),
        Provider::Youtube => ("/youtube/v3/channels", &[("part", "id"), ("mine", "true")]),
    };
    let request = ApiRequest {
        provider: grant.provider,
        method: "GET".into(),
        path: path.into(),
        query: query
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect(),
        body: None,
        if_match: None,
        request_id: None,
        expected_account: None,
    };
    let result = request.execute(client, grant)?;
    if result["status"] != 200 {
        return Err(
            "Could not verify this account. Check the credentials, enabled APIs and permissions.",
        );
    }
    let data = &result["data"];
    match grant.provider {
        Provider::Twitch => identity(&data["data"][0]["id"]),
        Provider::Youtube if grant.mode == Mode::Key => Ok("public".to_owned()),
        Provider::Youtube => identity(&data["items"][0]["id"]),
        _ => identity(&data["id"]),
    }
}
