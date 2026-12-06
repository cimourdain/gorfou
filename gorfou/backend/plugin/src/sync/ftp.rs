//! The FTP and FTPS destination of the sync: the file is kept on a server, over an encrypted
//! connection (FTPS, explicit TLS) by default. Plain FTP needs an explicit choice, because the
//! password and the data then travel readable.
//!
//! The remote file is replaced only once the new one is fully uploaded under a temporary name: the
//! upload goes to `<name>.part`, the file's version is checked again, and only then is the temporary
//! file renamed over the real one. A failed upload leaves the real file as it was.
//!
//! Exports [`Ftp`], its [`Ftp::new`] and the [`Destination`] implementation.

use std::io::Cursor;
use std::sync::Arc;
use std::time::Duration;

use suppaftp::rustls::{ClientConfig, RootCertStore};
use suppaftp::{FtpError, FtpStream, ImplFtpStream, RustlsConnector, RustlsFtpStream, TlsStream};

use super::{Destination, Remote};

/// How long the server may take to answer before the sync gives up.
const TIMEOUT: Duration = Duration::from_secs(20);

/// The FTP destination.
pub struct Ftp {
    host: String,
    port: u16,
    username: String,
    password: String,
    path: String,
    tls: bool,
}

impl Ftp {
    /// Creates the destination; nothing is connected until it is used.
    ///
    /// # Arguments
    ///
    /// * `host`, `port` - the server (port 0: 21).
    /// * `username`, `password` - the account.
    /// * `path` - the remote file's path.
    /// * `tls` - encrypt the connection; `false` is plain FTP.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::sync::ftp::Ftp;
    /// let _ = Ftp::new("ftp.example.org", 0, "ada", "secret", "/backup/sync.json", true);
    /// ```
    pub fn new(
        host: &str,
        port: u16,
        username: &str,
        password: &str,
        path: &str,
        tls: bool,
    ) -> Self {
        Self {
            host: host.to_string(),
            port: if port == 0 { 21 } else { port },
            username: username.to_string(),
            password: password.to_string(),
            path: path.to_string(),
            tls,
        }
    }

    /// Opens the control connection, with TLS when asked, and logs in.
    fn connect_plain(&self) -> Result<FtpStream, String> {
        let address = socket_address(&self.host, self.port)?;
        let mut stream =
            FtpStream::connect_timeout(address, TIMEOUT).map_err(|e| explain(&e, &self.host))?;
        stream
            .login(&self.username, &self.password)
            .map_err(|e| explain(&e, &self.host))?;
        Ok(stream)
    }

    /// Opens the encrypted control connection and logs in.
    fn connect_secure(&self) -> Result<RustlsFtpStream, String> {
        let address = socket_address(&self.host, self.port)?;
        let stream = RustlsFtpStream::connect_timeout(address, TIMEOUT)
            .map_err(|e| explain(&e, &self.host))?;
        let mut roots = RootCertStore::empty();
        roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
        let config = ClientConfig::builder()
            .with_root_certificates(roots)
            .with_no_client_auth();
        let mut stream = stream
            .into_secure(RustlsConnector::from(Arc::new(config)), &self.host)
            .map_err(|e| explain(&e, &self.host))?;
        stream
            .login(&self.username, &self.password)
            .map_err(|e| explain(&e, &self.host))?;
        Ok(stream)
    }

    /// Runs an operation on a fresh connection, of the kind the settings ask for.
    fn with<R>(
        &self,
        plain: impl FnOnce(&mut FtpStream) -> Result<R, String>,
        secure: impl FnOnce(&mut RustlsFtpStream) -> Result<R, String>,
    ) -> Result<R, String> {
        if self.tls {
            log::debug!("Connecting to the FTP server over TLS");
            let mut stream = self.connect_secure()?;
            let result = secure(&mut stream);
            let _ = stream.quit();
            result
        } else {
            log::warn!("Connecting to the FTP server without encryption");
            let mut stream = self.connect_plain()?;
            let result = plain(&mut stream);
            let _ = stream.quit();
            result
        }
    }
}

/// Resolves a server's address.
fn socket_address(host: &str, port: u16) -> Result<std::net::SocketAddr, String> {
    use std::net::ToSocketAddrs;
    (host, port)
        .to_socket_addrs()
        .map_err(|_| format!("the server {host} can't be found: check its name and your network"))?
        .next()
        .ok_or_else(|| format!("the server {host} has no address"))
}

/// Turns an FTP error into a message for the user. It never holds the password.
fn explain(error: &FtpError, host: &str) -> String {
    match error {
        FtpError::ConnectionError(_) => {
            format!("the server {host} can't be reached: check its name, the port and your network")
        }
        FtpError::SecureError(detail) => format!(
            "the encrypted connection to {host} failed ({detail}): the server may not offer FTPS"
        ),
        FtpError::UnexpectedResponse(response) => {
            format!("the server {host} refused: {}", response.status as u32)
        }
        other => format!("the FTP server {host} failed: {other}"),
    }
}

