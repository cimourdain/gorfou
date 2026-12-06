//! The Google Drive destination of the sync: the sync file lives in the user's Drive.
//!
//! Sign-in is OAuth 2.0 for installed applications with PKCE: the user signs in in their own
//! browser, Google redirects to a one-time page on this computer (`http://127.0.0.1:<port>`), which
//! gives this code a single-use authorization code; the code is traded for tokens. The access asked
//! for is `drive.file` only: **the files the application creates**, nothing else of the Drive. Only
//! the refresh token is kept (with the other sync secrets); signing out forgets it.
//!
//! Each application uses its own Google client ([`GoogleClient`]); the template ships none. A refused
//! or expired access is reported with [`SIGN_IN_REQUIRED`] so the page asks to sign in again, and
//! no data is lost.
//!
//! Exports [`GoogleClient`], [`Endpoints`], [`SignIn`], [`Drive`] and [`SIGN_IN_REQUIRED`].

use std::io::{Read, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};

use aes_gcm::aead::rand_core::RngCore;
use aes_gcm::aead::OsRng;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use super::{Destination, Remote};

/// What a message starts with when the user must sign in again.
pub const SIGN_IN_REQUIRED: &str = "SIGNIN:";
/// The only access asked for: the files this application creates.
const SCOPE: &str = "https://www.googleapis.com/auth/drive.file";
/// How long the sign-in waits for the user.
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(300);

/// The Google client of an application, made by its owner in the Google Cloud console ("Desktop
/// app"). Its secret is not confidential for an installed application, but is kept out of the
/// template and out of the logs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GoogleClient {
    /// The client identifier.
    pub client_id: String,
    /// The client secret, empty when the client has none.
    pub client_secret: String,
}

impl GoogleClient {
    /// Reads the client of an application from values given at build time (empty: none).
    ///
    /// # Returns
    ///
    /// The client, or `None` when no identifier is given: the destination is then not offered.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::sync::drive::GoogleClient;
    /// assert!(GoogleClient::from_parts("", "").is_none());
    /// assert!(GoogleClient::from_parts("id.apps.googleusercontent.com", "").is_some());
    /// ```
    pub fn from_parts(client_id: &str, client_secret: &str) -> Option<Self> {
        let client_id = client_id.trim();
        (!client_id.is_empty()).then(|| Self {
            client_id: client_id.to_string(),
            client_secret: client_secret.trim().to_string(),
        })
    }
}

/// The addresses of Google's services; the tests point them at a stand-in.
#[derive(Debug, Clone)]
pub struct Endpoints {
    /// Where the user signs in.
    pub auth: String,
    /// Where codes and refresh tokens are traded.
    pub token: String,
    /// The Drive's files.
    pub files: String,
    /// The Drive's uploads.
    pub upload: String,
}

impl Default for Endpoints {
    fn default() -> Self {
        Self {
            auth: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            token: "https://oauth2.googleapis.com/token".into(),
            files: "https://www.googleapis.com/drive/v3/files".into(),
            upload: "https://www.googleapis.com/upload/drive/v3/files".into(),
        }
    }
}

/// Encodes a value for a URL.
fn encode(text: &str) -> String {
    let mut out = String::new();
    for byte in text.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char)
            }
            _ => out.push_str(&format!("%{byte:02X}")),
        }
    }
    out
}

