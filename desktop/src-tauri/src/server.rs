//! The companion record store, Rust edition. A deliberate mirror of
//! `companion/server.mjs` — same routes, same status codes, same on-disk
//! shape (`{ "collections": { name: { id: entity } } }`), same data file
//! (`%APPDATA%\MyRoom\data.json`), same sync password contract (loopback
//! callers are trusted, every other device presents `Bearer <password>`)
//! — so the desktop app and the Node script are interchangeable. If you
//! change the contract here, change it there and in
//! `src/adapters/companion/` too.

use std::{
    collections::{HashMap, HashSet},
    fs,
    io::{self, Read, Write},
    net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr, TcpListener, TcpStream, ToSocketAddrs},
    os::windows::{
        io::{AsRawSocket, RawSocket},
        process::CommandExt,
    },
    path::{Component, Path, PathBuf},
    process::{Command, Stdio},
    ptr,
    sync::{
        atomic::{AtomicBool, AtomicUsize, Ordering},
        mpsc, Arc, Mutex,
    },
    thread,
    time::{Duration, Instant},
};

use serde_json::{json, Map, Value};
use tiny_http::{Header, Method, Request, Response, Server};

/// The companion's port on every PC, in both servers.
const PORT: u16 = 13180;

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
/// A relayed request carries a whole room (megabytes, with uploaded
/// wallpapers), maybe over a slow Tailscale route: the whole exchange gets
/// this long, where a ping gets FOLLOW_TIMEOUT.
const RELAY_TIMEOUT: Duration = Duration::from_secs(60);
/// A ping's answer is a few hundred bytes; a relayed answer is a dataset.
const PING_MAX_BYTES: usize = 64 * 1024;
const RELAY_MAX_BYTES: usize = 512 * 1024 * 1024;
/// Reading the other room and writing this PC's records into it, when they
/// are merged: a whole dataset each way, so more time than a relayed request.
const MERGE_TIMEOUT: Duration = Duration::from_secs(120);
/// Settings stay with the room they belong to: a merge never sends them.
const SETTINGS_COLLECTION: &str = "core.settings";
/// GET /api/follow asks on every look, so Settings can say whether the room is really there.
const FOLLOW_CHECK_TIMEOUT: Duration = Duration::from_secs(2);
/// However long the whole exchange may take, a PC that is there accepts the
/// connection in well under a second — over Tailscale too. Waiting for
/// Windows to give up on one that isn't took 21 s, and a room that can't be
/// read is better told sooner (its page keeps asking).
const CONNECT_TIMEOUT: Duration = FOLLOW_TIMEOUT;
/// Stamped on every relayed request. A companion that follows someone and
/// receives a stamped request refuses instead of relaying again — the
/// guard that stops A→B→A (or a PC following itself by name) from looping.
const RELAY_HEADER: &str = "x-myroom-relay";