/// The file's version on the server: its size and, when the server tells, its modification time.
fn version_of<T: TlsStream>(stream: &mut ImplFtpStream<T>, path: &str) -> Option<String> {
    let size = stream.size(path).ok()?;
    let modified = stream.mdtm(path).map(|m| m.to_string()).unwrap_or_default();
    Some(format!("{size}-{modified}"))
}

/// Reads the file, `None` when the server has none.
fn read_file<T: TlsStream>(
    stream: &mut ImplFtpStream<T>,
    path: &str,
) -> Result<Option<Remote>, String> {
    let Some(version) = version_of(stream, path) else {
        return Ok(None);
    };
    let bytes = stream
        .retr_as_buffer(path)
        .map_err(|e| format!("the file could not be read: {e}"))?
        .into_inner();
    Ok(Some(Remote { bytes, version }))
}

/// Uploads then renames, if the file's version is still the expected one.
fn write_file<T: TlsStream>(
    stream: &mut ImplFtpStream<T>,
    path: &str,
    bytes: &[u8],
    expected: Option<&str>,
) -> Result<String, String> {
    let temporary = format!("{path}.part");
    stream
        .transfer_type(suppaftp::types::FileType::Binary)
        .map_err(|e| e.to_string())?;
    stream
        .put_file(&temporary, &mut Cursor::new(bytes))
        .map_err(|e| format!("the file could not be uploaded: {e}"))?;
    if version_of(stream, path).as_deref() != expected {
        let _ = stream.rm(&temporary);
        return Err("the remote file changed during the sync".to_string());
    }
    if let Err(e) = stream.rename(temporary.as_str(), path) {
        let _ = stream.rm(&temporary);
        return Err(format!("the file could not be put in place: {e}"));
    }
    version_of(stream, path).ok_or_else(|| "the uploaded file can't be found".to_string())
}

impl Destination for Ftp {
    fn test(&mut self) -> Result<(), String> {
        let path = self.path.clone();
        self.with(
            |s| s.pwd().map(|_| ()).map_err(|e| e.to_string()),
            |s| s.pwd().map(|_| ()).map_err(|e| e.to_string()),
        )
        .map(|()| log::info!("The FTP server accepted the connection for {path:?}"))
    }

    fn read(&mut self) -> Result<Option<Remote>, String> {
        let path = self.path.clone();
        self.with(|s| read_file(s, &path), |s| read_file(s, &path))
    }

    fn write(&mut self, bytes: &[u8], expected: Option<&str>) -> Result<String, String> {
        let path = self.path.clone();
        self.with(
            |s| write_file(s, &path, bytes, expected),
            |s| write_file(s, &path, bytes, expected),
        )
    }
}

#[cfg(test)]
mod tests {
    //! Tests of the FTP destination against a disposable plain-FTP server written for them, and of
    //! the refusals (a wrong password, nothing listening). The encrypted mode is the same code with
    //! a TLS stream around the connection; it is not run against a server here.

    use super::*;
    use std::collections::HashMap;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::{TcpListener, TcpStream};
    use std::sync::{Arc, Mutex};

    type Files = Arc<Mutex<HashMap<String, (Vec<u8>, u32)>>>;

    /// A minimal FTP server: one connection at a time, passive mode, a flat folder.
    struct Server {
        port: u16,
        files: Files,
    }

    fn reply(out: &mut TcpStream, text: &str) {
        out.write_all(format!("{text}\r\n").as_bytes()).unwrap();
    }