/// Decodes a value of a URL's query.
fn decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'%' if i + 2 < bytes.len() => {
                let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("");
                match u8::from_str_radix(hex, 16) {
                    Ok(b) => {
                        out.push(b);
                        i += 3;
                    }
                    Err(_) => {
                        out.push(b'%');
                        i += 1;
                    }
                }
            }
            b'+' => {
                out.push(b' ');
                i += 1;
            }
            b => {
                out.push(b);
                i += 1;
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// A random URL-safe text of `bytes` random bytes.
fn random_text(bytes: usize) -> String {
    let mut buffer = vec![0u8; bytes];
    OsRng.fill_bytes(&mut buffer);
    URL_SAFE_NO_PAD.encode(buffer)
}

/// A sign-in in progress: the page to open and the one-time receiver of Google's redirect.
pub struct SignIn {
    /// The address the user opens in their browser.
    pub url: String,
    listener: TcpListener,
    redirect: String,
    verifier: String,
    state: String,
}

impl SignIn {
    /// Prepares a sign-in: a PKCE verifier, an anti-forgery state and a receiver on a free port of
    /// this computer's loopback address.
    ///
    /// # Errors
    ///
    /// A message when no port can be listened on.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::sync::drive::{Endpoints, GoogleClient, SignIn};
    /// let client = GoogleClient::from_parts("id", "").unwrap();
    /// let sign_in = SignIn::begin(&client, &Endpoints::default()).unwrap();
    /// assert!(sign_in.url.contains("code_challenge_method=S256"));
    /// assert!(sign_in.url.contains("drive.file"));
    /// ```
    pub fn begin(client: &GoogleClient, endpoints: &Endpoints) -> Result<Self, String> {
        let listener = TcpListener::bind("127.0.0.1:0")
            .map_err(|e| format!("the sign-in can't listen on this computer: {e}"))?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let redirect = format!("http://127.0.0.1:{port}");
        let verifier = random_text(48);
        let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
        let state = random_text(24);
        let url = format!(
            "{}?client_id={}&redirect_uri={}&response_type=code&scope={}&state={}&code_challenge={}&code_challenge_method=S256&access_type=offline&prompt=consent",
            endpoints.auth,
            encode(&client.client_id),
            encode(&redirect),
            encode(SCOPE),
            state,
            challenge
        );
        Ok(Self {
            url,
            listener,
            redirect,
            verifier,
            state,
        })
    }

    /// Waits for Google's redirect, checks it and trades its code for the refresh token.
    ///
    /// # Returns
    ///
    /// The refresh token, to keep with the sync secrets (never in a log).
    ///
    /// # Errors
    ///
    /// A message when the user refused, did not answer in time, or the exchange failed.
    pub fn finish(self, client: &GoogleClient, endpoints: &Endpoints) -> Result<String, String> {
        self.finish_within(client, endpoints, SIGN_IN_TIMEOUT)
    }

    /// [`SignIn::finish`] with its own wait.
    pub fn finish_within(
        self,
        client: &GoogleClient,
        endpoints: &Endpoints,
        wait: Duration,
    ) -> Result<String, String> {
        self.listener
            .set_nonblocking(true)
            .map_err(|e| e.to_string())?;
        let deadline = Instant::now() + wait;
        let (code, error) = loop {
            match self.listener.accept() {
                Ok((mut stream, _)) => {
                    let _ = stream.set_nonblocking(false);
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
                    // The request line may arrive in several pieces.
                    let mut received = Vec::new();
                    let mut buffer = [0u8; 4096];
                    while !received.contains(&b'\n') && received.len() < 16_384 {
                        match stream.read(&mut buffer) {
                            Ok(0) | Err(_) => break,
                            Ok(n) => received.extend_from_slice(&buffer[..n]),
                        }
                    }
                    let request = String::from_utf8_lossy(&received).into_owned();
                    let query = request
                        .lines()
                        .next()
                        .and_then(|line| line.split_whitespace().nth(1))
                        .and_then(|target| target.split_once('?'))
                        .map(|(_, q)| q.to_string())
                        .unwrap_or_default();
                    let get = |key: &str| {
                        query
                            .split('&')
                            .filter_map(|pair| pair.split_once('='))
                            .find(|(k, _)| *k == key)
                            .map(|(_, v)| decode(v))
                    };
                    let page = if get("code").is_some()
                        && get("state").as_deref() == Some(&self.state)
                    {
                        "You are signed in. You can close this tab and go back to the application."
                    } else {
                        "The sign-in was not completed. You can close this tab and try again."
                    };
                    let body = format!(
                        "<!doctype html><meta charset=utf-8><title>Sign-in</title><p>{page}</p>"
                    );
                    let _ = write!(
                        stream,
                        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                        body.len()
                    );
                    if get("state").as_deref() != Some(&self.state) {
                        // Not the redirect of this sign-in: ignore it and keep waiting.
                        continue;
                    }
                    break (get("code"), get("error"));
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    if Instant::now() >= deadline {
                        return Err("the sign-in was not completed in time".to_string());
                    }
                    std::thread::sleep(Duration::from_millis(50));
                }
                Err(e) => return Err(e.to_string()),
            }
        };
        if error.is_some() {
            log::info!("The Google sign-in was refused by the user");
            return Err("the access was refused".to_string());
        }
        let code = code.ok_or("Google sent no code")?;
        let mut form = vec![
            ("grant_type", "authorization_code".to_string()),
            ("code", code),
            ("redirect_uri", self.redirect.clone()),
            ("client_id", client.client_id.clone()),
            ("code_verifier", self.verifier.clone()),
        ];
        if !client.client_secret.is_empty() {
            form.push(("client_secret", client.client_secret.clone()));
        }
        let reply = post_form(&endpoints.token, &form)?;
        reply["refresh_token"]
            .as_str()
            .map(str::to_string)
            .ok_or_else(|| "Google gave no lasting access: try again".to_string())
    }
}

/// Reads a response's body as JSON, `null` when it is none or not JSON.
fn read_json(response: &mut ureq::http::Response<ureq::Body>) -> Value {
    response
        .body_mut()
        .read_to_string()
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or(Value::Null)
}

/// A ureq agent that returns statuses instead of failing on them.
fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .http_status_as_error(false)
        .timeout_global(Some(Duration::from_secs(30)))
        .build()
        .into()
}