#[derive(Clone)]
struct Follow {
    /// `http://host:port`
    url: String,
    password: String,
    /// This PC's own room has been added to that one (once per follow: a
    /// second merge would bring back what that room deleted since — ids
    /// leave no trace once deleted).
    merged: bool,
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
/// `headers` are sent as given — nothing else, no password unless the
/// caller adds one — and the whole exchange gives up after `timeout`.
fn http_exchange(
    origin: &str,
    method: &str,
    path: &str,
    headers: &[(&str, &str)],
    body: Option<&[u8]>,
    timeout: Duration,
    max_bytes: usize,
) -> Result<(u16, Vec<u8>), String> {
    let host_port = origin.strip_prefix("http://").ok_or("only http:// companions can be followed")?;
    let deadline = Instant::now() + timeout;
    let left = || deadline.saturating_duration_since(Instant::now());
    // Windows lists IPv6 first for LAN names; companions listen on IPv4, so
    // try those first and fall through the rest.
    let mut addresses: Vec<_> = host_port.to_socket_addrs().map_err(|error| error.to_string())?.collect();
    addresses.sort_by_key(|address| address.is_ipv6());
    let mut stream = None;
    let mut last_error = format!("{host_port} does not resolve");
    for address in addresses {
        if left().is_zero() {
            last_error = format!("{host_port} did not answer in time");
            break;
        }
        match TcpStream::connect_timeout(&address, left().min(CONNECT_TIMEOUT)) {
            Ok(connected) => {
                stream = Some(connected);
                break;
            }
            Err(error) => last_error = error.to_string(),
        }
    }
    let mut stream = stream.ok_or(last_error)?;
    let io_timeout = left().max(Duration::from_millis(1));
    stream.set_read_timeout(Some(io_timeout)).ok();
    stream.set_write_timeout(Some(io_timeout)).ok();
    let mut head = format!("{method} {path} HTTP/1.1\r\nHost: {host_port}\r\nConnection: close\r\n");
    for (name, value) in headers {
        head.push_str(&format!("{name}: {value}\r\n"));
    }
    if let Some(body) = body {
        head.push_str(&format!("Content-Type: application/json\r\nContent-Length: {}\r\n", body.len()));
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes()).map_err(|error| error.to_string())?;
    if let Some(body) = body {
        stream.write_all(body).map_err(|error| error.to_string())?;
    }
    // Read against the one deadline and a size cap. Each read waiting at
    // most what is left means a peer dripping a byte at a time can't stretch
    // it (a per-read timeout alone would let it hold a discovery sweep
    // forever), and the cap stops one that never stops sending.
    let mut raw = Vec::new();
    let mut chunk = [0u8; 16 * 1024];
    loop {
        let remaining = left();
        if remaining.is_zero() {
            return Err(format!("{host_port} took too long to answer"));
        }
        stream.set_read_timeout(Some(remaining)).ok();
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(read) => {
                raw.extend_from_slice(&chunk[..read]);
                if raw.len() > max_bytes {
                    return Err(format!("{host_port} sent more than a companion ever does"));
                }
            }
            Err(error) => return Err(error.to_string()),
        }
    }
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

/// What another companion told us over `/api/ping`, asked with a password.
struct Probe {
    auth: String,
    following: bool,
    name: Option<String>,
}

/// Ask a companion who we are to it, with a password: its answer, or
/// `(reason, error)` — the reason a FollowFailure — when no companion answered.
fn probe_upstream(url: &str, key: &str, timeout: Duration) -> Result<Probe, (&'static str, String)> {
    let authorization = format!("Bearer {key}");
    let (status, body) = http_exchange(url, "GET", "/api/ping", &[("Authorization", &authorization)], None, timeout, PING_MAX_BYTES)
        .map_err(|_| ("unreachable", format!("couldn't reach {url} — is that PC awake, on this network, and sharing?")))?;
    let answer: Value = serde_json::from_slice(&body).unwrap_or(Value::Null);
    if status == 403 && answer.get("error").and_then(Value::as_str) == Some("unexpected host") {
        return Err(("host-name", format!("{url} won't answer to that name — use its IP address or plain PC name")));
    }
    if !(200..300).contains(&status) || answer.get("app").and_then(Value::as_str) != Some("myroom-companion") {
        return Err(("not-myroom", format!("{url} is not a MyRoom companion")));
    }
    Ok(Probe {
        auth: answer.get("auth").and_then(Value::as_str).unwrap_or("local").to_string(),
        following: answer.get("following") == Some(&Value::Bool(true)),
        name: answer.get("name").and_then(Value::as_str).filter(|name| !name.is_empty()).map(String::from),
    })
}

/// Whether a follow target is this very companion (by any of its addresses).
fn is_self(url: &str) -> bool {
    let Some((host, port)) = url.strip_prefix("http://").and_then(|host_port| host_port.rsplit_once(':')) else { return false };
    if port.parse::<u16>() != Ok(PORT) {
        return false;
    }
    let host = host.trim_start_matches('[').trim_end_matches(']');
    let own = own_hosts();
    if own.contains(host) {
        return true;
    }
    match (host, PORT).to_socket_addrs() {
        Ok(addresses) => addresses.into_iter().any(|address| address.ip().is_loopback() || own.contains(&address.ip().to_string())),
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

// ---- this PC on the network ------------------------------------------------
// Joining another PC takes its address, so Settings always shows this PC's
// own, and can sweep the network for other PCs that are sharing — asking
// each one only "are you a companion?", never with the sync password.
const DISCOVER_TIMEOUT: Duration = Duration::from_millis(700);
const DISCOVER_PARALLEL: usize = 128;
const TAILSCALE_COMMANDS: [&str; 2] = ["tailscale", r"C:\Program Files\Tailscale\tailscale.exe"];
const TAILSCALE_TIMEOUT: Duration = Duration::from_millis(1500);

/// This PC's name, as other PCs list it: its DNS host name, the same one
/// Node's `os.hostname()` gives and Tailscale shows — not `%COMPUTERNAME%`,
/// the NetBIOS name, which is upper-cased and cut to 15 characters.
fn computer_name() -> String {
    use windows_sys::Win32::System::SystemInformation::{ComputerNameDnsHostname, GetComputerNameExW};
    let mut buffer = [0u16; 256];
    let mut length = buffer.len() as u32;
    let found = unsafe { GetComputerNameExW(ComputerNameDnsHostname, buffer.as_mut_ptr(), &mut length) } != 0;
    let name = if found { String::from_utf16_lossy(&buffer[..length as usize]) } else { String::new() };
    if !name.is_empty() {
        return name;
    }
    std::env::var("COMPUTERNAME").ok().filter(|name| !name.is_empty()).unwrap_or_else(|| "this PC".into())
}

/// One of this PC's IPv4 addresses, the network (adapter) it is on, and its prefix length.
#[derive(Clone, Debug, PartialEq)]
struct OwnAddress {
    address: Ipv4Addr,
    network: String,
    prefix: u8,
}

/// Every address of every adapter that is up, as `(network, address,
/// prefix)` in adapter order — what Node's `os.networkInterfaces()` lists
/// on Windows (libuv asks the same API, with the same flags).
fn adapter_addresses() -> Vec<(String, IpAddr, u8)> {
    use windows_sys::Win32::{
        Foundation::{ERROR_BUFFER_OVERFLOW, ERROR_SUCCESS},
        NetworkManagement::{
            IpHelper::{GetAdaptersAddresses, GAA_FLAG_SKIP_ANYCAST, GAA_FLAG_SKIP_DNS_SERVER, GAA_FLAG_SKIP_MULTICAST, IP_ADAPTER_ADDRESSES_LH},
            Ndis::IfOperStatusUp,
        },
        Networking::WinSock::{AF_INET, AF_INET6, AF_UNSPEC, SOCKADDR_IN, SOCKADDR_IN6},
    };
    let flags = GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER;
    // u64s keep the buffer aligned for the structs Windows writes into it;
    // 16 KB is Microsoft's suggested start, and the answer says if it's short.
    let mut buffer = vec![0u64; 2048];
    let mut result = ERROR_BUFFER_OVERFLOW;
    for _ in 0..3 {
        let mut size = (buffer.len() * 8) as u32;
        result = unsafe { GetAdaptersAddresses(AF_UNSPEC as u32, flags, ptr::null(), buffer.as_mut_ptr().cast(), &mut size) };
        if result != ERROR_BUFFER_OVERFLOW {
            break;
        }
        buffer = vec![0u64; (size as usize).div_ceil(8)];
    }
    if result != ERROR_SUCCESS {
        return vec![];
    }
    let mut found = Vec::new();
    // SAFETY: Windows filled `buffer` with a linked list of adapters, each
    // with a linked list of addresses; every pointer points into it.
    unsafe {
        let mut adapter = buffer.as_ptr().cast::<IP_ADAPTER_ADDRESSES_LH>();
        while let Some(current) = adapter.as_ref() {
            adapter = current.Next;
            if current.OperStatus != IfOperStatusUp {
                continue;
            }
            let network = wide_to_string(current.FriendlyName);
            let mut unicast = current.FirstUnicastAddress;
            while let Some(entry) = unicast.as_ref() {
                unicast = entry.Next;
                let sockaddr = entry.Address.lpSockaddr;
                let address = match sockaddr.as_ref().map(|sockaddr| sockaddr.sa_family) {
                    Some(AF_INET) => IpAddr::from((*sockaddr.cast::<SOCKADDR_IN>()).sin_addr.S_un.S_addr.to_ne_bytes()),
                    Some(AF_INET6) => IpAddr::from(Ipv6Addr::from((*sockaddr.cast::<SOCKADDR_IN6>()).sin6_addr.u.Byte)),
                    _ => continue,
                };
                found.push((network.clone(), address, entry.OnLinkPrefixLength));
            }
        }
    }
    found
}

/// A NUL-terminated UTF-16 string from Windows.
unsafe fn wide_to_string(text: *const u16) -> String {
    if text.is_null() {
        return String::new();
    }
    let length = (0..).take_while(|&index| *text.add(index) != 0).count();
    String::from_utf16_lossy(std::slice::from_raw_parts(text, length))
}

/// Home Wi-Fi ranges first (192.168/16, 10/8, 172.16/12), then anything
/// else (a campus network's public address), then 100.64/10 — carrier NAT,
/// where Tailscale lives — so the network the PC is plugged into leads.
fn address_rank(ip: Ipv4Addr, network: &str) -> u8 {
    if is_virtual_adapter(network) {
        return 5;
    }
    match ip.octets() {
        [192, 168, ..] => 0,
        [10, ..] => 1,
        [172, 16..=31, ..] => 2,
        [100, 64..=127, ..] => 4,
        _ => 3,
    }
}

/// Best first by `address_rank`, ties in the order given.
fn sorted_by_rank(mut addresses: Vec<OwnAddress>) -> Vec<OwnAddress> {
    addresses.sort_by_key(|entry| address_rank(entry.address, &entry.network)); // stable
    addresses
}

/// This PC's own IPv4 addresses (no loopback, no self-assigned 169.254) with
/// the network each is on and its prefix length — the address another PC on
/// the same Wi-Fi can use first, ties in adapter order.
fn own_addresses() -> Vec<OwnAddress> {
    sorted_by_rank(
        adapter_addresses()
            .into_iter()
            .filter_map(|(network, address, prefix)| match address {
                IpAddr::V4(address) if !address.is_loopback() && !address.is_link_local() => Some(OwnAddress { address, network, prefix }),
                _ => None,
            })
            .collect(),
    )
}

/// Every address this PC answers to without asking DNS.
fn own_hosts() -> HashSet<String> {
    let mut hosts: HashSet<String> = ["localhost", "127.0.0.1", "::1"].into_iter().map(String::from).collect();
    hosts.extend(adapter_addresses().into_iter().map(|(_, address, _)| address.to_string()));
    hosts
}

/// The addresses a sweep tries: every host of each of this PC's subnets, a
/// bigger one narrowed to the /24 around this PC, point-to-point links
/// (/31, /32 — Tailscale) skipped, this PC's own addresses left out. Only
/// private (RFC 1918) networks are swept: on a campus or café network with
/// public addresses, knocking on 253 strangers' machines is a port scan.
/// A switch inside this PC — Hyper-V, WSL and Docker ("vEthernet (…)"),
/// VirtualBox, VMware — rather than a network other devices are on. Its
/// private address would otherwise pass for this PC's own. Same rule as
/// Node's isVirtualAdapter.
fn is_virtual_adapter(network: &str) -> bool {
    let name = network.to_ascii_lowercase();
    name.starts_with("vethernet")
        || ["virtualbox", "vmware", "hyper-v", "docker"].iter().any(|word| name.contains(word))
        || name.split(|c: char| !c.is_ascii_alphanumeric()).any(|word| word == "wsl")
}

fn sweep_candidates(addresses: &[OwnAddress]) -> Vec<Ipv4Addr> {
    let own: HashSet<Ipv4Addr> = addresses.iter().map(|entry| entry.address).collect();
    let mut seen = HashSet::new();
    let mut candidates = Vec::new();
    for entry in addresses {
        if entry.prefix > 30 || !entry.address.is_private() || is_virtual_adapter(&entry.network) {
            continue;
        }
        let size = 1u32 << (32 - entry.prefix.max(24));
        let start = u32::from(entry.address) & !(size - 1);
        for host in start + 1..start + size - 1 {
            let ip = Ipv4Addr::from(host);
            if !own.contains(&ip) && seen.insert(ip) {
                candidates.push(ip);
            }
        }
    }
    candidates
}

/// The IPv4 address of every Tailscale device that is online, from
/// `tailscale status --json` — PCs that aren't on the same Wi-Fi (a laptop
/// on campus, the PC at home) but can still reach each other.
fn tailscale_peer_addresses(status: &Value) -> Vec<Ipv4Addr> {
    // Only this user's own devices: a company tailnet's colleagues, a node
    // shared in by a friend and Mullvad exit nodes are never asked.
    let Some(owner) = status.get("Self").and_then(|me| me.get("UserID")) else { return vec![] };
    let Some(peers) = status.get("Peer").and_then(Value::as_object) else { return vec![] };
    peers
        .values()
        .filter(|peer| peer.get("Online") == Some(&Value::Bool(true)))
        .filter(|peer| peer.get("UserID") == Some(owner) && peer.get("ShareeNode") != Some(&Value::Bool(true)))
        .filter_map(|peer| peer.get("TailscaleIPs")?.as_array()?.iter().filter_map(Value::as_str).find_map(|ip| ip.parse().ok()))
        .collect()
}

/// This PC's Tailscale devices that are online — none when Tailscale isn't here or isn't up.
fn tailscale_peers() -> Vec<Ipv4Addr> {
    for command in TAILSCALE_COMMANDS {
        let Some(stdout) = console_output(command, &["status", "--json"], TAILSCALE_TIMEOUT) else { continue };
        return serde_json::from_slice(&stdout).map(|status| tailscale_peer_addresses(&status)).unwrap_or_default();
    }
    vec![]
}

/// What a console program prints, run without a window — None when it
/// can't start, fails, or takes longer than `timeout`.
fn console_output(program: &str, args: &[&str], timeout: Duration) -> Option<Vec<u8>> {
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut child = Command::new(program)
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .ok()?;
    // Read on the side: a long answer would otherwise fill the pipe and stall it.
    let mut stdout = child.stdout.take()?;
    let (sender, receiver) = mpsc::channel();
    thread::spawn(move || {
        let mut output = Vec::new();
        let _ = stdout.read_to_end(&mut output);
        let _ = sender.send(output);
    });
    let output = receiver.recv_timeout(timeout);
    if output.is_err() {
        let _ = child.kill();
    }
    let status = child.wait().ok()?;
    status.success().then_some(output.ok()?)
}

/// Whether a companion answers at `base`, asked without a password:
/// `{ url, name, following, network }`, or None.
fn ping_room(base: &str, network: &str) -> Option<Value> {
    let (_, body) = http_exchange(base, "GET", "/api/ping", &[], None, DISCOVER_TIMEOUT, PING_MAX_BYTES).ok()?;
    let answer: Value = serde_json::from_slice(&body).ok()?;
    if answer.get("app").and_then(Value::as_str) != Some("myroom-companion") {
        return None;
    }
    let host = base.strip_prefix("http://").and_then(|host_port| host_port.rsplit_once(':')).map_or(base, |(host, _)| host);
    let name = answer.get("name").and_then(Value::as_str).filter(|name| !name.is_empty()).unwrap_or(host);
    let mut room = json!({ "url": base, "name": name, "following": answer.get("following") == Some(&Value::Bool(true)) });
    if !network.is_empty() {
        room["network"] = json!(network);
    }
    Some(room)
}

/// `task` over every item, at most `limit` at a time; the answers it gave, in no particular order.
fn in_parallel<T: Sync, R: Send>(items: &[T], limit: usize, task: impl Fn(&T) -> Option<R> + Sync) -> Vec<R> {
    let next = AtomicUsize::new(0);
    let answers = Mutex::new(Vec::new());
    thread::scope(|scope| {
        for _ in 0..limit.min(items.len()) {
            scope.spawn(|| {
                while let Some(item) = items.get(next.fetch_add(1, Ordering::Relaxed)) {
                    if let Some(answer) = task(item) {
                        answers.lock().unwrap().push(answer);
                    }
                }
            });
        }
    });
    answers.into_inner().unwrap()
}

/// Other companions this PC can reach: its own private network(s), swept,
/// and its Tailscale devices. `{ url, name, following, network }` by name, then url.
fn discover() -> Vec<Value> {
    let own = own_hosts();
    let mut seen = HashSet::new();
    let mut targets = Vec::new();
    let mut add = |ip: Ipv4Addr, network: &str| {
        if !own.contains(&ip.to_string()) && seen.insert(ip) {
            targets.push((format!("http://{ip}:{PORT}"), network.to_string()));
        }
    };
    for entry in own_addresses() {
        for ip in sweep_candidates(std::slice::from_ref(&entry)) {
            add(ip, &entry.network);
        }
    }
    for ip in tailscale_peers() {
        add(ip, "Tailscale");
    }
    let mut found = in_parallel(&targets, DISCOVER_PARALLEL, |(base, network)| ping_room(base, network));
    let text = |room: &Value, key: &str| room.get(key).and_then(Value::as_str).unwrap_or_default().to_string();
    found.sort_by(|a, b| text(a, "name").cmp(&text(b, "name")).then_with(|| text(a, "url").cmp(&text(b, "url"))));
    found
}

// ---- Windows Firewall --------------------------------------------------------
// Windows blocks inbound connections to an app until it is allowed, and the
// prompt it shows the first time pre-ticks only Private networks — on a
// Wi-Fi marked Public, other devices stay locked out. The desktop app can
// fix that from Settings: one elevated netsh, behind Windows' own
// administrator confirmation (the Node script has no executable of its own
// to allow, so its /api/lan says `firewall: false`).

/// Why the firewall rule wasn't added.
enum FirewallFailure {
    /// The administrator confirmation was declined.
    Cancelled,
    Failed(String),
}

/// cmd.exe's arguments: drop any older "MyRoom" rule, then allow `program`
/// in on TCP 13180 on Private and Public networks.
fn firewall_command(program: &Path, system: &Path) -> String {
    let netsh = system.join("netsh.exe");
    format!(
        "/c \"\"{netsh}\" advfirewall firewall delete rule name=\"MyRoom\" >nul 2>&1 & \"{netsh}\" advfirewall firewall add rule name=\"MyRoom\" dir=in action=allow program=\"{program}\" enable=yes profile=private,public protocol=TCP localport={PORT}\"",
        netsh = netsh.display(),
        program = program.display()
    )
}

/// `C:\Windows\System32` — where cmd.exe and netsh.exe are run from, by full
/// path. A bare "cmd.exe" is looked up in places this user can write to
/// (the app's own folder among them), and whatever answers is what the
/// administrator prompt would elevate.
fn system_directory() -> Option<PathBuf> {
    use windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW;
    let mut buffer = [0u16; 260];
    let length = unsafe { GetSystemDirectoryW(buffer.as_mut_ptr(), buffer.len() as u32) } as usize;
    (length > 0 && length < buffer.len()).then(|| PathBuf::from(String::from_utf16_lossy(&buffer[..length])))
}

/// Run `firewall_command` elevated and wait (up to a minute) for it. The
/// request thread blocks while Windows asks — every request has its own.
fn allow_through_firewall() -> Result<(), FirewallFailure> {
    use windows_sys::Win32::{
        Foundation::{CloseHandle, GetLastError, ERROR_CANCELLED, WAIT_OBJECT_0},
        System::Threading::{GetExitCodeProcess, WaitForSingleObject},
        UI::{
            Shell::{ShellExecuteExW, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW},
            WindowsAndMessaging::SW_HIDE,
        },
    };
    let program = std::env::current_exe().map_err(|error| FirewallFailure::Failed(error.to_string()))?;
    let system = system_directory().ok_or_else(|| FirewallFailure::Failed("couldn't find the Windows system folder".into()))?;
    let cmd = system.join("cmd.exe");
    let (verb, file, parameters) = (wide("runas"), wide(&cmd.display().to_string()), wide(&firewall_command(&program, &system)));
    let mut info = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS,
        lpVerb: verb.as_ptr(),
        lpFile: file.as_ptr(),
        lpParameters: parameters.as_ptr(),
        nShow: SW_HIDE,
        ..Default::default()
    };
    if unsafe { ShellExecuteExW(&mut info) } == 0 {
        let error = unsafe { GetLastError() };
        return Err(if error == ERROR_CANCELLED {
            FirewallFailure::Cancelled
        } else {
            FirewallFailure::Failed(format!("Windows couldn't start netsh (error {error})"))
        });
    }
    if info.hProcess.is_null() {
        return Err(FirewallFailure::Failed("Windows started netsh but gave no way to wait for it".into()));
    }
    let mut exit_code = 1u32;
    let finished = unsafe { WaitForSingleObject(info.hProcess, 60_000) } == WAIT_OBJECT_0
        && unsafe { GetExitCodeProcess(info.hProcess, &mut exit_code) } != 0;
    unsafe { CloseHandle(info.hProcess) };
    match (finished, exit_code) {
        (true, 0) => Ok(()),
        (true, code) => Err(FirewallFailure::Failed(format!("netsh couldn't add the firewall rule (exit code {code})"))),
        (false, _) => Err(FirewallFailure::Failed("netsh didn't finish within a minute".into())),
    }
}

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain(std::iter::once(0)).collect()
}

pub struct Store {
    /// collection name -> (entity id -> entity)
    data: Mutex<HashMap<String, Map<String, Value>>>,
    dirty: AtomicBool,
    path: PathBuf,
    /// companion.json next to the data file; shared with the Node server.
    config_file: PathBuf,
    /// The bundled web build the server hands out.
    dist: PathBuf,
    /// LAN sharing as the settings UI sees it (toggled live via /api/lan,
    /// which moves the server to match: `rebind`).
    lan: AtomicBool,
    /// The listener answering right now; None when another companion owns the port.
    listening: Mutex<Option<Listening>>,
    /// The sync password remote devices must present; None until sharing
    /// is first turned on (it is then kept across on/off toggles).
    password: Mutex<Option<String>>,
    /// Wrong guesses per remote address; cleared by a right one.
    failures: Mutex<HashMap<IpAddr, u32>>,
    /// The PC this one relays to, or None for its own data.
    follow: Mutex<Option<Follow>>,
    /// The file `/api/desktop-picture` serves (`desktop_picture_file`).
    desktop_picture: Option<PathBuf>,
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
    fn load(path: PathBuf, dist: PathBuf) -> Self {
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
                merged: follow.get("merged") == Some(&Value::Bool(true)),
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
            dist,
            lan: AtomicBool::new(lan),
            listening: Mutex::new(None),
            password: Mutex::new(password),
            failures: Mutex::new(HashMap::new()),
            follow: Mutex::new(follow),
            desktop_picture: desktop_picture_file(),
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
            Some(follow) => config.insert(
                "follow".into(),
                json!({ "url": follow.url, "password": follow.password, "merged": follow.merged }),
            ),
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
        // No password at all is not a guess: another PC's discovery sweep asks
        // without one, and must still get its answer in time.
        if bearer_token(request).is_none() {
            return (Auth::Required, None);
        }
        let count = failures.entry(peer).or_insert(0);
        *count += 1;
        if *count == FREE_GUESSES + 1 {
            eprintln!("[companion] repeated wrong sync passwords from {peer}");
        }
        (Auth::Required, (*count > FREE_GUESSES).then_some(THROTTLE))
    }

