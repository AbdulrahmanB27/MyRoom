use super::*;
use tiny_http::TestRequest;

fn app_clients() -> registration::Registrations {
    registration::Registrations {
        google: Some("123-test.apps.googleusercontent.com"),
        google_desktop_secret: Some("test-desktop"),
        microsoft: Some("12345678-0000-0000-0000-000000000000"),
        twitch: Some("testclient"),
        roblox: Some("123456789"),
    }
}

fn sign_in(provider: Provider) -> auth::Login {
    serde_json::from_value(json!({"provider":provider, "mode":"oauth"})).unwrap()
}

fn api(v: Value) -> providers::ApiRequest {
    serde_json::from_value(v).unwrap()
}

#[test]
fn public_roblox_lookup_is_anonymous_and_limited_to_numeric_ids() {
    let base = json!({"provider":"roblox","method":"GET","path":"/v1/games","query":{"universeIds":"295594"}});
    let url = api(base.clone()).public_lookup().unwrap().unwrap();
    assert_eq!(
        url.as_str(),
        "https://games.roblox.com/v1/games?universeIds=295594"
    );
    for (key, value) in [
        ("query", json!({"universeIds":"1,x"})),
        ("query", json!({"universeIds":"1,"})),
        ("query", json!({"universeIds":vec!["7"; 101].join(",")})),
        ("path", json!("/v1/games/votes/1")),
        ("query", json!({"universeIds":"1","key":"secret"})),
        ("path", json!("/oauth/v1/userinfo")),
        ("method", json!("POST")),
        ("requestId", json!("request")),
        ("ifMatch", json!("tag")),
        ("body", json!({})),
    ] {
        let mut bad = base.clone();
        bad[key] = value;
        assert!(api(bad).public_lookup().is_err());
    }
    let mut votes = base.clone();
    votes["path"] = json!("/v1/games/votes");
    votes["query"] = json!({"universeIds":"1,2"});
    assert_eq!(
        api(votes.clone())
            .public_lookup()
            .unwrap()
            .unwrap()
            .as_str(),
        "https://games.roblox.com/v1/games/votes?universeIds=1%2C2"
    );
    // Votes never travel with an account.
    votes["expectedAccount"] = json!("42");
    assert!(api(votes.clone()).public_lookup().unwrap().is_none());
    assert!(api(votes).validate().is_err());
    let place = |id: &str| {
        api(
            json!({"provider":"roblox","method":"GET","path":format!("/universes/v1/places/{id}/universe")}),
        )
    };
    let url = place("14403").public_lookup().unwrap().unwrap();
    assert_eq!(
        url.as_str(),
        "https://apis.roblox.com/universes/v1/places/14403/universe"
    );
    for bad in ["", "../0", "99?x=", "%2F", "9.0", "1000a"] {
        assert!(place(bad).public_lookup().is_err());
    }
}

#[test]
fn roblox_token_is_only_sent_to_userinfo_and_games_belong_to_the_linked_user() {
    let client = client().unwrap();
    let mut grant = sign_in(Provider::Roblox).grant(app_clients()).unwrap();
    grant.account = "42".into();
    grant.access = "synthetic".into();
    let get = |path: &str, query: Value| {
        api(
            json!({"provider":"roblox","method":"GET","path":path,"expectedAccount":"42","query":query}),
        )
    };
    let profile = get("/oauth/v1/userinfo", json!({}))
        .build_request(&client, &grant)
        .unwrap()
        .build()
        .unwrap();
    assert_eq!(profile.url().host_str(), Some("apis.roblox.com"));
    assert_eq!(profile.headers()["authorization"], "Bearer synthetic");
    for request in [
        get("/v1/games", json!({"universeIds":"1,2"})),
        get(
            "/v2/users/42/games",
            json!({"accessFilter":"Public","sortOrder":"Desc","limit":"10","cursor":"p+/="}),
        ),
    ] {
        assert!(request.public_lookup().unwrap().is_none());
        let built = request
            .build_request(&client, &grant)
            .unwrap()
            .build()
            .unwrap();
        assert_eq!(built.url().host_str(), Some("games.roblox.com"));
        assert!(!built.headers().contains_key("authorization"));
    }
    assert!(get("/v2/users/41/games", json!({}))
        .build_request(&client, &grant)
        .is_err());
    assert!(get("/v2/users/42/games", json!({"accessFilter":"Private"}))
        .validate()
        .is_err());
    let result = providers::roblox_data(
        "/v1/games",
        "42",
        json!({"data":[
            {"creator":{"id":42,"type":"Group"}},
            {"creator":{"id":41,"type":"User"}},
            {"creator":{"id":42,"type":"User"},"visits":7}
        ]}),
    )
    .unwrap();
    assert_eq!(result["data"].as_array().unwrap().len(), 1);
    assert_eq!(result["data"][0]["visits"], 7);
    assert!(providers::roblox_data("/oauth/v1/userinfo", "42", json!({"sub":"41"})).is_err());
}

