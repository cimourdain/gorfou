//! The SFTP destination of the sync: the file is kept on a server reached over SSH, with a password
//! or a private key file.
//!
//! The server is **identified** before anything is sent: its host key's SHA-256 fingerprint must be
//! the one the user confirmed. An unknown server is refused with `HOSTKEY:unknown:<fingerprint>`
//! and a changed key with `HOSTKEY:changed:<fingerprint>`, which the settings page turns into a
//! confirmation or a warning (see [`HOST_KEY_PREFIX`]); nothing, not even the password, is sent
//! before the key is accepted.
//!
//! The new file is fully written under a temporary name (`<name>.part`) before it replaces the real
//! one, after the file's version is checked again.
//!
//! Exports [`Sftp`], [`Authentication`], [`HOST_KEY_PREFIX`] and the [`Destination`] implementation.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use russh::client::{self, Handler};
use russh::keys::{HashAlg, PrivateKeyWithHashAlg, PublicKey};
use russh_sftp::client::SftpSession;
use tokio::io::AsyncWriteExt;
use tokio::runtime::Runtime;

use super::{Destination, Remote};

/// What a refusal because of the host key starts with, followed by `unknown:` or `changed:` and the
/// key's fingerprint.
pub const HOST_KEY_PREFIX: &str = "HOSTKEY:";
/// How long the server may take to answer.
const TIMEOUT: Duration = Duration::from_secs(20);

/// How the user proves who they are.
#[derive(Clone)]
pub enum Authentication {
    /// A password.
    Password(String),
    /// A private key file, with its passphrase when it has one.
    Key {
        /// The path of the file.
        path: String,
        /// Its passphrase; empty when the key has none.
        passphrase: String,
    },
}

/// The SFTP destination.
pub struct Sftp {
    host: String,
    port: u16,
    username: String,
    authentication: Authentication,
    path: String,
    known: Option<String>,
    runtime: Runtime,
}

/// Remembers the host key the server showed, and accepts it only if it is the known one.
struct Checker {
    known: Option<String>,
    seen: Arc<Mutex<Option<String>>>,
}

impl Handler for Checker {
    type Error = russh::Error;

    async fn check_server_key(&mut self, key: &PublicKey) -> Result<bool, Self::Error> {
        let fingerprint = key.fingerprint(HashAlg::Sha256).to_string();
        let accepted = self.known.as_deref() == Some(fingerprint.as_str());
        if let Ok(mut seen) = self.seen.lock() {
            *seen = Some(fingerprint);
        }
        Ok(accepted)
    }
}

impl Sftp {
    /// Creates the destination; nothing is connected until it is used.
    ///
    /// # Arguments
    ///
    /// * `host`, `port` - the server (port 0: 22).
    /// * `username` - the account.
    /// * `authentication` - a password or a key file.
    /// * `path` - the remote file's path.
    /// * `known` - the SHA-256 fingerprint of the host key the user confirmed, if any.
    ///
    /// # Errors
    ///
    /// A message when the runtime for the connection can't be created.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::sync::sftp::{Authentication, Sftp};
    /// let _ = Sftp::new("example.org", 0, "ada", Authentication::Password("x".into()), "sync.json", None);
    /// ```
    pub fn new(
        host: &str,
        port: u16,
        username: &str,
        authentication: Authentication,
        path: &str,
        known: Option<String>,
    ) -> Result<Self, String> {
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .map_err(|e| e.to_string())?;
        Ok(Self {
            host: host.to_string(),
            port: if port == 0 { 22 } else { port },
            username: username.to_string(),
            authentication,
            path: path.to_string(),
            known,
            runtime,
        })
    }