    /// `{ lan, urls, password?, name, addresses, port, firewall }` — the
    /// shape GET and POST /api/lan answer with. `addresses` always, sharing
    /// or not; `firewall` because this app can ask Windows (POST /api/firewall).
    fn lan_state(&self) -> Map<String, Value> {
        let lan = self.lan.load(Ordering::SeqCst);
        let addresses = own_addresses();
        let urls: Vec<String> = if lan { addresses.iter().map(|entry| format!("http://{}:{PORT}", entry.address)).collect() } else { vec![] };
        let mut state = Map::new();
        state.insert("lan".into(), Value::Bool(lan));
        state.insert("urls".into(), json!(urls));
        if let Some(password) = self.password.lock().unwrap().as_deref() {
            state.insert("password".into(), Value::String(password.to_string()));
        }
        state.insert("name".into(), Value::String(computer_name()));
        state.insert(
            "addresses".into(),
            addresses.iter().map(|entry| json!({ "address": entry.address.to_string(), "network": entry.network })).collect(),
        );
        state.insert("port".into(), json!(PORT));
        state.insert("firewall".into(), Value::Bool(true));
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
    let store = Arc::new(Store::load(data_file, dist));

    let saver = store.clone();
    thread::spawn(move || loop {
        thread::sleep(Duration::from_millis(300));
        saver.flush();
    });

    let address = bind_address(store.lan.load(Ordering::SeqCst));
    match listen(&store, address) {
        Ok(listening) => *store.listening.lock().unwrap() = Some(listening),
        Err(error) => {
            // The Node companion (or another instance) is serving - ride on it.
            eprintln!("[companion] not binding {address} ({error}); assuming a companion is already running");
        }
    }
    store
}

// ---- listening and rebinding -------------------------------------------------
// Off = localhost only (nothing on the network can see the server); on =
// 0.0.0.0, every network. Flipping sharing moves the server at once, a
// moment after the answer that flipped it has gone out.
//
// tiny_http can't do that on its own: dropping its `Server` strands
// whatever a kept-alive connection asks next (a browser reuses one for
// minutes, so Settings would hang right after the toggle), and on Windows
// its Drop can't even wake an accept thread listening on 0.0.0.0. So a
// listener is retired by hand, and the loop that served it keeps answering
// the connections it already has for as long as they last.
const REBIND_DELAY: Duration = Duration::from_millis(150);
const REBIND_ATTEMPTS: u32 = 5;

/// Where the server listens: every network while sharing, this PC only otherwise.
fn bind_address(lan: bool) -> SocketAddr {
    SocketAddr::from((if lan { [0, 0, 0, 0] } else { [127, 0, 0, 1] }, PORT))
}

/// One bound listener. Its loop outlives it (see `retire`).
struct Listening {
    /// The listening socket, as tiny_http's accept thread holds it.
    socket: RawSocket,
    port: u16,
    /// Signalled once the accept thread has stopped, closing the socket.
    closed: mpsc::Receiver<()>,
}

/// Bind `address` and answer everything that arrives on it.
fn listen(store: &Arc<Store>, address: SocketAddr) -> io::Result<Listening> {
    let listener = TcpListener::bind(address)?;
    let (socket, port) = (listener.as_raw_socket(), listener.local_addr()?.port());
    let server = Server::from_listener(listener, None).map_err(io::Error::other)?;
    let (closed_sender, closed) = mpsc::channel();
    let store = store.clone();
    thread::spawn(move || loop {
        match server.recv() {
            // One thread per request: a throttled password guess
            // waits on its own thread, never in the accept loop.
            Ok(request) => {
                let store = store.clone();
                thread::spawn(move || handle(request, &store));
            }
            // The accept thread stopped (retired, or the socket failed);
            // connections it already accepted still arrive here.
            Err(_) => {
                let _ = closed_sender.send(());
            }
        }
    });
    Ok(Listening { socket, port, closed })
}

impl Listening {
    /// Close the listening socket, waiting briefly until it is gone. The
    /// connections it already accepted go on being answered.
    fn retire(self) {
        // Stopped on its own already: the socket is gone, never touch it.
        if self.closed.try_recv().is_ok() {
            return;
        }
        // Non-blocking, the accept thread's next accept fails at once and it
        // exits, closing the socket; a connection of our own wakes it from
        // the accept it is blocked in (0.0.0.0 answers on 127.0.0.1 too).
        use windows_sys::Win32::Networking::WinSock::{ioctlsocket, FIONBIO};
        let mut non_blocking = 1u32;
        unsafe { ioctlsocket(self.socket as usize, FIONBIO, &mut non_blocking) };
        let loopback = SocketAddr::from(([127, 0, 0, 1], self.port));
        let _ = TcpStream::connect_timeout(&loopback, Duration::from_millis(500));
        if self.closed.recv_timeout(Duration::from_secs(2)).is_err() {
            eprintln!("[companion] the listener on port {} did not close", self.port);
            return;
        }
        // tiny_http reports the stop just before its thread drops the socket:
        // wait until the port no longer answers. A live listener on loopback
        // accepts at once, so a short timeout (Windows is slow to report a
        // refusal) means it is gone.
        for _ in 0..40 {
            if TcpStream::connect_timeout(&loopback, Duration::from_millis(50)).is_err() {
                return;
            }
            thread::sleep(Duration::from_millis(10));
        }
    }
}

/// Move the server to where sharing now wants it (`bind_address`).
fn rebind(store: &Arc<Store>) {
    let store = store.clone();
    thread::spawn(move || {
        // Let the answer that flipped sharing go out first.
        thread::sleep(REBIND_DELAY);
        // Held throughout, so two quick toggles rebind one after the other.
        let mut listening = store.listening.lock().unwrap();
        if let Some(current) = listening.take() {
            current.retire();
        }
        let address = bind_address(store.lan.load(Ordering::SeqCst));
        for attempt in 1..=REBIND_ATTEMPTS {
            match listen(&store, address) {
                Ok(next) => {
                    *listening = Some(next);
                    return;
                }
                Err(error) if attempt == REBIND_ATTEMPTS => {
                    eprintln!("[companion] could not listen on {address} ({error}); giving up until the app restarts");
                }
                Err(_) => thread::sleep(Duration::from_millis(250)),
            }
        }
    });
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
    let authorization = format!("Bearer {}", follow.password);
    let headers = [("Authorization", authorization.as_str()), (RELAY_HEADER, "1")];
    match http_exchange(&follow.url, &method, url, &headers, body.as_deref(), RELAY_TIMEOUT, RELAY_MAX_BYTES) {
        Err(_) => send_json(request, 502, json!({ "error": format!("couldn't reach the room on {}", follow.url) })),
        // Never relay a 401: the client would treat it as its own password
        // going stale. The follower's Settings shows the real reason instead.
        Ok((401 | 403, _)) => send_json(
            request,
            502,
            json!({ "error": format!("the room on {} refused the sync password — check it under Settings", follow.url) }),
        ),
        // The followed PC follows another itself now: a loop guard (508), or
        // the answer it gives a device that paired with it (409 "follows") —
        // which is for phones, never for this PC's own pages.
        Ok((508, _)) => send_json(
            request,
            502,
            json!({ "error": format!("the room on {} follows another PC — follow that one instead", follow.url) }),
        ),
        Ok((409, body)) if serde_json::from_slice::<Value>(&body).ok().and_then(|b| b.get("reason").cloned()) == Some(json!("follows")) => {
            send_json(
                request,
                502,
                json!({ "error": format!("the room on {} follows another PC — follow that one instead", follow.url) }),
            )
        }
        Ok((status, body)) => {
            let response = Response::from_data(body)
                .with_status_code(status)
                .with_header(Header::from_bytes(&b"content-type"[..], &b"application/json; charset=utf-8"[..]).unwrap())
                .with_header(Header::from_bytes(&b"cache-control"[..], &b"no-store"[..]).unwrap());
            let _ = request.respond(cors(response));
        }
    }
}

/// This PC's own records, added to the room on `target` (its sync code
/// `key`): every record that room lacks, collection by collection, by id.
/// Never its settings — that room's look and choices stay its own — and
/// never a record it already has: an id both hold is one record, and the
/// other room's copy stands. Made of requests every companion answers
/// (`/api/data`, a merging `/api/import`), so the other PC needs no update.
/// Returns how many records went over. Same as Node's `mergeInto`.
fn merge_into(store: &Store, target: &str, key: &str) -> Result<usize, (&'static str, String)> {
    let authorization = format!("Bearer {key}");
    let headers = [("Authorization", authorization.as_str())];
    let failed = |what: String| ("merge-failed", what);
    let (status, body) = http_exchange(target, "GET", "/api/data", &headers, None, MERGE_TIMEOUT, RELAY_MAX_BYTES)
        .map_err(|error| ("unreachable", format!("couldn't read the room on {target}: {error}")))?;
    if status != 200 {
        return Err(failed(format!("the room on {target} answered {status} when asked for its data")));
    }
    let theirs: Value = serde_json::from_slice(&body).map_err(|_| failed(format!("the room on {target} sent data that isn't JSON")))?;
    let empty = Map::new();
    let their_collections = theirs.get("collections").and_then(Value::as_object).unwrap_or(&empty);
    let (payload, count) = {
        let data = store.data.lock().unwrap();
        records_they_lack(&data, their_collections)
    };
    if count == 0 {
        return Ok(0);
    }
    let mut payload = payload;
    // Schedule's starter categories, seeded on each PC under random ids
    // before 0.1.7, would now be there twice: have that room's boot fold
    // the copies again (its migration flag says it already did).
    if payload.contains_key("schedule.categories") {
        if let Some(marker) = fold_again_marker(their_collections) {
            payload.insert(SETTINGS_COLLECTION.to_string(), json!([marker]));
        }
    }
    let upload = serde_json::to_vec(&json!({ "collections": payload, "mode": "merge" })).unwrap_or_default();
    let (status, _) = http_exchange(target, "POST", "/api/import", &headers, Some(&upload), MERGE_TIMEOUT, 64 * 1024)
        .map_err(|error| ("unreachable", format!("couldn't write to the room on {target}: {error}")))?;
    if status != 200 {
        return Err(failed(format!("the room on {target} answered {status} when given this PC's records")));
    }
    Ok(count)
}

/// What a merge sends: of `ours`, each collection's records whose ids
/// `theirs` lacks — settings never — and how many that is.
fn records_they_lack(ours: &HashMap<String, Map<String, Value>>, theirs: &Map<String, Value>) -> (Map<String, Value>, usize) {
    let mut payload = Map::new();
    let mut count = 0;
    for (name, rows) in ours {
        if name == SETTINGS_COLLECTION || !valid_name(name) {
            continue;
        }
        let present: HashSet<&str> = theirs
            .get(name)
            .and_then(Value::as_array)
            .map(|rows| rows.iter().filter_map(|row| row.get("id").and_then(Value::as_str)).collect())
            .unwrap_or_default();
        let fresh: Vec<Value> = rows.iter().filter(|(id, _)| !present.contains(id.as_str())).map(|(_, row)| row.clone()).collect();
        if !fresh.is_empty() {
            count += fresh.len();
            payload.insert(name.clone(), Value::Array(fresh));
        }
    }
    (payload, count)
}

/// That room's `migrations` settings record (the one its reads resolve:
/// the newest), with the fold of Schedule's starter copies marked not done.
fn fold_again_marker(theirs: &Map<String, Value>) -> Option<Value> {
    let markers = theirs.get(SETTINGS_COLLECTION)?.as_array()?;
    let newest = markers
        .iter()
        .filter(|row| row.get("scope").and_then(Value::as_str) == Some("migrations"))
        .max_by(|a, b| {
            let at = |row: &Value| row.get("updatedAt").and_then(Value::as_str).unwrap_or("").to_string();
            at(a).cmp(&at(b))
        })?;
    let mut marker = newest.clone();
    marker.get_mut("values")?.as_object_mut()?.insert("foldScheduleSeedCopies".into(), Value::Bool(false));
    Some(marker)
}

fn handle(request: Request, store: &Arc<Store>) {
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
        handle_static(request, &store.dist, &pathname);
    }
}

fn handle_api(mut request: Request, store: &Arc<Store>, pathname: &str, url: &str) {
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
    // password, and reveals nothing but "a MyRoom companion lives here, on
    // this PC" — the name another PC's sweep lists it by.
    if pathname == "/api/ping" && method == Method::Get {
        let following = store.follow.lock().unwrap().is_some();
        return send_json(
            request,
            200,
            json!({ "ok": true, "app": "myroom-companion", "version": 1, "auth": auth.as_str(), "following": following, "name": computer_name() }),
        );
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
        // Copy the target out so the lock never waits on a slow upstream.
        let current = store.follow.lock().unwrap().clone();
        let Some(current) = current else { return send_json(request, 200, json!({ "url": null })) };
        // Not just "is it there": a PC that answers but turns the stored code
        // away (its code changed) or now shows another room needs different
        // advice from one that is off. Same as Node.
        let (problem, name) = match probe_upstream(&current.url, &current.password, FOLLOW_CHECK_TIMEOUT) {
            Err((reason, _)) => (Some(reason), None),
            Ok(probe) => {
                let problem = match probe.auth.as_str() {
                    "required" => Some("wrong-password"),
                    "off" => Some("sharing-off"),
                    _ if probe.following => Some("is-follower"),
                    _ => None,
                };
                (problem, probe.name)
            }
        };
        let mut answer = json!({ "url": current.url, "reachable": problem.is_none(), "merged": current.merged });
        if let Some(name) = name {
            answer["name"] = json!(name);
        }
        if let Some(problem) = problem {
            answer["problem"] = json!(problem);
        }
        return send_json(request, 200, answer);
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
        // Every refusal says which kind it is, so Settings can give the right advice.
        let refuse = |request: Request, status: u16, reason: &str, error: &str| send_json(request, status, json!({ "error": error, "reason": reason }));
        let Some(target) = body.get("url").and_then(Value::as_str).and_then(normalize_follow_url) else {
            return refuse(request, 400, "bad-address", "enter the other PC's address, like 192.168.1.20");
        };
        let Some(key) = body.get("password").and_then(Value::as_str).and_then(normalize_password) else {
            return refuse(request, 400, "bad-password", &format!("password must be {PASSWORD_RULE}"));
        };
        if is_self(&target) {
            return refuse(request, 400, "self", "that's this PC — enter the other one's address");
        }
        return match probe_upstream(&target, &key, FOLLOW_TIMEOUT) {
            Err((reason, error)) => refuse(request, 502, reason, &error),
            Ok(probe) if probe.auth == "required" => refuse(request, 401, "wrong-password", "that PC's sync password didn't match"),
            Ok(probe) if probe.auth == "off" => refuse(request, 409, "sharing-off", "sharing is switched off on that PC"),
            Ok(probe) if probe.following => {
                refuse(request, 409, "is-follower", "that PC follows another room itself — join that one instead")
            }
            Ok(probe) => {
                // Asked to: this PC's own records go into that room first, and a
                // merge that fails leaves this PC as it was.
                let merged = if body.get("merge") == Some(&Value::Bool(true)) {
                    match merge_into(store, &target, &key) {
                        Ok(count) => Some(count),
                        Err((reason, error)) => return refuse(request, 502, reason, &error),
                    }
                } else {
                    None
                };
                *store.follow.lock().unwrap() = Some(Follow { url: target.clone(), password: key, merged: merged.is_some() });
                store.save_config();
                let mut answer = json!({ "url": target });
                if let Some(name) = probe.name {
                    answer["name"] = json!(name);
                }
                if let Some(count) = merged {
                    answer["merged"] = json!(count);
                }
                send_json(request, 200, answer)
            }
        };
    }
    if pathname == "/api/follow/merge" && !local {
        return send_json(request, 403, json!({ "error": "following is managed on this PC" }));
    }
    if pathname == "/api/follow/merge" && method == Method::Post {
        // Already following: add this PC's own records to that room now.
        let current = store.follow.lock().unwrap().clone();
        let Some(current) = current else {
            return send_json(request, 409, json!({ "error": "this PC shows its own room", "reason": "not-following" }));
        };
        if current.merged {
            return send_json(
                request,
                409,
                json!({ "error": "this PC's own room was added to that one already", "reason": "already-merged" }),
            );
        }
        return match merge_into(store, &current.url, &current.password) {
            Ok(count) => {
                if let Some(follow) = store.follow.lock().unwrap().as_mut() {
                    follow.merged = true;
                }
                store.save_config();
                send_json(request, 200, json!({ "merged": count }))
            }
            Err((reason, error)) => send_json(request, 502, json!({ "error": error, "reason": reason })),
        };
    }
    if pathname == "/api/discover" && !local {
        return send_json(request, 403, json!({ "error": "looking for other PCs is done on this PC" }));
    }
    if pathname == "/api/discover" && method == Method::Get {
        return send_json(request, 200, json!({ "found": discover() }));
    }
    // Before the password gates and never relayed: this PC's own desktop,
    // for this PC's own pages.
    let query = url.split_once('?').map_or("", |(_, query)| query);
    let if_none_match = header(&request, "if-none-match");
    let picture = store.desktop_picture.as_deref();
    if let Some(answer) = desktop_picture_answer(local, &method, pathname, query, if_none_match, picture) {
        return send_picture(request, answer);
    }
    if pathname == "/api/firewall" && !local {
        return send_json(request, 403, json!({ "error": "the firewall is managed on this PC" }));
    }
    // A page in a sandboxed iframe says Origin: null too, and could make a
    // Windows administrator prompt appear out of nowhere. Only MyRoom's own
    // pages (and extensions) may ask; the button lives in the app window.
    if pathname == "/api/firewall" && header(&request, "origin") == Some("null") {
        return send_json(request, 403, json!({ "error": "open MyRoom's own window to allow it through the firewall" }));
    }
    if pathname == "/api/firewall" && method == Method::Post {
        return match allow_through_firewall() {
            Ok(()) => send_json(request, 200, json!({ "ok": true })),
            Err(FirewallFailure::Cancelled) => {
                send_json(request, 409, json!({ "error": "Windows didn't get permission", "reason": "cancelled" }))
            }
            Err(FirewallFailure::Failed(error)) => send_json(request, 500, json!({ "error": error, "reason": "failed" })),
        };
    }
    if pathname == "/api/lan" && method == Method::Post {
        let body = match read_body(&mut request) {
            Ok(body) => body,
            Err(error) => return send_json(request, 400, json!({ "error": error })),
        };
        let field = |name: &str| body.as_ref().and_then(|b| b.get(name));
        let switched = {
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
            // Absent `lan` keeps the current flag; a password change is live
            // as it is, a flag change moves the server (below).
            let previous = store.lan.load(Ordering::SeqCst);
            let next_lan = field("lan").and_then(Value::as_bool).unwrap_or(previous);
            if next_lan && password.is_none() {
                *password = Some(generate_password());
            }
            store.lan.store(next_lan, Ordering::SeqCst);
            next_lan != previous
        };
        store.save_config();
        send_json(request, 200, Value::Object(store.lan_state()));
        // Answered first; then onto the new address.
        if switched {
            rebind(store);
        }
        return;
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
                return send_json(
                    request,
                    409,
                    json!({
                        "error": "this PC follows another room — pair with that PC instead",
                        "reason": "follows",
                        "follow": follow.url,
                    }),
                );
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

// ---- the desktop picture ----------------------------------------------------
// Clear mode shows the room's modules over the desktop's own wallpaper. A
// page that cannot see through to the desktop (the new tab, Wallpaper
// Engine, a window) borrows the picture instead: the file Windows keeps of
// what the desktop shows, rewritten when Spotlight fetches a photo, a
// slideshow steps on or a picture is set. Read-only, never relayed, and
// only for callers on this PC — the same contract as the Node server.

/// `TranscodedWallpaper`, Windows' own copy of the desktop picture;
/// MYROOM_DESKTOP_PICTURE names another file (tests, verification).
fn desktop_picture_file() -> Option<PathBuf> {
    if let Some(file) = std::env::var_os("MYROOM_DESKTOP_PICTURE") {
        return Some(PathBuf::from(file));
    }
    let appdata = PathBuf::from(std::env::var_os("APPDATA")?);
    Some(appdata.join("Microsoft").join("Windows").join("Themes").join("TranscodedWallpaper"))
}

/// A picture's content type, by its first bytes: the formats browsers
/// draw. Anything else (JPEG XR, HDR) is no picture to a page.
fn sniff_picture(head: &[u8]) -> Option<&'static str> {
    if head.starts_with(&[0xff, 0xd8, 0xff]) {
        Some("image/jpeg")
    } else if head.starts_with(&[0x89, b'P', b'N', b'G']) {
        Some("image/png")
    } else if head.starts_with(b"BM") {
        Some("image/bmp")
    } else if head.len() >= 12 && head.starts_with(b"RIFF") && &head[8..12] == b"WEBP" {
        Some("image/webp")
    } else {
        None
    }
}

/// `<mtime in whole ms since 1970>-<size in bytes>`: what changes when Windows rewrites the file.
fn picture_version(modified_ms: u128, size: u64) -> String {
    format!("{modified_ms}-{size}")
}

/// The picture opened for reading from the start, with its version and
/// content type — all from the one handle, so the version names the bytes
/// served. `None`: no file, an empty one, or a format browsers don't draw.
fn open_desktop_picture(file: &Path) -> Option<(fs::File, String, &'static str)> {
    use std::io::{Seek, SeekFrom};
    let mut opened = fs::File::open(file).ok()?;
    let meta = opened.metadata().ok()?;
    if !meta.is_file() || meta.len() == 0 {
        return None;
    }
    let mut head = Vec::with_capacity(12);
    (&mut opened).take(12).read_to_end(&mut head).ok()?;
    let kind = sniff_picture(&head)?;
    opened.seek(SeekFrom::Start(0)).ok()?;
    let modified = meta.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis();
    Some((opened, picture_version(modified, meta.len()), kind))
}

/// The rest of an opened picture, read whole, and whether the read is the
/// version it was opened as: as many bytes as its size said, and still that
/// size and time once read. A read that raced Windows rewriting the file
/// in place is not.
fn read_desktop_picture(mut file: fs::File, version: &str) -> Option<(Vec<u8>, bool)> {
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes).ok()?;
    let meta = file.metadata().ok()?;
    let modified = meta.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis();
    let settled = bytes.len() as u64 == meta.len() && picture_version(modified, meta.len()) == version;
    Some((bytes, settled))
}

/// What the desktop-picture routes answer, before it is sent.
#[derive(Debug)]
enum PictureAnswer {
    /// Sent like every other JSON answer (`no-store`).
    Json(u16, Value),
    /// The picture itself; `immutable` when the caller named its version.
    /// A read that raced a rewrite goes without an `etag`, so it is never
    /// revalidated into staying, and never `immutable`.
    Image { bytes: Vec<u8>, etag: Option<String>, immutable: bool, kind: &'static str },
    /// 304: the caller has this version already.
    NotModified { etag: String, immutable: bool },
}

/// `GET /api/desktop-picture` → `{ available, version, type }`, and
/// `GET|HEAD /api/desktop-picture/image[?v=<version>]` → the picture. `None`
/// for any other route or method (they go on to the usual 404). Only
/// callers on this PC: anyone else gets 403, password or not.
fn desktop_picture_answer(
    local: bool,
    method: &Method,
    pathname: &str,
    query: &str,
    if_none_match: Option<&str>,
    file: Option<&Path>,
) -> Option<PictureAnswer> {
    let image = match pathname {
        "/api/desktop-picture" => false,
        "/api/desktop-picture/image" => true,
        _ => return None,
    };
    if !local {
        return Some(PictureAnswer::Json(403, json!({ "error": "the desktop picture stays on its own PC" })));
    }
    let picture = || file.and_then(open_desktop_picture);
    match (image, method) {
        (false, Method::Get) => Some(PictureAnswer::Json(
            200,
            match picture() {
                Some((_, version, kind)) => json!({ "available": true, "version": version, "type": kind }),
                None => json!({ "available": false }),
            },
        )),
        (true, Method::Get | Method::Head) => {
            let Some((file, version, kind)) = picture() else {
                return Some(PictureAnswer::Json(404, json!({ "error": "no desktop picture" })));
            };
            let immutable = query_value(query, "v").is_some_and(|asked| asked == version);
            let etag = format!("\"{version}\"");
            if if_none_match.is_some_and(|tags| etag_matches(tags, &etag)) {
                return Some(PictureAnswer::NotModified { etag, immutable });
            }
            let Some((bytes, settled)) = read_desktop_picture(file, &version) else {
                return Some(PictureAnswer::Json(404, json!({ "error": "no desktop picture" })));
            };
            Some(PictureAnswer::Image { bytes, etag: settled.then_some(etag), immutable: immutable && settled, kind })
        }
        _ => None,
    }
}

/// Whether an `If-None-Match` list names this entity tag (weak or strong), or is `*`.
fn etag_matches(if_none_match: &str, etag: &str) -> bool {
    if_none_match.split(',').map(str::trim).any(|tag| tag == "*" || tag.trim_start_matches("W/") == etag)
}

/// One query parameter, decoded.
fn query_value(query: &str, name: &str) -> Option<String> {
    query.split('&').find_map(|pair| {
        let (key, value) = pair.split_once('=').unwrap_or((pair, ""));
        (percent_decode(key) == name).then(|| percent_decode(value))
    })
}

fn send_picture(request: Request, answer: PictureAnswer) {
    let caching = |immutable: bool| if immutable { "private, max-age=31536000, immutable" } else { "no-cache" };
    let field = |name: &str, value: &str| Header::from_bytes(name.as_bytes(), value.as_bytes()).unwrap();
    match answer {
        PictureAnswer::Json(status, body) => send_json(request, status, body),
        PictureAnswer::Image { bytes, etag, immutable, kind } => {
            // Read from the handle the version was taken from, and sent with
            // its length (a HEAD says how big it is).
            let mut response = Response::from_data(bytes)
                .with_chunked_threshold(usize::MAX)
                .with_header(field("content-type", kind))
                .with_header(field("cache-control", caching(immutable)));
            if let Some(etag) = etag {
                response = response.with_header(field("etag", &etag));
            }
            let _ = request.respond(cors(response));
        }
        PictureAnswer::NotModified { etag, immutable } => {
            let response = Response::empty(304)
                .with_header(field("etag", &etag))
                .with_header(field("cache-control", caching(immutable)));
            let _ = request.respond(cors(response));
        }
    }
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
        assert!(!is_relayed("/api/follow/merge"));
    }