    fn serve(connection: TcpStream, files: Files, password: &'static str, clock: Arc<Mutex<u32>>) {
        let mut out = connection.try_clone().unwrap();
        let mut lines = BufReader::new(connection).lines();
        reply(&mut out, "220 ready");
        let mut data: Option<TcpListener> = None;
        let mut renaming = String::new();
        let mut password_ok = false;
        while let Some(Ok(line)) = lines.next() {
            let (command, argument) = line.split_once(' ').unwrap_or((&line, ""));
            let name = argument.trim_start_matches('/').to_string();
            match command {
                "USER" => reply(&mut out, "331 password please"),
                "PASS" => {
                    password_ok = argument == password;
                    reply(&mut out, if password_ok { "230 in" } else { "530 no" });
                }
                "TYPE" => reply(&mut out, "200 ok"),
                "PWD" => reply(&mut out, "257 \"/\""),
                "SIZE" => match files.lock().unwrap().get(&name) {
                    Some((bytes, _)) if password_ok => {
                        reply(&mut out, &format!("213 {}", bytes.len()))
                    }
                    _ => reply(&mut out, "550 none"),
                },
                "MDTM" => match files.lock().unwrap().get(&name) {
                    Some((_, time)) if password_ok => {
                        reply(&mut out, &format!("213 20260101{:06}", time))
                    }
                    _ => reply(&mut out, "550 none"),
                },
                "PASV" => {
                    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
                    let port = listener.local_addr().unwrap().port();
                    reply(
                        &mut out,
                        &format!("227 Entering (127,0,0,1,{},{})", port / 256, port % 256),
                    );
                    data = Some(listener);
                }
                "RETR" => {
                    let content = files.lock().unwrap().get(&name).map(|f| f.0.clone());
                    match (content, data.take()) {
                        (Some(bytes), Some(listener)) => {
                            reply(&mut out, "150 sending");
                            let (mut stream, _) = listener.accept().unwrap();
                            stream.write_all(&bytes).unwrap();
                            drop(stream);
                            reply(&mut out, "226 done");
                        }
                        _ => reply(&mut out, "550 none"),
                    }
                }
                "STOR" => {
                    let listener = data.take().unwrap();
                    reply(&mut out, "150 receiving");
                    let (mut stream, _) = listener.accept().unwrap();
                    let mut bytes = Vec::new();
                    stream.read_to_end(&mut bytes).unwrap();
                    let mut time = clock.lock().unwrap();
                    *time += 1;
                    files.lock().unwrap().insert(name, (bytes, *time));
                    reply(&mut out, "226 stored");
                }
                "RNFR" => {
                    renaming = name;
                    reply(&mut out, "350 next");
                }
                "RNTO" => {
                    let mut all = files.lock().unwrap();
                    if let Some(file) = all.remove(&renaming) {
                        all.insert(name, file);
                    }
                    reply(&mut out, "250 renamed");
                }
                "DELE" => {
                    files.lock().unwrap().remove(&name);
                    reply(&mut out, "250 deleted");
                }
                "QUIT" => {
                    reply(&mut out, "221 bye");
                    return;
                }
                _ => reply(&mut out, "502 no"),
            }
        }
    }

    fn start() -> Server {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let files: Files = Arc::default();
        let (shared, clock) = (Arc::clone(&files), Arc::new(Mutex::new(0)));
        std::thread::spawn(move || {
            for connection in listener.incoming().flatten() {
                let (files, clock) = (Arc::clone(&shared), Arc::clone(&clock));
                std::thread::spawn(move || serve(connection, files, "right", clock));
            }
        });
        Server { port, files }
    }

    fn destination(server: &Server, password: &str) -> Ftp {
        Ftp::new(
            "127.0.0.1",
            server.port,
            "ada",
            password,
            "sync.json",
            false,
        )
    }

    #[test]
    fn writes_reads_and_refuses_a_changed_file() {
        let server = start();
        let mut ftp = destination(&server, "right");
        ftp.test().unwrap();
        assert_eq!(ftp.read().unwrap(), None);
        let first = ftp.write(b"one", None).unwrap();
        let read = ftp.read().unwrap().unwrap();
        assert_eq!(read.bytes, b"one");
        assert_eq!(read.version, first);
        assert!(!server.files.lock().unwrap().contains_key("sync.json.part"));
        // Someone else changed the file meanwhile: the write is refused and the file is kept.
        server
            .files
            .lock()
            .unwrap()
            .insert("sync.json".into(), (b"other".to_vec(), 99));
        let error = ftp.write(b"two", Some(&first)).unwrap_err();
        assert!(error.contains("changed during the sync"), "{error}");
        assert_eq!(server.files.lock().unwrap()["sync.json"].0, b"other");
        assert!(!server.files.lock().unwrap().contains_key("sync.json.part"));
        let current = ftp.read().unwrap().unwrap().version;
        ftp.write(b"two", Some(&current)).unwrap();
        assert_eq!(server.files.lock().unwrap()["sync.json"].0, b"two");
    }

    #[test]
    fn a_wrong_password_or_no_server_is_explained_without_the_password() {
        let server = start();
        let error = destination(&server, "wrong password").test().unwrap_err();
        assert!(!error.contains("wrong password"), "{error}");
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        drop(listener);
        let error = Ftp::new("127.0.0.1", port, "ada", "x", "sync.json", false)
            .test()
            .unwrap_err();
        assert!(error.contains("can't be reached"), "{error}");
    }

    #[test]
    fn the_whole_sync_runs_through_the_server() {
        use crate::app_storage::AppStorage;
        use crate::sync::{run, Context, Options};
        let server = start();
        let dir = std::env::temp_dir().join(format!("gorfou-ftp-run-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let storage = AppStorage::new(dir.clone());
        storage
            .put("presets", "p", serde_json::json!({ "name": "Mine" }))
            .unwrap();
        let context = Context {
            storage: &storage,
            database: None,
            app: "example",
        };
        let mut ftp = destination(&server, "right");
        assert!(
            run(&mut ftp, &context, &Options::default(), 1_000)
                .unwrap()
                .changed_remote
        );
        let on_server =
            String::from_utf8(server.files.lock().unwrap()["sync.json"].0.clone()).unwrap();
        assert!(on_server.contains("Mine"));
        assert!(
            !run(&mut ftp, &context, &Options::default(), 2_000)
                .unwrap()
                .changed_remote
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