#[test]
fn play_only_exposes_the_app_list_and_read_only_vitals() {
    let client = client().unwrap();
    let grant = sign_in(Provider::Play).grant(app_clients()).unwrap();
    for (method, path, body) in [
        ("GET", "/v1beta1/apps:search", Value::Null),
        (
            "GET",
            "/v1beta1/apps/com.example.test/anrRateMetricSet",
            Value::Null,
        ),
        (
            "GET",
            "/v1beta1/apps/com.example.test/crashRateMetricSet",
            Value::Null,
        ),
        (
            "POST",
            "/v1beta1/apps/com.example.test/crashRateMetricSet:query",
            json!({"timelineSpec":{},"metrics":["crashRate"]}),
        ),
        (
            "POST",
            "/v1beta1/apps/com.example.test/anrRateMetricSet:query",
            json!({"metrics":["anrRate"]}),
        ),
    ] {
        let request = api(json!({"provider":"play","method":method,"path":path,"body":body}));
        let built = request
            .build_request(&client, &grant)
            .unwrap()
            .build()
            .unwrap();
        assert_eq!(
            built.url().host_str(),
            Some("playdeveloperreporting.googleapis.com")
        );
        assert_eq!(built.url().path(), path);
    }
    for path in [
        "/v1beta1/apps:delete",
        "/v1beta1/apps/../crashRateMetricSet",
        "/v1beta1/apps/com%2Fexample/anrRateMetricSet",
        "/v1beta1/apps/com.example/anrRateMetricSet:query",
        "/calendar/v3/users/me/calendarList",
    ] {
        assert!(api(json!({"provider":"play","method":"GET","path":path}))
            .validate()
            .is_err());
    }
}
#[test]
fn sign_in_requires_a_registered_client_and_never_accepts_credentials() {
    let empty = registration::Registrations::default();
    for p in Provider::ALL {
        assert_eq!(sign_in(p).grant(empty).is_ok(), p == Provider::Todoist);
        let grant = sign_in(p).grant(app_clients()).unwrap();
        assert!(grant.application_client);
        assert_eq!(
            !grant.client_secret.is_empty(),
            matches!(p, Provider::Google | Provider::Youtube | Provider::Play)
        );
    }
    let mut invalid = app_clients();
    invalid.google_desktop_secret = Some(" ");
    invalid.microsoft = Some("not-a-registered-id");
    invalid.twitch = Some("");
    invalid.roblox = Some("RBX-invalid");
    for p in [
        Provider::Google,
        Provider::Youtube,
        Provider::Microsoft,
        Provider::Twitch,
        Provider::Play,
        Provider::Roblox,
    ] {
        assert!(sign_in(p).grant(invalid).is_err());
    }
    for field in ["clientId", "clientSecret", "token", "redirectUri"] {
        let mut input = json!({"provider":"todoist", "mode":"oauth"});
        input[field] = json!("override");
        assert!(serde_json::from_value::<auth::Login>(input).is_err());
    }
    for mode in ["token", "key"] {
        let login: auth::Login =
            serde_json::from_value(json!({"provider":"youtube", "mode":mode})).unwrap();
        assert!(login.grant(app_clients()).is_err());
    }
}