/// Posts a form and reads the JSON answer.
fn post_form(url: &str, form: &[(&str, String)]) -> Result<Value, String> {
    let pairs: Vec<(&str, &str)> = form.iter().map(|(k, v)| (*k, v.as_str())).collect();
    let mut response = agent()
        .post(url)
        .send_form(pairs)
        .map_err(|e| format!("Google can't be reached: {e}"))?;
    let status = response.status().as_u16();
    let body: Value = read_json(&mut response);
    if status == 400 || status == 401 {
        return Err(format!(
            "{SIGN_IN_REQUIRED}Google refused the access: sign in again"
        ));
    }
    if !(200..300).contains(&status) {
        return Err(format!("Google answered {status}"));
    }
    Ok(body)
}

/// The Google Drive destination.
pub struct Drive {
    client: GoogleClient,
    endpoints: Endpoints,
    refresh_token: String,
    name: String,
    token: Option<String>,
    agent: ureq::Agent,
}

impl Drive {
    /// Creates the destination; nothing is contacted until it is used.
    ///
    /// # Arguments
    ///
    /// * `client` - the application's Google client.
    /// * `endpoints` - Google's addresses.
    /// * `refresh_token` - the lasting access given by the sign-in.
    /// * `name` - the file's name in the Drive.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::sync::drive::{Drive, Endpoints, GoogleClient};
    /// let client = GoogleClient::from_parts("id", "").unwrap();
    /// let _ = Drive::new(client, Endpoints::default(), "token".into(), "sync.json");
    /// ```
    pub fn new(
        client: GoogleClient,
        endpoints: Endpoints,
        refresh_token: String,
        name: &str,
    ) -> Self {
        Self {
            client,
            endpoints,
            refresh_token,
            name: name.to_string(),
            token: None,
            agent: agent(),
        }
    }

    /// A short-lived access token, asked for once per run.
    fn access(&mut self) -> Result<String, String> {
        if let Some(token) = &self.token {
            return Ok(token.clone());
        }
        if self.refresh_token.is_empty() {
            return Err(format!("{SIGN_IN_REQUIRED}sign in to Google first"));
        }
        let mut form = vec![
            ("grant_type", "refresh_token".to_string()),
            ("refresh_token", self.refresh_token.clone()),
            ("client_id", self.client.client_id.clone()),
        ];
        if !self.client.client_secret.is_empty() {
            form.push(("client_secret", self.client.client_secret.clone()));
        }
        let reply = post_form(&self.endpoints.token, &form)?;
        let token = reply["access_token"]
            .as_str()
            .ok_or("Google gave no access")?
            .to_string();
        self.token = Some(token.clone());
        Ok(token)
    }

    /// Runs a request with the access token; a refused token asks to sign in again.
    fn call(
        &mut self,
        build: impl FnOnce(&ureq::Agent, &str) -> Result<ureq::http::Response<ureq::Body>, ureq::Error>,
    ) -> Result<ureq::http::Response<ureq::Body>, String> {
        let token = self.access()?;
        let response =
            build(&self.agent, &token).map_err(|e| format!("Google can't be reached: {e}"))?;
        match response.status().as_u16() {
            401 | 403 => Err(format!(
                "{SIGN_IN_REQUIRED}Google refused the access: sign in again"
            )),
            s if !(200..300).contains(&s) && s != 404 => Err(format!("Google answered {s}")),
            _ => Ok(response),
        }
    }