    /// Connects, checks the host key, signs in and opens the SFTP session.
    async fn session(&self) -> Result<SftpSession, String> {
        let seen = Arc::new(Mutex::new(None));
        let checker = Checker {
            known: self.known.clone(),
            seen: Arc::clone(&seen),
        };
        let config = Arc::new(client::Config {
            inactivity_timeout: Some(TIMEOUT),
            ..Default::default()
        });
        log::debug!("Connecting to the SFTP server");
        let connecting = client::connect(config, (self.host.as_str(), self.port), checker);
        let mut handle = match tokio::time::timeout(TIMEOUT, connecting).await {
            Err(_) => return Err(format!("the server {} did not answer in time", self.host)),
            Ok(Ok(handle)) => handle,
            Ok(Err(error)) => {
                let shown = seen.lock().ok().and_then(|s| s.clone());
                return Err(match shown {
                    Some(fingerprint) if self.known.is_some() => {
                        log::warn!("The SFTP server's host key changed");
                        format!("{HOST_KEY_PREFIX}changed:{fingerprint}")
                    }
                    Some(fingerprint) => format!("{HOST_KEY_PREFIX}unknown:{fingerprint}"),
                    None => format!("the server {} can't be reached: {error}", self.host),
                });
            }
        };
        let authenticated = match &self.authentication {
            Authentication::Password(password) => handle
                .authenticate_password(self.username.clone(), password.clone())
                .await
                .map_err(|e| e.to_string())?,
            Authentication::Key { path, passphrase } => {
                let passphrase = (!passphrase.is_empty()).then_some(passphrase.as_str());
                let key = russh::keys::load_secret_key(path, passphrase).map_err(|e| {
                    format!("the key file {path} can't be read: {e} (check the path and the passphrase)")
                })?;
                let hash = handle
                    .best_supported_rsa_hash()
                    .await
                    .map_err(|e| e.to_string())?
                    .flatten();
                handle
                    .authenticate_publickey(
                        self.username.clone(),
                        PrivateKeyWithHashAlg::new(Arc::new(key), hash),
                    )
                    .await
                    .map_err(|e| e.to_string())?
            }
        };
        if !authenticated.success() {
            return Err("the server refused the user name, the password or the key".to_string());
        }
        let channel = handle
            .channel_open_session()
            .await
            .map_err(|e| e.to_string())?;
        channel
            .request_subsystem(true, "sftp")
            .await
            .map_err(|e| format!("the server offers no SFTP: {e}"))?;
        SftpSession::new(channel.into_stream())
            .await
            .map_err(|e| format!("the SFTP session could not start: {e}"))
    }
}

/// The file's version: its size and modification time.
async fn version_of(sftp: &SftpSession, path: &str) -> Option<String> {
    let meta = sftp.metadata(path).await.ok()?;
    Some(format!(
        "{}-{}",
        meta.size.unwrap_or(0),
        meta.mtime.unwrap_or(0)
    ))
}

impl Destination for Sftp {
    fn test(&mut self) -> Result<(), String> {
        let this = &*self;
        this.runtime.block_on(async {
            let sftp = this.session().await?;
            sftp.canonicalize(".")
                .await
                .map_err(|e| format!("the server's folder can't be read: {e}"))?;
            let _ = sftp.close().await;
            log::info!("The SFTP server accepted the connection");
            Ok(())
        })
    }

    fn read(&mut self) -> Result<Option<Remote>, String> {
        let this = &*self;
        this.runtime.block_on(async {
            let sftp = this.session().await?;
            let Some(version) = version_of(&sftp, &this.path).await else {
                return Ok(None);
            };
            let bytes = sftp
                .read(this.path.clone())
                .await
                .map_err(|e| format!("the file could not be read: {e}"))?;
            let _ = sftp.close().await;
            Ok(Some(Remote { bytes, version }))
        })
    }

    fn write(&mut self, bytes: &[u8], expected: Option<&str>) -> Result<String, String> {
        let this = &*self;
        this.runtime.block_on(async {
            let sftp = this.session().await?;
            let temporary = format!("{}.part", this.path);
            let mut file = sftp
                .create(temporary.clone())
                .await
                .map_err(|e| format!("the file could not be created: {e}"))?;
            file.write_all(bytes)
                .await
                .map_err(|e| format!("the file could not be uploaded: {e}"))?;
            file.shutdown()
                .await
                .map_err(|e| format!("the upload could not be finished: {e}"))?;
            if version_of(&sftp, &this.path).await.as_deref() != expected {
                let _ = sftp.remove_file(temporary).await;
                return Err("the remote file changed during the sync".to_string());
            }
            // SFTP's rename does not replace a file: the complete new file is moved in right after
            // the old one is removed.
            if expected.is_some() {
                sftp.remove_file(this.path.clone())
                    .await
                    .map_err(|e| format!("the old file could not be replaced: {e}"))?;
            }
            sftp.rename(temporary.clone(), this.path.clone())
                .await
                .map_err(|e| {
                    format!(
                        "the new file could not be put in place (it is kept as {temporary}): {e}"
                    )
                })?;
            let version = version_of(&sftp, &this.path)
                .await
                .ok_or_else(|| "the uploaded file can't be found".to_string())?;
            let _ = sftp.close().await;
            Ok(version)
        })
    }
}

#[cfg(test)]
mod tests {
    //! Tests of the SFTP destination against a disposable SSH/SFTP server written for them, with
    //! throwaway keys made for these tests only (they protect nothing): a password and a key file, an
    //! unknown host key, a changed one, a wrong password and a file changed during the sync.

