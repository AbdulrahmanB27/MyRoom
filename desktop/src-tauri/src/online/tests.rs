use super::*;
use tiny_http::TestRequest;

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
        ("twitch", "/helix/channels/followers"),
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
    broker.installed = true;
    assert_eq!(broker.status().unwrap()["enabled"], false);
    assert_eq!(broker.command("store", json!({})), Err(OFF));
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
    let mut grant = Grant {
        provider: Provider::Todoist,
        mode: Mode::Token,
        account: "first".into(),
        client_id: String::new(),
        client_secret: String::new(),
        access: "synthetic-access".into(),
        refresh: Some("synthetic-refresh".into()),
        expires: None,
        validated: 0,
    };
    vault.save(&grant).unwrap();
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
    assert!(broker.check(Some(old)).is_err());
    broker
        .command("disconnect", json!({"provider":"todoist"}))
        .unwrap();
    assert!(vault.read(Provider::Todoist).unwrap().is_none());
    assert!(!vault.enabled());
    fs::remove_dir(path).unwrap();
}