    /// Finds the file: its identifier and version.
    fn find(&mut self) -> Result<Option<(String, String)>, String> {
        let query = format!(
            "name = '{}' and trashed = false",
            self.name.replace('\'', "\\'")
        );
        let url = self.endpoints.files.clone();
        let mut response = self.call(|agent, token| {
            agent
                .get(&url)
                .header("Authorization", &format!("Bearer {token}"))
                .query("q", &query)
                .query("fields", "files(id,md5Checksum,modifiedTime,size)")
                .query("spaces", "drive")
                .call()
        })?;
        let body: Value = read_json(&mut response);
        Ok(body["files"]
            .as_array()
            .and_then(|files| files.first())
            .map(|file| {
                let version = format!(
                    "{}-{}-{}",
                    file["md5Checksum"].as_str().unwrap_or(""),
                    file["modifiedTime"].as_str().unwrap_or(""),
                    file["size"].as_str().unwrap_or("")
                );
                (file["id"].as_str().unwrap_or("").to_string(), version)
            }))
    }
}

impl Destination for Drive {
    fn test(&mut self) -> Result<(), String> {
        self.find()
            .map(|_| log::info!("Google Drive accepted the access"))
    }

    fn read(&mut self) -> Result<Option<Remote>, String> {
        let Some((id, version)) = self.find()? else {
            return Ok(None);
        };
        let url = format!("{}/{id}", self.endpoints.files);
        let mut response = self.call(|agent, token| {
            agent
                .get(&url)
                .header("Authorization", &format!("Bearer {token}"))
                .query("alt", "media")
                .call()
        })?;
        let bytes = response
            .body_mut()
            .read_to_vec()
            .map_err(|e| e.to_string())?;
        Ok(Some(Remote { bytes, version }))
    }

    fn write(&mut self, bytes: &[u8], expected: Option<&str>) -> Result<String, String> {
        let current = self.find()?;
        if current.as_ref().map(|c| c.1.as_str()) != expected {
            return Err("the remote file changed during the sync".to_string());
        }
        // An upload replaces the content only once it is complete.
        match current {
            Some((id, _)) => {
                let url = format!("{}/{id}", self.endpoints.upload);
                let body = bytes.to_vec();
                self.call(|agent, token| {
                    agent
                        .patch(&url)
                        .header("Authorization", &format!("Bearer {token}"))
                        .header("Content-Type", "application/json")
                        .query("uploadType", "media")
                        .send(body)
                })?;
            }
            None => {
                let boundary = random_text(12);
                let metadata = json!({ "name": self.name, "mimeType": "application/json" });
                let mut body = format!(
                    "--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{metadata}\r\n--{boundary}\r\nContent-Type: application/json\r\n\r\n"
                )
                .into_bytes();
                body.extend_from_slice(bytes);
                body.extend_from_slice(format!("\r\n--{boundary}--").as_bytes());
                let url = self.endpoints.upload.clone();
                let content_type = format!("multipart/related; boundary={boundary}");
                self.call(|agent, token| {
                    agent
                        .post(&url)
                        .header("Authorization", &format!("Bearer {token}"))
                        .header("Content-Type", &content_type)
                        .query("uploadType", "multipart")
                        .send(body)
                })?;
            }
        }
        self.find()?
            .map(|f| f.1)
            .ok_or_else(|| "the uploaded file can't be found".to_string())
    }
}

#[cfg(test)]
mod tests {
    //! Tests of the Google Drive destination against a stand-in for Google's services: the sign-in
    //! (PKCE, the state, a refusal, a timeout), the access refresh, and the file's read, creation and
    //! replacement, with a file changed during the sync and an expired access.

    use super::*;
    use std::net::TcpStream;
    use std::sync::{Arc, Mutex};

    #[derive(Default)]
    struct Google {
        /// The Drive's file: its content and a counter standing for its modification.
        file: Option<(Vec<u8>, u32)>,
        verifier: String,
        refresh_valid: bool,
    }

    type State = Arc<Mutex<Google>>;