    use super::*;
    use russh::keys::PrivateKey;
    use russh::server::{self, Auth, Msg, Server as _, Session};
    use russh::{Channel, ChannelId};
    use russh_sftp::protocol::{
        Attrs, Data, File, FileAttributes, Handle, Name, OpenFlags, Status, StatusCode, Version,
    };
    use std::collections::HashMap;

    const HOST_KEY: &str = "-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
QyNTUxOQAAACCqYj+WtTmZOkQ3PfbwuqBPJRWHrsXeKiZ/JpuiHIlpiQAAAJiE9VByhPVQ
cgAAAAtzc2gtZWQyNTUxOQAAACCqYj+WtTmZOkQ3PfbwuqBPJRWHrsXeKiZ/JpuiHIlpiQ
AAAEDZbD4LiP4WuqRNgAfKHaLYMzJVNIx4Bpl0wI+/Xpgy46piP5a1OZk6RDc99vC6oE8l
FYeuxd4qJn8mm6IciWmJAAAAEGdvcmZvdS10ZXN0LWhvc3QBAgMEBQ==
-----END OPENSSH PRIVATE KEY-----
";
    const USER_KEY: &str = "-----BEGIN OPENSSH PRIVATE KEY-----
b3BlbnNzaC1rZXktdjEAAAAABG5vbmUAAAAEbm9uZQAAAAAAAAABAAAAMwAAAAtzc2gtZW
QyNTUxOQAAACBEe7+6lWeAeUTrM6ZkFHfMkCDQf+9I7ZMtQ3+agq0BjwAAAJhDmHPOQ5hz
zgAAAAtzc2gtZWQyNTUxOQAAACBEe7+6lWeAeUTrM6ZkFHfMkCDQf+9I7ZMtQ3+agq0Bjw
AAAEDCnNnHBmdf25ERnjLWtm+9tCdxKnDNGhnglRtAEc+zfkR7v7qVZ4B5ROszpmQUd8yQ
INB/70jtky1Df5qCrQGPAAAAEGdvcmZvdS10ZXN0LXVzZXIBAgMEBQ==
-----END OPENSSH PRIVATE KEY-----
";

    type Files = Arc<Mutex<HashMap<String, (Vec<u8>, u32)>>>;

    /// The files of the server's folder, and the clock giving each write a new modification time.
    #[derive(Clone, Default)]
    struct World {
        files: Files,
        clock: Arc<Mutex<u32>>,
    }

    /// The SSH side: who may sign in, and the SFTP subsystem.
    struct Ssh {
        world: World,
        channels: HashMap<ChannelId, Channel<Msg>>,
    }

    impl server::Handler for Ssh {
        type Error = russh::Error;

        async fn auth_password(
            &mut self,
            _user: &str,
            password: &str,
        ) -> Result<Auth, Self::Error> {
            Ok(if password == "right" {
                Auth::Accept
            } else {
                Auth::reject()
            })
        }

        async fn auth_publickey(
            &mut self,
            _user: &str,
            key: &PublicKey,
        ) -> Result<Auth, Self::Error> {
            let user = PrivateKey::from_openssh(USER_KEY).unwrap();
            Ok(if key.key_data() == user.public_key().key_data() {
                Auth::Accept
            } else {
                Auth::reject()
            })
        }

        async fn channel_open_session(
            &mut self,
            channel: Channel<Msg>,
            _session: &mut Session,
        ) -> Result<bool, Self::Error> {
            self.channels.insert(channel.id(), channel);
            Ok(true)
        }

        async fn subsystem_request(
            &mut self,
            id: ChannelId,
            name: &str,
            session: &mut Session,
        ) -> Result<(), Self::Error> {
            if name == "sftp" {
                if let Some(channel) = self.channels.remove(&id) {
                    session.channel_success(id)?;
                    let handler = Files2 {
                        world: self.world.clone(),
                        open: HashMap::new(),
                        next: 0,
                    };
                    tokio::spawn(russh_sftp::server::run(channel.into_stream(), handler));
                    return Ok(());
                }
            }
            session.channel_failure(id)?;
            Ok(())
        }
    }

    /// The SFTP side: a flat folder in memory.
    struct Files2 {
        world: World,
        open: HashMap<String, String>,
        next: u32,
    }

    fn ok(id: u32) -> Status {
        Status {
            id,
            status_code: StatusCode::Ok,
            error_message: "Ok".into(),
            language_tag: "en".into(),
        }
    }