    #[test]
    fn a_merge_sends_what_the_other_room_lacks_and_never_settings() {
        let table = |rows: &[(&str, &str)]| -> Map<String, Value> {
            rows.iter().map(|(id, title)| (id.to_string(), json!({ "id": id, "title": title }))).collect()
        };
        let mut ours = HashMap::new();
        ours.insert("ideas.ideas".to_string(), table(&[("a", "mine"), ("b", "both")]));
        ours.insert("tasks.tasks".to_string(), table(&[("t", "only here")]));
        ours.insert(SETTINGS_COLLECTION.to_string(), table(&[("app", "my look")]));
        ours.insert("schedule.categories".to_string(), table(&[("seed-sleep", "Sleep")]));
        let theirs = json!({
            "ideas.ideas": [{ "id": "b", "title": "theirs wins" }, { "id": "z", "title": "theirs only" }],
            "schedule.categories": [{ "id": "seed-sleep", "title": "Sleep" }],
            SETTINGS_COLLECTION: [],
        });
        let (payload, count) = records_they_lack(&ours, theirs.as_object().unwrap());
        assert_eq!(count, 2);
        assert_eq!(payload["ideas.ideas"], json!([{ "id": "a", "title": "mine" }]));
        assert_eq!(payload["tasks.tasks"], json!([{ "id": "t", "title": "only here" }]));
        assert!(!payload.contains_key(SETTINGS_COLLECTION));
        assert!(!payload.contains_key("schedule.categories"), "a seed both rooms hold is one record");
    }