#[test]
fn refresh_preserves_previous_clients_and_uses_pkce_public_registrations() {
    let mut grant = sign_in(Provider::Google).grant(app_clients()).unwrap();
    grant.refresh = Some("saved-refresh".into());
    let mut legacy = serde_json::to_value(&grant).unwrap();
    legacy.as_object_mut().unwrap().remove("application_client");
    let mut legacy: Grant = serde_json::from_value(legacy).unwrap();
    let mut rotated = app_clients();
    rotated.google_desktop_secret = Some("rotated-desktop");
    assert!(auth::refresh_form(&mut legacy, rotated)
        .unwrap()
        .contains(&("client_secret", "test-desktop")));
    assert!(auth::refresh_form(&mut grant, rotated)
        .unwrap()
        .contains(&("client_secret", "rotated-desktop")));
    rotated.google = Some("321-other.apps.googleusercontent.com");
    rotated.google_desktop_secret = Some("other-desktop");
    let form = auth::refresh_form(&mut grant, rotated).unwrap();
    assert!(form.contains(&("client_secret", "rotated-desktop")));
    assert!(form.contains(&("client_id", "123-test.apps.googleusercontent.com")));
    assert!(form.contains(&("refresh_token", "saved-refresh")));
    for p in [
        Provider::Todoist,
        Provider::Microsoft,
        Provider::Twitch,
        Provider::Roblox,
    ] {
        let mut public = sign_in(p).grant(app_clients()).unwrap();
        public.refresh = Some("refresh".into());
        let form = auth::refresh_form(&mut public, app_clients()).unwrap();
        assert!(!form.iter().any(|(key, _)| *key == "client_secret"));
        if p == Provider::Todoist {
            assert!(form.contains(&(
                "client_id",
                "https://abdulrahmanb27.github.io/MyRoom/oauth-client-metadata.json"
            )));
        }
    }
}

#[test]
fn only_own_pages_can_operate_the_broker() {
    let local = || {
        TestRequest::new()
            .with_header(Header::from_bytes("Host", "127.0.0.1:13180").unwrap())
            .with_header(Header::from_bytes("X-MyRoom-Online", "1").unwrap())
    };
    let write = || {
        local()
            .with_method(Method::Post)
            .with_header(Header::from_bytes("Content-Type", "application/json").unwrap())
    };
    assert!(allowed(&local().into(), true));
    assert!(allowed(
        &write()
            .with_header(Header::from_bytes("origin", "http://127.0.0.1:13180").unwrap())
            .into(),
        false
    ));
    assert!(!allowed(&write().into(), false));
    assert!(!allowed(&local().with_method(Method::Options).into(), true));
    assert!(!allowed(
        &local()
            .with_remote_addr("10.0.0.2:1010".parse().unwrap())
            .into(),
        true
    ));
    for origin in [
        "null",
        "https://localhost:13180",
        "http://127.0.0.1:13181",
        "chrome-extension://arbitrary",
    ] {
        assert!(!allowed(
            &write()
                .with_header(Header::from_bytes("Origin", origin).unwrap())
                .into(),
            false
        ));
    }
}

#[test]
fn endpoint_and_write_fields_are_limited() {
    let valid = |v: Value| {
        serde_json::from_value::<providers::ApiRequest>(v).is_ok_and(|r| r.validate().is_ok())
    };
    for (provider, path) in [
        ("google", "/calendar/v3/calendars/name%40example.org/events"),
        ("google", "/tasks/v1/users/@me/lists"),
        ("microsoft", "/v1.0/me/todo/lists/az%3D/tasks"),
        ("todoist", "/api/v1/tasks/completed/by_completion_date"),
        ("youtube", "/v2/reports"),
        ("youtube", "/youtube/v3/playlistItems"),
        ("youtube", "/youtube/v3/videos"),
        ("twitch", "/helix/channels/followers"),
        ("twitch", "/helix/channels"),
        ("twitch", "/helix/clips"),
        ("twitch", "/helix/schedule"),
    ] {
        assert!(valid(
            json!({"provider":provider,"method":"GET","path":path})
        ));
        assert!(!valid(
            json!({"provider":provider,"method":"DELETE","path":path})
        ));
    }
    for path in [
        "/calendar/v3/calendars/../events",
        "/calendar/v3/calendars/%252F/events",
        "/calendar/v3/calendars/a%2fb/events",
        "/calendar/v3/calendars/%2E%2E/events",
        "//other.example/tasks",
        "https://other.example/",
        "/tasks/v1/lists/x/tasks?key=test",
    ] {
        assert!(!valid(
            json!({"provider":"google","method":"GET","path":path})
        ));
    }
    let mut write = json!({"provider":"google","method":"PATCH","path":"/calendar/v3/calendars/primary/events/one","ifMatch":"etag","body":{"summary":"A"}});
    assert!(valid(write.clone()));
    write["body"]["attendees"] = json!([]);
    assert!(!valid(write.clone()));
    assert!(!valid(
        json!({"provider":"youtube","path":"/youtube/v3/channels","method":"GET","query":{"access_token":"value"}})
    ));
}