    fn respond(stream: &mut TcpStream, status: u16, body: &[u8]) {
        let head = format!(
            "HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        );
        let _ = stream.write_all(head.as_bytes());
        let _ = stream.write_all(body);
    }

    fn handle(mut stream: TcpStream, state: State) {
        let mut data = Vec::new();
        let mut chunk = [0u8; 8192];
        let (head_end, length) = loop {
            let n = stream.read(&mut chunk).unwrap_or(0);
            if n == 0 {
                return;
            }
            data.extend_from_slice(&chunk[..n]);
            if let Some(end) = data.windows(4).position(|w| w == b"\r\n\r\n") {
                let head = String::from_utf8_lossy(&data[..end]).to_lowercase();
                let length = head
                    .lines()
                    .find_map(|l| l.strip_prefix("content-length: "))
                    .and_then(|v| v.trim().parse::<usize>().ok())
                    .unwrap_or(0);
                break (end + 4, length);
            }
        };
        while data.len() < head_end + length {
            let n = stream.read(&mut chunk).unwrap_or(0);
            if n == 0 {
                break;
            }
            data.extend_from_slice(&chunk[..n]);
        }
        let head = String::from_utf8_lossy(&data[..head_end]).into_owned();
        let body = data[head_end..].to_vec();
        let mut first = head.lines().next().unwrap_or("").split_whitespace();
        let (method, target) = (first.next().unwrap_or(""), first.next().unwrap_or(""));
        let (path, query) = target.split_once('?').unwrap_or((target, ""));
        let authorized = head.contains("Authorization: Bearer access-1")
            || head.contains("authorization: Bearer access-1");
        let mut google = state.lock().unwrap();
        if path == "/token" {
            let form = String::from_utf8_lossy(&body).into_owned();
            let field = |k: &str| {
                form.split('&')
                    .filter_map(|p| p.split_once('='))
                    .find(|(key, _)| *key == k)
                    .map(|(_, v)| decode(v))
                    .unwrap_or_default()
            };
            if field("grant_type") == "authorization_code" && field("code") == "good-code" {
                google.verifier = field("code_verifier");
                google.refresh_valid = true;
                respond(
                    &mut stream,
                    200,
                    br#"{"refresh_token":"refresh-1","access_token":"access-1"}"#,
                );
            } else if field("grant_type") == "refresh_token"
                && field("refresh_token") == "refresh-1"
                && google.refresh_valid
            {
                respond(&mut stream, 200, br#"{"access_token":"access-1"}"#);
            } else {
                respond(&mut stream, 400, br#"{"error":"invalid_grant"}"#);
            }
            return;
        }
        if !authorized {
            respond(&mut stream, 401, b"{}");
            return;
        }
        match (method, path) {
            ("GET", "/files") if query.contains("alt=media") => unreachable!(),
            ("GET", "/files") => {
                let listing = match &google.file {
                    Some((bytes, version)) => json!({ "files": [{
                        "id": "f1", "md5Checksum": format!("{}", bytes.len()),
                        "modifiedTime": format!("t{version}"), "size": bytes.len().to_string() }] }),
                    None => json!({ "files": [] }),
                };
                respond(&mut stream, 200, listing.to_string().as_bytes());
            }
            ("GET", "/files/f1") => match &google.file {
                Some((bytes, _)) => respond(&mut stream, 200, bytes),
                None => respond(&mut stream, 404, b"{}"),
            },
            ("POST", "/upload") => {
                let text = String::from_utf8_lossy(&body).into_owned();
                let content = text
                    .split("Content-Type: application/json\r\n\r\n")
                    .nth(1)
                    .and_then(|rest| rest.rsplit_once("\r\n--"))
                    .map(|(c, _)| c.as_bytes().to_vec())
                    .unwrap_or_default();
                let version = google.file.as_ref().map_or(1, |f| f.1 + 1);
                google.file = Some((content, version));
                respond(&mut stream, 200, br#"{"id":"f1"}"#);
            }
            ("PATCH", "/upload/f1") => {
                let version = google.file.as_ref().map_or(1, |f| f.1 + 1);
                google.file = Some((body, version));
                respond(&mut stream, 200, br#"{"id":"f1"}"#);
            }
            _ => respond(&mut stream, 404, b"{}"),
        }
    }

    /// Starts the stand-in; its endpoints and its state.
    fn start() -> (Endpoints, State) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let state: State = Arc::default();
        let shared = Arc::clone(&state);
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let state = Arc::clone(&shared);
                std::thread::spawn(move || handle(stream, state));
            }
        });
        let endpoints = Endpoints {
            auth: format!("{base}/auth"),
            token: format!("{base}/token"),
            files: format!("{base}/files"),
            upload: format!("{base}/upload"),
        };
        (endpoints, state)
    }

    fn client() -> GoogleClient {
        GoogleClient::from_parts("client.apps.googleusercontent.com", "secret").unwrap()
    }

    /// Plays the browser: opens the redirect address with the given query.
    fn redirect(address: &str, query: &str) {
        let mut stream = TcpStream::connect(address.trim_start_matches("http://")).unwrap();
        write!(stream, "GET /?{query} HTTP/1.1\r\nHost: localhost\r\n\r\n").unwrap();
        let mut answer = String::new();
        let _ = stream.read_to_string(&mut answer);
    }

    #[test]
    fn the_sign_in_uses_pkce_the_state_and_only_the_files_the_app_creates() {
        let (endpoints, state) = start();
        let sign_in = SignIn::begin(&client(), &endpoints).unwrap();
        assert!(sign_in.url.contains("drive.file"));
        assert!(!sign_in
            .url
            .contains("scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive&"));
        let challenge = sign_in
            .url
            .split("code_challenge=")
            .nth(1)
            .unwrap()
            .split('&')
            .next()
            .unwrap()
            .to_string();
        let (address, right_state) = (sign_in.redirect.clone(), sign_in.state.clone());
        let (client, endpoints) = (client(), endpoints.clone());
        let worker = std::thread::spawn(move || {
            sign_in.finish_within(&client, &endpoints, Duration::from_secs(10))
        });
        // A redirect that is not this sign-in's is ignored; the right one completes it.
        redirect(&address, "code=evil&state=other");
        redirect(&address, &format!("code=good-code&state={right_state}"));
        assert_eq!(worker.join().unwrap().unwrap(), "refresh-1");
        let verifier = state.lock().unwrap().verifier.clone();
        assert_eq!(
            URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes())),
            challenge
        );
    }

    #[test]
    fn a_refused_sign_in_and_a_missing_answer_are_explained() {
        let (endpoints, _) = start();
        let sign_in = SignIn::begin(&client(), &endpoints).unwrap();
        let state = sign_in.state.clone();
        let port = sign_in.redirect.clone();
        let worker = {
            let (client, endpoints) = (client(), endpoints.clone());
            std::thread::spawn(move || {
                sign_in.finish_within(&client, &endpoints, Duration::from_secs(10))
            })
        };
        let mut stream = TcpStream::connect(port.trim_start_matches("http://")).unwrap();
        write!(
            stream,
            "GET /?error=access_denied&state={state} HTTP/1.1\r\n\r\n"
        )
        .unwrap();
        let mut sink = String::new();
        let _ = stream.read_to_string(&mut sink);
        assert!(worker.join().unwrap().unwrap_err().contains("refused"));
        let sign_in = SignIn::begin(&client(), &endpoints).unwrap();
        let error = sign_in
            .finish_within(&client(), &endpoints, Duration::from_millis(200))
            .unwrap_err();
        assert!(error.contains("not completed in time"));
    }

    #[test]
    fn creates_reads_replaces_and_refuses_a_changed_file() {
        let (endpoints, state) = start();
        state.lock().unwrap().refresh_valid = true;
        let mut drive = Drive::new(client(), endpoints, "refresh-1".into(), "sync.json");
        drive.test().unwrap();
        assert_eq!(drive.read().unwrap(), None);
        let first = drive.write(b"one", None).unwrap();
        let read = drive.read().unwrap().unwrap();
        assert_eq!(
            (read.bytes.as_slice(), read.version.as_str()),
            (&b"one"[..], first.as_str())
        );
        let second = drive.write(b"two", Some(&first)).unwrap();
        assert_eq!(state.lock().unwrap().file.as_ref().unwrap().0, b"two");
        // Another computer changed it meanwhile.
        state.lock().unwrap().file = Some((b"other".to_vec(), 50));
        let error = drive.write(b"three", Some(&second)).unwrap_err();
        assert!(error.contains("changed during the sync"));
        assert_eq!(state.lock().unwrap().file.as_ref().unwrap().0, b"other");
    }

    #[test]
    fn an_expired_or_revoked_access_asks_to_sign_in_again() {
        let (endpoints, state) = start();
        // Google no longer accepts the refresh token.
        state.lock().unwrap().refresh_valid = false;
        let mut drive = Drive::new(client(), endpoints.clone(), "refresh-1".into(), "sync.json");
        assert!(drive.test().unwrap_err().starts_with(SIGN_IN_REQUIRED));
        let mut none = Drive::new(client(), endpoints, String::new(), "sync.json");
        assert!(none.read().unwrap_err().starts_with(SIGN_IN_REQUIRED));
    }

    #[test]
    fn without_an_identifier_there_is_no_client_and_values_are_encoded() {
        assert!(GoogleClient::from_parts("  ", "x").is_none());
        assert_eq!(encode("a b/c"), "a%20b%2Fc");
        assert_eq!(decode("a%20b%2Fc+d"), "a b/c d");
    }
}