    #[test]
    fn a_merge_asks_the_newest_migrations_marker_to_fold_again() {
        let theirs = json!({ SETTINGS_COLLECTION: [
            { "id": "old", "scope": "migrations", "updatedAt": "2026-07-01T00:00:00.000Z", "values": { "sleepToSchedule": true } },
            { "id": "migrations", "scope": "migrations", "updatedAt": "2026-10-08T00:00:00.000Z",
              "values": { "sleepToSchedule": true, "foldScheduleSeedCopies": true } },
            { "id": "app", "scope": "app", "updatedAt": "2026-10-09T00:00:00.000Z", "values": {} },
        ] });
        let marker = fold_again_marker(theirs.as_object().unwrap()).unwrap();
        assert_eq!(marker["id"], "migrations");
        assert_eq!(marker["values"], json!({ "sleepToSchedule": true, "foldScheduleSeedCopies": false }));
        assert_eq!(fold_again_marker(json!({}).as_object().unwrap()), None);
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

    /// A store in a fresh temp folder, sharing `lan`, password `k7mq-x2pd`.
    fn temp_store(name: &str, lan: bool) -> (PathBuf, Arc<Store>) {
        let dir = std::env::temp_dir().join(format!("myroom-{name}-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("companion.json"), json!({ "lan": lan, "password": "k7mq-x2pd" }).to_string()).unwrap();
        let store = Arc::new(Store::load(dir.join("data.json"), dir.clone()));
        (dir, store)
    }

    fn remote_request(bearer: Option<&str>) -> Request {
        let mut request = tiny_http::TestRequest::new().with_remote_addr("192.168.1.50:50000".parse().unwrap()).with_path("/api/ping");
        if let Some(bearer) = bearer {
            request = request.with_header(Header::from_bytes(&b"authorization"[..], format!("Bearer {bearer}").as_bytes()).unwrap());
        }
        request.into()
    }

    #[test]
    fn never_counts_asking_without_a_password_as_a_guess() {
        let (dir, store) = temp_store("guesses", true);
        for _ in 0..FREE_GUESSES + 3 {
            let (auth, wait) = store.authorize(&remote_request(None));
            assert!(auth == Auth::Required && wait.is_none());
        }
        assert!(store.failures.lock().unwrap().is_empty());
        for guess in 1..=FREE_GUESSES + 1 {
            let (auth, wait) = store.authorize(&remote_request(Some("wrong-guess")));
            assert!(auth == Auth::Required);
            assert_eq!(wait.is_some(), guess > FREE_GUESSES, "guess {guess}");
        }
        let (auth, _) = store.authorize(&remote_request(Some("k7mq-x2pd")));
        assert!(auth == Auth::Ok);
        fs::remove_dir_all(&dir).unwrap();
    }

    fn own(address: &str, prefix: u8) -> OwnAddress {
        OwnAddress { address: address.parse().unwrap(), network: "Wi-Fi".into(), prefix }
    }

    #[test]
    fn orders_home_ranges_first_and_tailscale_last() {
        let wsl = OwnAddress { address: "172.20.160.1".parse().unwrap(), network: "vEthernet (WSL)".into(), prefix: 20 };
        let ranked = sorted_by_rank(vec![
            own("100.65.169.29", 32),
            wsl,
            own("172.20.0.5", 16),
            own("130.64.2.3", 16),
            own("10.0.5.7", 16),
            own("192.168.1.204", 24),
            own("192.168.56.1", 24),
        ]);
        let order: Vec<String> = ranked.iter().map(|entry| entry.address.to_string()).collect();
        // WSL's switch is inside this PC: last, behind even Tailscale.
        assert_eq!(order, ["192.168.1.204", "192.168.56.1", "10.0.5.7", "172.20.0.5", "130.64.2.3", "100.65.169.29", "172.20.160.1"]);
    }

    #[test]
    fn never_sweeps_a_virtual_switch_inside_this_pc() {
        for network in ["vEthernet (WSL)", "vEthernet (Default Switch)", "VirtualBox Host-Only Network", "VMware Network Adapter VMnet8"] {
            let entry = OwnAddress { address: "192.168.56.1".parse().unwrap(), network: network.into(), prefix: 24 };
            assert!(sweep_candidates(&[entry]).is_empty(), "{network}");
        }
        assert!(!is_virtual_adapter("Wi-Fi"));
        assert!(!is_virtual_adapter("Ethernet 2"));
    }

    #[test]
    fn sweeps_every_host_of_a_home_subnet_but_this_pc() {
        let hosts = sweep_candidates(&[own("192.168.1.204", 24)]);
        assert_eq!(hosts.len(), 253);
        for skipped in ["192.168.1.0", "192.168.1.255", "192.168.1.204"] {
            assert!(!hosts.contains(&skipped.parse().unwrap()), "{skipped}");
        }
    }

    #[test]
    fn narrows_a_bigger_subnet_to_the_24_around_this_pc() {
        let expected: Vec<Ipv4Addr> = (1..=254).filter(|host| *host != 7).map(|host| Ipv4Addr::new(10, 0, 5, host)).collect();
        assert_eq!(sweep_candidates(&[own("10.0.5.7", 16)]), expected);
    }

    #[test]
    fn never_sweeps_point_to_point_self_assigned_or_public_networks() {
        assert!(sweep_candidates(&[own("100.65.169.29", 32)]).is_empty());
        assert!(sweep_candidates(&[own("192.168.1.5", 31)]).is_empty());
        assert!(sweep_candidates(&[own("169.254.3.4", 16)]).is_empty());
        assert!(sweep_candidates(&[own("130.64.2.3", 24)]).is_empty());
        assert_eq!(sweep_candidates(&[own("192.168.1.5", 30)]), [Ipv4Addr::new(192, 168, 1, 6)]);
    }

    #[test]
    fn lists_this_pcs_own_addresses_without_loopback_or_self_assigned() {
        for entry in own_addresses() {
            assert!(!entry.address.is_loopback() && !entry.address.is_link_local(), "{entry:?}");
            assert!(!entry.network.is_empty() && entry.prefix <= 32, "{entry:?}");
        }
        assert!(own_hosts().contains("127.0.0.1"));
    }

    #[test]
    fn describes_sharing_with_this_pcs_name_addresses_and_the_firewall_helper() {
        let (dir, store) = temp_store("lan-state", true);
        let state = Value::Object(store.lan_state());
        fs::remove_dir_all(&dir).unwrap();
        assert_eq!(state["lan"], true);
        assert_eq!(state["password"], "k7mq-x2pd");
        assert_eq!(state["port"], 13180);
        assert_eq!(state["firewall"], true);
        assert!(state["name"].as_str().is_some_and(|name| !name.is_empty()));
        assert!(state.get("restart").is_none());
        let addresses = state["addresses"].as_array().unwrap();
        let urls = state["urls"].as_array().unwrap();
        assert_eq!(urls.len(), addresses.len());
        for (url, entry) in urls.iter().zip(addresses) {
            assert_eq!(url.as_str().unwrap(), format!("http://{}:13180", entry["address"].as_str().unwrap()));
            assert!(entry["network"].is_string());
        }
    }

    #[test]
    fn reads_the_ipv4_address_of_each_online_tailscale_device() {
        let me = 7455699747547798u64;
        let status = json!({ "Self": { "UserID": me }, "Peer": {
            "a": { "Online": true, "UserID": me, "TailscaleIPs": ["fd7a:115c:a1e0::1", "100.101.102.103"] },
            "b": { "Online": false, "UserID": me, "TailscaleIPs": ["100.64.0.2"] },
            "c": { "Online": true, "UserID": me, "TailscaleIPs": ["fd7a:115c:a1e0::3"] },
            "d": { "Online": true, "UserID": 1234, "TailscaleIPs": ["100.70.1.2"] },
            "e": { "Online": true, "UserID": me, "ShareeNode": true, "TailscaleIPs": ["100.70.1.3"] },
        }});
        // Only this user's own devices: not a colleague's (d), not a node shared in (e).
        assert_eq!(tailscale_peer_addresses(&status), [Ipv4Addr::new(100, 101, 102, 103)]);
        assert!(tailscale_peer_addresses(&json!({})).is_empty());
        assert!(tailscale_peer_addresses(&json!({ "Peer": status["Peer"] })).is_empty());
    }

    #[test]
    fn a_ping_that_drips_or_never_ends_is_cut_off() {
        // One byte every 200 ms: each read returns inside a per-read
        // timeout, so only the overall deadline can stop it.
        let dripper = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", dripper.local_addr().unwrap());
        thread::spawn(move || {
            if let Ok((mut stream, _)) = dripper.accept() {
                let _ = stream.write_all(b"HTTP/1.1 200 OK\r\n\r\n");
                for _ in 0..100 {
                    if stream.write_all(b"x").is_err() {
                        break;
                    }
                    thread::sleep(Duration::from_millis(200));
                }
            }
        });
        let started = Instant::now();
        assert!(http_exchange(&base, "GET", "/api/ping", &[], None, Duration::from_millis(700), PING_MAX_BYTES).is_err());
        assert!(started.elapsed() < Duration::from_secs(2), "took {:?}", started.elapsed());

        // An endless stream: the size cap stops it long before memory does.
        let flood = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", flood.local_addr().unwrap());
        thread::spawn(move || {
            if let Ok((mut stream, _)) = flood.accept() {
                let block = [b'x'; 64 * 1024];
                while stream.write_all(&block).is_ok() {}
            }
        });
        assert!(http_exchange(&base, "GET", "/api/ping", &[], None, Duration::from_secs(5), PING_MAX_BYTES).is_err());
    }

    /// A one-request HTTP server on a free loopback port that answers `body`;
    /// joining it gives back the request it got.
    fn answer_once(body: &'static str) -> (String, thread::JoinHandle<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut request = Vec::new();
            let mut chunk = [0u8; 1024];
            while !request.windows(4).any(|window| window == b"\r\n\r\n") {
                let read = stream.read(&mut chunk).unwrap();
                if read == 0 {
                    break;
                }
                request.extend_from_slice(&chunk[..read]);
            }
            let length = body.len();
            write!(stream, "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: {length}\r\nconnection: close\r\n\r\n{body}").unwrap();
            String::from_utf8_lossy(&request).into_owned()
        });
        (base, server)
    }

    #[test]
    fn a_discovery_ping_finds_a_companion_without_sending_a_password() {
        let (base, server) = answer_once(r#"{"ok":true,"app":"myroom-companion","version":1,"auth":"required","following":false,"name":"STUDY-PC"}"#);
        let room = ping_room(&base, "Wi-Fi");
        let request = server.join().unwrap();
        assert!(request.starts_with("GET /api/ping HTTP/1.1\r\n"), "{request}");
        assert!(!request.to_ascii_lowercase().contains("authorization"), "{request}");
        assert!(!request.to_ascii_lowercase().contains(RELAY_HEADER), "{request}");
        assert_eq!(room, Some(json!({ "url": base, "name": "STUDY-PC", "following": false, "network": "Wi-Fi" })));
    }

    #[test]
    fn a_discovery_ping_names_a_nameless_companion_by_its_address() {
        let (base, server) = answer_once(r#"{"app":"myroom-companion","following":true,"name":""}"#);
        let room = ping_room(&base, "Tailscale").unwrap();
        server.join().unwrap();
        assert_eq!(room["name"], "127.0.0.1");
        assert_eq!(room["following"], true);
        assert_eq!(room["network"], "Tailscale");
    }

    #[test]
    fn a_discovery_ping_passes_over_anything_else() {
        let (base, server) = answer_once(r#"{"app":"printer-status","name":"PRINTER"}"#);
        assert_eq!(ping_room(&base, "Wi-Fi"), None);
        server.join().unwrap();
    }

    #[test]
    fn a_discovery_ping_gives_up_on_a_silent_host() {
        // Connects (the backlog accepts), never answers.
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let started = Instant::now();
        assert_eq!(ping_room(&base, "Wi-Fi"), None);
        assert!(started.elapsed() < Duration::from_millis(1500), "{:?}", started.elapsed());
        drop(listener);
    }

    /// One whole HTTP answer from a kept-alive connection.
    fn read_answer(stream: &mut TcpStream) -> String {
        let mut raw = Vec::new();
        let mut chunk = [0u8; 4096];
        loop {
            let read = stream.read(&mut chunk).unwrap();
            raw.extend_from_slice(&chunk[..read]);
            let text = String::from_utf8_lossy(&raw).into_owned();
            if let Some((head, body)) = text.split_once("\r\n\r\n") {
                let length = head.lines().find_map(|line| {
                    let line = line.to_ascii_lowercase();
                    line.strip_prefix("content-length:")?.trim().parse::<usize>().ok()
                });
                if length.is_some_and(|length| body.len() >= length) {
                    return text;
                }
            }
            if read == 0 {
                return text;
            }
        }
    }

    #[test]
    fn a_retired_listener_frees_its_port_and_still_answers_open_connections() {
        let (dir, store) = temp_store("retire", false);
        let listening = listen(&store, "127.0.0.1:0".parse().unwrap()).unwrap();
        let port = listening.port;
        let ping = format!("GET /api/ping HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\r\n");
        let mut kept_alive = TcpStream::connect(("127.0.0.1", port)).unwrap();
        kept_alive.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
        kept_alive.write_all(ping.as_bytes()).unwrap();
        assert!(read_answer(&mut kept_alive).contains("myroom-companion"));

        listening.retire();
        // The same address binds again: the old socket is really closed...
        let rebound = TcpListener::bind(("127.0.0.1", port));
        // ...and the connection a browser would reuse still gets its answer.
        kept_alive.write_all(ping.as_bytes()).unwrap();
        let answer = read_answer(&mut kept_alive);
        fs::remove_dir_all(&dir).unwrap();
        assert!(rebound.is_ok(), "{rebound:?}");
        assert!(answer.contains("myroom-companion"), "{answer}");
    }

    #[test]
    fn asks_netsh_for_one_rule_for_this_executable() {
        let command = firewall_command(Path::new(r"C:\Program Files\MyRoom\myroom-desktop.exe"), Path::new(r"C:\Windows\System32"));
        // cmd /c strips the outer pair of quotes and runs what is inside, so
        // netsh is named by its full path, never looked up.
        assert_eq!(
            command,
            concat!(
                r#"/c ""C:\Windows\System32\netsh.exe" advfirewall firewall delete rule name="MyRoom" >nul 2>&1 & "#,
                r#""C:\Windows\System32\netsh.exe" advfirewall firewall add rule name="MyRoom" dir=in action=allow "#,
                r#"program="C:\Program Files\MyRoom\myroom-desktop.exe" enable=yes profile=private,public protocol=TCP localport=13180""#,
            )
        );
    }

    #[test]
    fn finds_the_windows_system_folder_for_the_elevated_helper() {
        let system = system_directory().expect("a system folder");
        assert!(system.join("cmd.exe").is_file(), "{}", system.display());
        assert!(system.join("netsh.exe").is_file(), "{}", system.display());
    }

    // ---- the desktop picture ----

    const JPEG: &[u8] = &[0xff, 0xd8, 0xff, 0xe0, 0, 0x10, b'J', b'F', b'I', b'F', 0, 1, 1, 0];
    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, b'I', b'H', b'D', b'R'];

    /// A picture file in a fresh temp folder.
    fn temp_picture(name: &str, bytes: &[u8]) -> (PathBuf, PathBuf) {
        let dir = std::env::temp_dir().join(format!("myroom-picture-{name}-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let file = dir.join("TranscodedWallpaper");
        fs::write(&file, bytes).unwrap();
        (dir, file)
    }

    fn answer(local: bool, method: Method, pathname: &str, query: &str, tag: Option<&str>, file: &Path) -> Option<PictureAnswer> {
        desktop_picture_answer(local, &method, pathname, query, tag, Some(file))
    }

    #[test]
    fn tells_a_picture_by_its_first_bytes() {
        assert_eq!(sniff_picture(JPEG), Some("image/jpeg"));
        assert_eq!(sniff_picture(PNG), Some("image/png"));
        assert_eq!(sniff_picture(b"BM\x36\x00\x0c\x00"), Some("image/bmp"));
        assert_eq!(sniff_picture(b"RIFF\x24\x00\x00\x00WEBPVP8 "), Some("image/webp"));
        // A RIFF that is no WebP (a WAV), JPEG XR, too short, nothing.
        assert_eq!(sniff_picture(b"RIFF\x24\x00\x00\x00WAVEfmt "), None);
        assert_eq!(sniff_picture(&[0x49, 0x49, 0xbc, 0x01]), None);
        assert_eq!(sniff_picture(&[0xff, 0xd8]), None);
        assert_eq!(sniff_picture(b""), None);
    }

    #[test]
    fn versions_a_picture_by_its_time_and_size() {
        assert_eq!(picture_version(1_759_750_605_123, 1_917_550), "1759750605123-1917550");
        let (dir, file) = temp_picture("version", JPEG);
        let meta = fs::metadata(&file).unwrap();
        let modified = meta.modified().unwrap().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
        let (_, version, kind) = open_desktop_picture(&file).unwrap();
        assert_eq!(version, format!("{modified}-{}", JPEG.len()));
        assert_eq!(kind, "image/jpeg");
        // Rewritten: a new version.
        fs::write(&file, PNG).unwrap();
        let (_, rewritten, kind) = open_desktop_picture(&file).unwrap();
        fs::remove_dir_all(&dir).unwrap();
        assert_ne!(rewritten, version);
        assert!(rewritten.ends_with(&format!("-{}", PNG.len())), "{rewritten}");
        assert_eq!(kind, "image/png");
    }

    #[test]
    fn says_what_the_desktop_picture_is() {
        let (dir, file) = temp_picture("info", PNG);
        let (_, version, _) = open_desktop_picture(&file).unwrap();
        let info = answer(true, Method::Get, "/api/desktop-picture", "", None, &file);
        let Some(PictureAnswer::Json(200, body)) = info else { panic!("{info:?}") };
        assert_eq!(body, json!({ "available": true, "version": version, "type": "image/png" }));
        // Empty, of a format browsers don't draw, or gone: not available.
        for bytes in [&b""[..], &[0x49, 0x49, 0xbc, 0x01, 0, 0, 0, 0][..]] {
            fs::write(&file, bytes).unwrap();
            let info = answer(true, Method::Get, "/api/desktop-picture", "", None, &file);
            assert!(matches!(&info, Some(PictureAnswer::Json(200, body)) if *body == json!({ "available": false })), "{info:?}");
        }
        fs::remove_dir_all(&dir).unwrap();
        let info = answer(true, Method::Get, "/api/desktop-picture", "", None, &file);
        assert!(matches!(&info, Some(PictureAnswer::Json(200, body)) if *body == json!({ "available": false })), "{info:?}");
        let none = desktop_picture_answer(true, &Method::Get, "/api/desktop-picture", "", None, None);
        assert!(matches!(&none, Some(PictureAnswer::Json(200, body)) if *body == json!({ "available": false })), "{none:?}");
    }

    #[test]
    fn the_desktop_picture_stays_on_its_own_pc() {
        let (dir, file) = temp_picture("remote", JPEG);
        // Whatever the method, password or not: the caller is not on this PC.
        for (method, pathname) in [
            (Method::Get, "/api/desktop-picture"),
            (Method::Get, "/api/desktop-picture/image"),
            (Method::Head, "/api/desktop-picture/image"),
            (Method::Post, "/api/desktop-picture"),
        ] {
            let refused = answer(false, method.clone(), pathname, "", None, &file);
            assert!(
                matches!(&refused, Some(PictureAnswer::Json(403, body)) if body["error"] == "the desktop picture stays on its own PC"),
                "{method} {pathname}: {refused:?}"
            );
        }
        fs::remove_dir_all(&dir).unwrap();
        assert!(!is_relayed("/api/desktop-picture"));
        assert!(!is_relayed("/api/desktop-picture/image"));
        // Other routes and methods are none of its business.
        assert!(answer(true, Method::Get, "/api/desktop-pictures", "", None, &file).is_none());
        assert!(answer(true, Method::Post, "/api/desktop-picture/image", "", None, &file).is_none());
    }

    #[test]
    fn serves_the_picture_once_and_then_not_modified() {
        let (dir, file) = temp_picture("image", JPEG);
        let (_, version, _) = open_desktop_picture(&file).unwrap();
        let etag = format!("\"{version}\"");
        // Asked by its version: cached for good. Unversioned: always revalidated.
        let image = answer(true, Method::Get, "/api/desktop-picture/image", &format!("v={version}"), None, &file);
        let Some(PictureAnswer::Image { bytes, etag: Some(tag), immutable: true, kind: "image/jpeg" }) = image else {
            panic!("{image:?}")
        };
        assert_eq!((bytes.as_slice(), tag.as_str()), (JPEG, etag.as_str()));
        for query in ["", "v=1-2", "x=1"] {
            let image = answer(true, Method::Head, "/api/desktop-picture/image", query, None, &file);
            assert!(matches!(&image, Some(PictureAnswer::Image { immutable: false, .. })), "{query}: {image:?}");
        }
        // The version it has: 304, strong, weak or in a list.
        for tags in [etag.clone(), format!("W/{etag}"), format!("\"1-2\", {etag}"), "*".to_string()] {
            let image = answer(true, Method::Get, "/api/desktop-picture/image", "", Some(&tags), &file);
            assert!(matches!(&image, Some(PictureAnswer::NotModified { etag: tag, immutable: false }) if *tag == etag), "{tags}: {image:?}");
        }
        let stale = answer(true, Method::Get, "/api/desktop-picture/image", "", Some("\"1-2\""), &file);
        assert!(matches!(&stale, Some(PictureAnswer::Image { .. })), "{stale:?}");
        // Gone: 404.
        fs::remove_dir_all(&dir).unwrap();
        let gone = answer(true, Method::Get, "/api/desktop-picture/image", &format!("v={version}"), Some(&etag), &file);
        assert!(matches!(&gone, Some(PictureAnswer::Json(404, body)) if body["error"] == "no desktop picture"), "{gone:?}");
    }

    #[test]
    fn never_names_a_read_that_raced_a_rewrite() {
        let (dir, file) = temp_picture("race", JPEG);
        let (opened, version, _) = open_desktop_picture(&file).unwrap();
        // Windows rewrites the file between the look and the read.
        fs::write(&file, PNG).unwrap();
        let (bytes, settled) = read_desktop_picture(opened, &version).unwrap();
        assert_eq!((bytes.as_slice(), settled), (PNG, false));
        // Read again, it is the version it was opened as.
        let (opened, version, _) = open_desktop_picture(&file).unwrap();
        let (bytes, settled) = read_desktop_picture(opened, &version).unwrap();
        fs::remove_dir_all(&dir).unwrap();
        assert_eq!((bytes.as_slice(), settled), (PNG, true));
    }

    /// One request on a fresh connection that the server closes after its
    /// answer: the status line and headers (lower-cased), and the body.
    fn exchange(port: u16, request: &str) -> (String, Vec<u8>) {
        let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
        stream.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
        stream.write_all(request.as_bytes()).unwrap();
        let mut raw = Vec::new();
        let _ = stream.read_to_end(&mut raw);
        let split = raw.windows(4).position(|window| window == b"\r\n\r\n").expect("a whole head");
        (String::from_utf8_lossy(&raw[..split]).to_ascii_lowercase(), raw[split + 4..].to_vec())
    }

    #[test]
    fn hands_this_pc_its_desktop_picture_over_http() {
        let (dir, file) = temp_picture("http", PNG);
        let mut store = Store::load(dir.join("data.json"), dir.clone());
        store.desktop_picture = Some(file.clone());
        let store = Arc::new(store);
        let listening = listen(&store, "127.0.0.1:0".parse().unwrap()).unwrap();
        let port = listening.port;
        let ask = |method: &str, path: &str, extra: &str| {
            exchange(port, &format!("{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n{extra}Connection: close\r\n\r\n"))
        };
        let (head, body) = ask("GET", "/api/desktop-picture", "");
        let info: Value = serde_json::from_slice(&body).unwrap();
        let version = info["version"].as_str().unwrap().to_string();
        assert!(head.starts_with("http/1.1 200"), "{head}");
        assert!(head.contains("cache-control: no-store"), "{head}");
        assert_eq!(info["type"], "image/png");

        let (head, body) = ask("GET", &format!("/api/desktop-picture/image?v={version}"), "");
        assert!(head.starts_with("http/1.1 200"), "{head}");
        assert!(head.contains("content-type: image/png"), "{head}");
        assert!(head.contains(&format!("etag: \"{version}\"")), "{head}");
        assert!(head.contains("cache-control: private, max-age=31536000, immutable"), "{head}");
        assert!(head.contains(&format!("content-length: {}", PNG.len())), "{head}");
        assert_eq!(body, PNG);

        let (head, body) = ask("HEAD", "/api/desktop-picture/image", "");
        assert!(head.starts_with("http/1.1 200") && head.contains("cache-control: no-cache"), "{head}");
        assert!(head.contains(&format!("content-length: {}", PNG.len())), "{head}");
        assert!(body.is_empty());

        let (head, body) = ask("GET", "/api/desktop-picture/image", &format!("If-None-Match: \"{version}\"\r\n"));
        assert!(head.starts_with("http/1.1 304") && head.contains(&format!("etag: \"{version}\"")), "{head}");
        assert!(body.is_empty());

        // A foreign web page's fetch carries its Origin: turned away like any other route.
        let (head, _) = ask("GET", "/api/desktop-picture", "Origin: https://evil.example.com\r\n");
        assert!(head.starts_with("http/1.1 403"), "{head}");

        fs::remove_file(&file).unwrap();
        let (head, body) = ask("GET", "/api/desktop-picture/image", "");
        listening.retire();
        fs::remove_dir_all(&dir).unwrap();
        assert!(head.starts_with("http/1.1 404"), "{head}");
        assert_eq!(serde_json::from_slice::<Value>(&body).unwrap(), json!({ "error": "no desktop picture" }));
    }

    #[test]
    fn names_this_pc_by_its_dns_host_name() {
        // The host name alone, as Node's os.hostname() gives it: never the
        // domain, never the fallback.
        let name = computer_name();
        assert!(!name.is_empty() && !name.contains('.') && name != "this PC", "{name}");
    }
}
