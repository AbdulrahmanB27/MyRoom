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
const PUBLIC_GAMES: &str = "https://games.roblox.com";
const ROBLOX_PROFILE: &str = "/oauth/v1/userinfo";
const GOOGLE_PROFILE: &str = "/oauth2/v2/userinfo";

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

fn numeric_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 20 && id.bytes().all(|c| c.is_ascii_digit())
}

/// Play's reporting endpoints have literal colon suffixes. Restrict these to exact
/// routes and permit only Android package names as variable path components.
fn play_route(method: &str, route: &[&str]) -> bool {
    match (method, route) {
        ("GET", ["oauth2", "v2", "userinfo"] | ["v1beta1", "apps:search"]) => true,
        ("GET", ["v1beta1", "apps", package, "crashRateMetricSet" | "anrRateMetricSet"])
        | (
            "POST",
            ["v1beta1", "apps", package, "crashRateMetricSet:query" | "anrRateMetricSet:query"],
        ) => {
            package.len() <= 255
                && package.contains('.')
                && package.split('.').all(|s| {
                    !s.is_empty() && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
                })
        }
        _ => false,
    }
}

fn origin(provider: Provider, method: &str, path: &str) -> Result<&'static str> {
    let pieces: Vec<&str> = path.strip_prefix('/').ok_or(INVALID)?.split('/').collect();
    if provider != Provider::Play && !pieces.iter().all(|s| safe_segment(s)) {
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
                        | "/helix/channels"
                        | "/helix/clips"
                        | "/helix/schedule"
                )
        }
        Provider::Youtube => {
            method == "GET"
                && matches!(
                    path,
                    "/youtube/v3/channels"
                        | "/youtube/v3/playlistItems"
                        | "/youtube/v3/videos"
                        | "/v2/reports"
                )
        }
        Provider::Play => play_route(method, route),
        Provider::Roblox => {
            method == "GET"
                && (matches!(path, ROBLOX_PROFILE | "/v1/games")
                    || matches!(route, ["v2", "users", id, "games"] if numeric_id(id)))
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
        Provider::Play if path == GOOGLE_PROFILE => "https://www.googleapis.com",
        Provider::Play => "https://playdeveloperreporting.googleapis.com",
        Provider::Roblox if path == ROBLOX_PROFILE => "https://apis.roblox.com",
        Provider::Roblox => PUBLIC_GAMES,
    })
}

impl ApiRequest {
    /// Game links, followed games and vote counts need only public read endpoints.
    /// No grant is loaded or sent even if a creator is signed in on this device.
    pub fn public_lookup(&self) -> Result<Option<Url>> {
        if self.provider != Provider::Roblox || self.expected_account.is_some() {
            return Ok(None);
        }
        if self.method != "GET"
            || self.body.is_some()
            || self.if_match.is_some()
            || self.request_id.is_some()
        {
            return Err(INVALID);
        }
        if matches!(self.path.as_str(), "/v1/games" | "/v1/games/votes") {
            if !self.universe_ids() {
                return Err(INVALID);
            }
            let mut url =
                Url::parse(&format!("{PUBLIC_GAMES}{}", self.path)).map_err(|_| INVALID)?;
            url.query_pairs_mut().extend_pairs(self.query.iter());
            return Ok(Some(url));
        }
        let id = self
            .path
            .strip_prefix("/universes/v1/places/")
            .and_then(|s| s.strip_suffix("/universe"))
            .ok_or(INVALID)?;
        if !self.query.is_empty() || !numeric_id(id) {
            return Err(INVALID);
        }
        Ok(Some(
            Url::parse(&format!(
                "https://apis.roblox.com/universes/v1/places/{id}/universe"
            ))
            .map_err(|_| INVALID)?,
        ))
    }

    /// Only `universeIds`, holding 1 to 100 numeric IDs.
    fn universe_ids(&self) -> bool {
        self.query.len() == 1
            && self
                .query
                .get("universeIds")
                .is_some_and(|v| v.split(',').count() <= 100 && v.split(',').all(numeric_id))
    }