    fn clean(path: &str) -> String {
        path.trim_start_matches("./")
            .trim_start_matches('/')
            .to_string()
    }

    impl russh_sftp::server::Handler for Files2 {
        type Error = StatusCode;

        fn unimplemented(&self) -> Self::Error {
            StatusCode::OpUnsupported
        }

        async fn init(
            &mut self,
            _v: u32,
            _e: HashMap<String, String>,
        ) -> Result<Version, Self::Error> {
            Ok(Version::new())
        }

        async fn realpath(&mut self, id: u32, _path: String) -> Result<Name, Self::Error> {
            Ok(Name {
                id,
                files: vec![File::dummy("/")],
            })
        }

        async fn stat(&mut self, id: u32, path: String) -> Result<Attrs, Self::Error> {
            match self.world.files.lock().unwrap().get(&clean(&path)) {
                Some((bytes, mtime)) => Ok(Attrs {
                    id,
                    attrs: FileAttributes {
                        size: Some(bytes.len() as u64),
                        mtime: Some(*mtime),
                        ..Default::default()
                    },
                }),
                None => Err(StatusCode::NoSuchFile),
            }
        }

        async fn open(
            &mut self,
            id: u32,
            filename: String,
            flags: OpenFlags,
            _attrs: FileAttributes,
        ) -> Result<Handle, Self::Error> {
            let name = clean(&filename);
            let mut files = self.world.files.lock().unwrap();
            if flags.contains(OpenFlags::CREATE) || flags.contains(OpenFlags::TRUNCATE) {
                files.insert(name.clone(), (Vec::new(), 1));
            } else if !files.contains_key(&name) {
                return Err(StatusCode::NoSuchFile);
            }
            self.next += 1;
            let handle = format!("h{}", self.next);
            self.open.insert(handle.clone(), name);
            Ok(Handle { id, handle })
        }

        async fn read(
            &mut self,
            id: u32,
            handle: String,
            offset: u64,
            len: u32,
        ) -> Result<Data, Self::Error> {
            let name = self.open.get(&handle).ok_or(StatusCode::Failure)?;
            let files = self.world.files.lock().unwrap();
            let bytes = &files.get(name).ok_or(StatusCode::NoSuchFile)?.0;
            let start = offset as usize;
            if start >= bytes.len() {
                return Err(StatusCode::Eof);
            }
            let end = (start + len as usize).min(bytes.len());
            Ok(Data {
                id,
                data: bytes[start..end].to_vec(),
            })
        }

        async fn write(
            &mut self,
            id: u32,
            handle: String,
            offset: u64,
            data: Vec<u8>,
        ) -> Result<Status, Self::Error> {
            let name = self.open.get(&handle).ok_or(StatusCode::Failure)?.clone();
            let mut clock = self.world.clock.lock().unwrap();
            *clock += 1;
            let mut files = self.world.files.lock().unwrap();
            let file = files.get_mut(&name).ok_or(StatusCode::NoSuchFile)?;
            let end = offset as usize + data.len();
            if file.0.len() < end {
                file.0.resize(end, 0);
            }
            file.0[offset as usize..end].copy_from_slice(&data);
            file.1 = *clock;
            Ok(ok(id))
        }

        async fn close(&mut self, id: u32, handle: String) -> Result<Status, Self::Error> {
            self.open.remove(&handle);
            Ok(ok(id))
        }

        async fn remove(&mut self, id: u32, filename: String) -> Result<Status, Self::Error> {
            match self.world.files.lock().unwrap().remove(&clean(&filename)) {
                Some(_) => Ok(ok(id)),
                None => Err(StatusCode::NoSuchFile),
            }
        }

        async fn rename(
            &mut self,
            id: u32,
            old: String,
            new: String,
        ) -> Result<Status, Self::Error> {
            let mut files = self.world.files.lock().unwrap();
            if files.contains_key(&clean(&new)) {
                return Err(StatusCode::Failure);
            }
            let file = files.remove(&clean(&old)).ok_or(StatusCode::NoSuchFile)?;
            files.insert(clean(&new), file);
            Ok(ok(id))
        }
    }