#[test]
fn setup_cannot_grant_online_consent_or_resurrect_a_disconnected_account() {
    let path = std::env::temp_dir().join(format!("myroom-online-{}-{}", std::process::id(), now()));
    let mut broker = Broker {
        vault: Some(Vault(path.clone())),
        installed: false,
        connecting: Mutex::new(()),
        refresh: Mutex::new(()),
        generation: Mutex::new(0),
    };
    assert!(broker.command("enabled", json!({"enabled":true})).is_err());
    assert_eq!(broker.status().unwrap()["configured"], json!([]));
    assert!(!broker.has_sync_account());
    broker.installed = true;
    assert!(broker.status().unwrap()["configured"]
        .as_array()
        .unwrap()
        .contains(&json!("todoist")));
    assert_eq!(broker.status().unwrap()["enabled"], false);
    assert_eq!(broker.command("store", json!({})), Err(OFF));
    assert_eq!(broker.command("request", json!({"provider":"roblox","method":"GET","path":"/v1/games","query":{"universeIds":"1"}})), Err(OFF));
    assert_eq!(broker.maintain_twitch(), Err(OFF));
    assert!(broker
        .command(
            "request",
            json!({"provider":"todoist","method":"GET","path":"/api/v1/user"})
        )
        .is_err());
    broker.command("enabled", json!({"enabled":true})).unwrap();
    assert_eq!(
        broker.command("store", json!({"url":"https://example.com"})),
        Err(INVALID)
    );
    assert!(broker.maintain_twitch().is_ok());
    let vault = broker.vault().unwrap();
    assert!(!broker.has_sync_account());
    let mut grant = Grant {
        provider: Provider::Todoist,
        mode: Mode::Token,
        account: "first".into(),
        client_id: String::new(),
        client_secret: String::new(),
        application_client: false,
        access: "synthetic-access".into(),
        refresh: Some("synthetic-refresh".into()),
        expires: None,
        validated: 0,
    };
    grant.provider = Provider::Youtube;
    vault.save(&grant).unwrap();
    assert!(!broker.has_sync_account());
    vault.forget(Provider::Youtube).unwrap();
    grant.provider = Provider::Todoist;
    vault.save(&grant).unwrap();
    assert!(broker.has_sync_account());
    let sealed = fs::read(path.join("todoist.dpapi")).unwrap();
    assert!(!String::from_utf8_lossy(&sealed).contains("synthetic"));
    grant.access = "rotated".into();
    vault.save(&grant).unwrap();
    assert_eq!(
        vault.read(Provider::Todoist).unwrap().unwrap().access,
        "rotated"
    );
    let status = broker.status().unwrap();
    assert_eq!(status["providers"]["todoist"]["account"], "first");
    assert!(!status.to_string().contains("synthetic"));
    assert!(!status.to_string().contains("rotated"));
    assert!(broker.command("request",json!({"provider":"todoist","method":"GET","path":"/api/v1/user","expectedAccount":"other"})).is_err());
    let old = *broker.check(None).unwrap();
    broker.command("enabled", json!({"enabled":false})).unwrap();
    assert!(!broker.has_sync_account());
    assert!(broker.check(Some(old)).is_err());
    broker
        .command("disconnect", json!({"provider":"todoist"}))
        .unwrap();
    assert!(vault.read(Provider::Todoist).unwrap().is_none());
    assert!(!vault.enabled());
    fs::remove_dir(path).unwrap();
}