    fn roblox_query(&self) -> bool {
        match self.path.as_str() {
            ROBLOX_PROFILE => self.query.is_empty(),
            "/v1/games" => self.universe_ids(),
            _ => self.query.iter().all(|(k, v)| match k.as_str() {
                "accessFilter" => v.eq_ignore_ascii_case("public") || v == "2",
                "sortOrder" | "limit" | "cursor" => true,
                _ => false,
            }),
        }
    }

    pub fn validate(&self) -> Result<()> {
        origin(self.provider, &self.method, &self.path)?;
        let invalid_query = match self.provider {
            Provider::Play => self.query.keys().any(|k| {
                self.path != "/v1beta1/apps:search"
                    || !matches!(k.as_str(), "pageSize" | "pageToken")
            }),
            Provider::Roblox => !self.roblox_query(),
            _ => self.query.keys().any(|k| {
                !matches!(
                    k.as_str(),
                    "login"
                        | "broadcaster_id"
                        | "first"
                        | "after"
                        | "started_at"
                        | "ended_at"
                        | "playlistId"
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
            }),
        };
        if invalid_query {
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
                Provider::Play => &[
                    "timelineSpec",
                    "dimensions",
                    "metrics",
                    "filter",
                    "pageSize",
                    "pageToken",
                    "userCohort",
                ],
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

    pub(super) fn build_request(&self, client: &Client, grant: &Grant) -> Result<RequestBuilder> {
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
        if base == PUBLIC_GAMES {
            // Public game data uses no OAuth credential. Restrict the creator list
            // to the signed-in user and filter detail responses below as well.
            if !numeric_id(&grant.account)
                || (self.path != "/v1/games"
                    && self.path != format!("/v2/users/{}/games", grant.account))
            {
                return Err(INVALID);
            }
        } else if grant.mode == Mode::Key {
            if !self.path.starts_with("/youtube/v3/") || self.query.contains_key("mine") {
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
        Ok(req)
    }

    pub fn execute(&self, client: &Client, grant: &Grant) -> Result<Value> {
        let response = send(self.build_request(client, grant)?)?;
        if !response.status().is_success() {
            return api_response(response);
        }
        let mut result = api_response(response)?;
        if self.provider == Provider::Roblox {
            result["data"] = roblox_data(&self.path, &grant.account, result["data"].take())?;
        }
        if matches!(
            self.path.as_str(),
            "/oauth2/v2/userinfo" | "/v1.0/me" | "/api/v1/user"
        ) {
            // Some providers include account secrets and personal metadata in a full profile.
            result["data"] = json!({"id":identity(&result["data"]["id"])?});
        }
        Ok(result)
    }
}

pub fn api_response(response: Response) -> Result<Value> {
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
    let data = json_payload(response)?;
    Ok(json!({"status":status,"data":data,"etag":etag}))
}

pub(super) fn roblox_data(path: &str, account: &str, mut data: Value) -> Result<Value> {
    if path == ROBLOX_PROFILE {
        let sub = identity(&data["sub"])?;
        if !numeric_id(&sub) || (!account.is_empty() && sub != account) {
            return Err("The Roblox account has changed. Reconnect it in Online services.");
        }
        return Ok(json!({
            "sub":sub,
            "nickname":data["nickname"].as_str(),
            "preferred_username":data["preferred_username"].as_str()
        }));
    }
    let rows = data
        .get_mut("data")
        .and_then(Value::as_array_mut)
        .ok_or(REPLY)?;
    rows.retain(|game| {
        let creator = &game["creator"];
        creator["type"] == "User" && identity(&creator["id"]).is_ok_and(|id| id == account)
    });
    Ok(data)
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
        Provider::Google | Provider::Play => (GOOGLE_PROFILE, &[]),
        Provider::Roblox => (ROBLOX_PROFILE, &[]),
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
        Provider::Roblox => identity(&data["sub"]),
        Provider::Youtube if grant.mode == Mode::Key => Ok("public".to_owned()),
        Provider::Youtube => identity(&data["items"][0]["id"]),
        _ => identity(&data["id"]),
    }
}