    /// Starts a server with a host key; returns its port and its files.
    fn start(host_key: &str) -> (u16, World) {
        let world = World::default();
        let served = world.clone();
        let key = PrivateKey::from_openssh(host_key).unwrap();
        let (sender, receiver) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let runtime = tokio::runtime::Builder::new_multi_thread()
                .enable_all()
                .build()
                .unwrap();
            runtime.block_on(async move {
                let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
                sender.send(listener.local_addr().unwrap().port()).unwrap();
                let config = Arc::new(server::Config {
                    keys: vec![key],
                    auth_rejection_time: Duration::from_millis(1),
                    auth_rejection_time_initial: Some(Duration::from_millis(0)),
                    ..Default::default()
                });
                struct Factory(World);
                impl server::Server for Factory {
                    type Handler = Ssh;
                    fn new_client(&mut self, _: Option<std::net::SocketAddr>) -> Ssh {
                        Ssh {
                            world: self.0.clone(),
                            channels: HashMap::new(),
                        }
                    }
                }
                let _ = Factory(served).run_on_socket(config, &listener).await;
            });
        });
        (receiver.recv().unwrap(), world)
    }

    fn fingerprint(key: &str) -> String {
        PrivateKey::from_openssh(key)
            .unwrap()
            .public_key()
            .fingerprint(HashAlg::Sha256)
            .to_string()
    }

    fn password(port: u16, pass: &str, known: Option<String>) -> Sftp {
        Sftp::new(
            "127.0.0.1",
            port,
            "ada",
            Authentication::Password(pass.into()),
            "sync.json",
            known,
        )
        .unwrap()
    }

    #[test]
    fn an_unknown_host_key_is_shown_and_nothing_is_sent_before_it_is_confirmed() {
        let (port, _) = start(HOST_KEY);
        let error = password(port, "right", None).test().unwrap_err();
        assert_eq!(
            error,
            format!("{HOST_KEY_PREFIX}unknown:{}", fingerprint(HOST_KEY))
        );
        password(port, "right", Some(fingerprint(HOST_KEY)))
            .test()
            .unwrap();
    }

    #[test]
    fn a_changed_host_key_is_refused() {
        let (port, _) = start(USER_KEY);
        let error = password(port, "right", Some(fingerprint(HOST_KEY)))
            .test()
            .unwrap_err();
        assert_eq!(
            error,
            format!("{HOST_KEY_PREFIX}changed:{}", fingerprint(USER_KEY))
        );
    }

    #[test]
    fn a_wrong_password_is_refused_without_repeating_it() {
        let (port, _) = start(HOST_KEY);
        let error = password(port, "wrong password", Some(fingerprint(HOST_KEY)))
            .test()
            .unwrap_err();
        assert!(error.contains("refused"), "{error}");
        assert!(!error.contains("wrong password"));
    }

    #[test]
    fn a_key_file_signs_in() {
        let (port, _) = start(HOST_KEY);
        let dir = std::env::temp_dir().join(format!("gorfou-sftp-key-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("id_test");
        std::fs::write(&path, USER_KEY).unwrap();
        let key = Authentication::Key {
            path: path.to_string_lossy().into(),
            passphrase: String::new(),
        };
        let mut sftp = Sftp::new(
            "127.0.0.1",
            port,
            "ada",
            key,
            "sync.json",
            Some(fingerprint(HOST_KEY)),
        )
        .unwrap();
        sftp.test().unwrap();
        let missing = Authentication::Key {
            path: dir.join("none").to_string_lossy().into(),
            passphrase: String::new(),
        };
        let mut sftp = Sftp::new(
            "127.0.0.1",
            port,
            "ada",
            missing,
            "sync.json",
            Some(fingerprint(HOST_KEY)),
        )
        .unwrap();
        assert!(sftp.test().unwrap_err().contains("key file"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn writes_reads_replaces_and_refuses_a_changed_file() {
        let (port, world) = start(HOST_KEY);
        let mut sftp = password(port, "right", Some(fingerprint(HOST_KEY)));
        assert_eq!(sftp.read().unwrap(), None);
        let first = sftp.write(b"one", None).unwrap();
        let read = sftp.read().unwrap().unwrap();
        assert_eq!(
            (read.bytes.as_slice(), read.version.as_str()),
            (&b"one"[..], first.as_str())
        );
        sftp.write(b"two", Some(&first)).unwrap();
        assert_eq!(world.files.lock().unwrap()["sync.json"].0, b"two");
        assert!(!world.files.lock().unwrap().contains_key("sync.json.part"));
        // Another computer changed it: the write is refused and nothing is lost.
        let current = sftp.read().unwrap().unwrap().version;
        world
            .files
            .lock()
            .unwrap()
            .insert("sync.json".into(), (b"other".to_vec(), 900));
        let error = sftp.write(b"three", Some(&current)).unwrap_err();
        assert!(error.contains("changed during the sync"), "{error}");
        assert_eq!(world.files.lock().unwrap()["sync.json"].0, b"other");
        assert!(!world.files.lock().unwrap().contains_key("sync.json.part"));
    }
}
