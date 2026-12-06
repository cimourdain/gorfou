//! The sync service: what the sync commands, the sync background task and the exit hook share.
//!
//! The application binds it once at start (see [`start`]) with its [`SyncConfig`]: which destinations
//! it offers, its Google client if it has one, its package name and the key of its sync task. The
//! service then builds the destination from the settings and the secrets, runs one sync at a time,
//! remembers the outcome, tells the window when something changed (the `template-sync-changed`
//! event) and retries a failure that may pass (a network failure) a few times with growing delays.
//!
//! The task the application declares is [`run_task`], so that the template provides the sync run
//! and the application decides to have it. A paused sync runs nothing automatically; "Sync now"
//! always runs.
//!
//! Exports [`SyncConfig`], [`Status`], [`TestResult`], [`start`], [`global`], [`run_task`], [`on_exit`]
//! and the [`Service`] methods the commands call.

use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use serde::Serialize;
use serde_json::Value;
use tauri::Manager;

use super::merge::SetAside;
use super::settings::{self, KnownHost, SettingsView, SyncSecrets, SyncSettings};
use super::{Context, Destination, Options, Outcome};
use crate::app_storage::AppStorage;
use crate::storage::DatabaseState;
use crate::task_runner::{Frequency, TaskRunner, Unit};

/// The event sent to the window when the sync's state changed.
pub const EVENT: &str = "template-sync-changed";
/// The delays before the retries of a failed automatic sync, in seconds.
const RETRY_DELAYS: [u64; 3] = [60, 300, 900];

/// What the application declares of its sync.
#[derive(Debug, Clone, Copy)]
pub struct SyncConfig {
    /// The application's package name, which the sync file names (another application's file is refused).
    pub app: &'static str,
    /// The remote file's default name.
    pub file_name: &'static str,
    /// The destinations it offers: "sftp", "ftp", "drive". Each needs its cargo feature of the
    /// template; one without is never offered.
    pub destinations: &'static [&'static str],
    /// Its Google client: the identifier and the secret (both empty: none, then "drive" is not
    /// offered).
    pub google: (&'static str, &'static str),
    /// The key of the sync task it declares, which runs [`run_task`]; empty: sync is on demand only.
    pub task: &'static str,
}

/// How the service reaches the application, whatever its Tauri runtime.
trait Host: Send + Sync {
    /// Runs something with the application's database, if it has one.
    fn with_database(&self, f: &mut dyn FnMut(Option<&DatabaseState>));
    /// Sends an event to the window.
    fn emit(&self, event: &str, payload: &Value);
    /// Asks the task runner to run a task, and tells whether it knows the task.
    fn request_run(&self, task: &str, trigger: &str) -> Result<(), String>;
    /// Gives a schedule to a task when it has none.
    fn ensure_schedule(&self, task: &str, frequency: Frequency);
}

/// The host of a real application.
struct AppHost<R: tauri::Runtime>(tauri::AppHandle<R>);

impl<R: tauri::Runtime> Host for AppHost<R> {
    fn with_database(&self, f: &mut dyn FnMut(Option<&DatabaseState>)) {
        match self.0.try_state::<DatabaseState>() {
            Some(state) => f(Some(&state)),
            None => f(None),
        }
    }

    fn emit(&self, event: &str, payload: &Value) {
        use tauri::Emitter;
        if let Err(e) = self.0.emit(event, payload) {
            log::warn!("The sync event could not be sent: {e}");
        }
    }

    fn request_run(&self, task: &str, trigger: &str) -> Result<(), String> {
        let runner = self
            .0
            .try_state::<TaskRunner>()
            .ok_or("the application started no task runner")?;
        runner.0.request_run(task, trigger)
    }

    fn ensure_schedule(&self, task: &str, frequency: Frequency) {
        let Some(runner) = self.0.try_state::<TaskRunner>() else {
            return;
        };
        runner.0.ensure_loaded();
        if !runner.0.snapshot().schedules.iter().any(|s| s.task == task) {
            if let Err(e) = runner.0.put_schedule(None, task, frequency, now_millis()) {
                log::warn!("The sync's schedule could not be added: {e}");
            }
        }
    }
}

/// The service.
pub struct Service {
    config: SyncConfig,
    storage: AppStorage,
    host: Box<dyn Host>,
    /// Held during a run: one sync at a time.
    busy: Mutex<()>,
    /// The failures in a row of the automatic sync, for the retries.
    failures: AtomicU32,
    /// The sign-in in progress, if any.
    #[cfg(feature = "drive")]
    sign_in: Mutex<bool>,
}

static SERVICE: OnceLock<Arc<Service>> = OnceLock::new();

/// Binds the service to the application, once, and gets it going: the default schedule, and a sync
/// at start once the data can be read.
///
/// # Arguments
///
/// * `app` - the application handle.
/// * `config` - what the application declares.
/// * `storage` - the application's storage.
///
/// # Examples
///
/// ```text
/// sync::service::start(app, SYNC, storage.clone());
/// ```
pub fn start<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    config: SyncConfig,
    storage: AppStorage,
) {
    let service = Arc::new(Service {
        config,
        storage,
        host: Box::new(AppHost(app.clone())),
        busy: Mutex::new(()),
        failures: AtomicU32::new(0),
        #[cfg(feature = "drive")]
        sign_in: Mutex::new(false),
    });
    if SERVICE.set(Arc::clone(&service)).is_err() {
        log::warn!("The sync service was already started");
        return;
    }
    if config.task.is_empty() {
        return;
    }
    std::thread::spawn(move || {
        // Wait for the data to be readable (a password may be asked first).
        while !service.storage.security().status().unlocked {
            std::thread::sleep(Duration::from_secs(2));
        }
        service.host.ensure_schedule(
            service.config.task,
            Frequency::Every {
                every: 1,
                unit: Unit::Hours,
            },
        );
        if service.configured() && !service.paused() {
            log::info!("Syncing at start");
            if let Err(e) = service.host.request_run(service.config.task, "start") {
                log::warn!("The sync at start could not be requested: {e}");
            }
        }
    });
}

/// The service, once started.
///
/// # Errors
///
/// A message when the application started none.
pub fn global() -> Result<Arc<Service>, String> {
    SERVICE
        .get()
        .cloned()
        .ok_or_else(|| "the application offers no sync".to_string())
}

/// The sync background task's run: syncs once, unless sync is paused or not set up. The application
/// declares it in its tasks, as `run: tauri_plugin_template::sync::service::run_task`.
///
/// # Errors
///
/// The reason the sync failed.
///
/// # Examples
///
/// ```text
/// BackgroundTask { key: "sync", label: "Sync", description: "…", run: service::run_task }
/// ```
pub fn run_task(report: &crate::tasks::Report) -> Result<(), String> {
    let service = global()?;
    if !service.configured() {
        report("Sync is not set up: nothing to do.");
        return Ok(());
    }
    if service.paused() {
        report("Sync is paused: nothing to do.");
        return Ok(());
    }
    report("Syncing…");
    service.run_automatic().map(|_| ())
}

/// Syncs when the application exits, if sync is set up and not paused, waiting at most `wait`: a
/// sync that can't finish in that time is left for the next start (the remote file is only replaced
/// when the whole sync works, so stopping it loses nothing).
///
/// Does nothing when the application offers no sync.
///
/// # Examples
///
/// ```text
/// sync::service::on_exit(Duration::from_secs(5));
/// ```
pub fn on_exit(wait: Duration) {
    let Ok(service) = global() else { return };
    if service.config.task.is_empty()
        || !service.configured()
        || service.paused()
        || !service.storage.security().status().unlocked
    {
        return;
    }
    log::info!("Syncing at exit");
    let (sender, receiver) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let _ = sender.send(service.run_once(false));
    });
    if receiver.recv_timeout(wait).is_err() {
        log::warn!("The sync at exit did not finish in time: it is left for the next start");
    }
}

/// A destination offered by the application, as the page shows it.
#[derive(Debug, Clone, Serialize)]
pub struct DestinationInfo {
    /// "sftp", "ftp" or "drive".
    pub id: &'static str,
    /// Its name.
    pub label: &'static str,
}

/// A version set aside, as the page lists it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AsideInfo {
    /// Its place in the list, which restoring names.
    pub index: usize,
    /// What it is: "presets", "customThemes" or "data".
    pub kind: String,
    /// What it was called, as far as it tells.
    pub label: String,
    /// "local" or "remote": where it came from.
    pub side: String,
    /// Why it was set aside.
    pub reason: String,
    /// When, in milliseconds since the Unix epoch.
    pub when: i64,
}

/// Everything the Sync page shows.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// The settings, and which secrets are set.
    #[serde(flatten)]
    pub view: SettingsView,
    /// The destinations the application offers.
    pub destinations: Vec<DestinationInfo>,
    /// The last run.
    pub last: Option<Outcome>,
    /// The versions set aside.
    pub set_aside: Vec<AsideInfo>,
    /// How many copies of the local data are kept.
    pub backups: usize,
    /// A sync is running.
    pub running: bool,
    /// The secrets are stored encrypted (the application has a password).
    pub secrets_encrypted: bool,
    /// The remote file's default name.
    pub file_name: String,
    /// The application declares the automatic sync.
    pub automatic: bool,
}

/// What testing the connection found.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TestResult {
    /// It works.
    pub ok: bool,
    /// What to tell the user.
    pub message: String,
    /// The server's key, when the user must confirm it or it changed.
    pub host_key: Option<HostKeyQuestion>,
}

/// A host key to confirm.
#[derive(Debug, Clone, Serialize)]
pub struct HostKeyQuestion {
    /// Its SHA-256 fingerprint.
    pub fingerprint: String,
    /// It is not the key the user confirmed before: the server may not be the same.
    pub changed: bool,
}

/// The current time in milliseconds since the Unix epoch.
fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

impl Service {
    /// The destination is set.
    fn configured(&self) -> bool {
        settings::load_settings(&self.storage)
            .map(|s| s.destination.is_some())
            .unwrap_or(false)
    }

    /// Automatic sync is paused.
    fn paused(&self) -> bool {
        settings::load_settings(&self.storage)
            .map(|s| s.paused)
            .unwrap_or(false)
    }

    /// Whether the application offers a destination, with what it needs.
    fn offers(&self, id: &str) -> bool {
        if !self.config.destinations.contains(&id) {
            return false;
        }
        match id {
            "sftp" => cfg!(feature = "sftp"),
            "ftp" => cfg!(feature = "ftp"),
            "drive" => cfg!(feature = "drive") && !self.config.google.0.trim().is_empty(),
            _ => false,
        }
    }

    /// The remote file's path for a server: the setting, completed with the default name when it
    /// is empty or names a folder.
    fn remote_path(&self, settings: &SyncSettings) -> String {
        let path = settings.path.trim();
        if path.is_empty() {
            self.config.file_name.to_string()
        } else if path.ends_with('/') {
            format!("{path}{}", self.config.file_name)
        } else {
            path.to_string()
        }
    }

    /// Everything the Sync page shows.
    ///
    /// # Errors
    ///
    /// A message when the settings can't be read (the data is locked or damaged).
    pub fn status(&self) -> Result<Status, String> {
        let destinations = [
            ("sftp", "SFTP (SSH)"),
            ("ftp", "FTP / FTPS"),
            ("drive", "Google Drive"),
        ]
        .into_iter()
        .filter(|(id, _)| self.offers(id))
        .map(|(id, label)| DestinationInfo { id, label })
        .collect();
        let last = self
            .storage
            .load("sync-state")
            .ok()
            .flatten()
            .and_then(|v| serde_json::from_value(v["last"].clone()).ok());
        let set_aside = super::set_aside(&self.storage)
            .into_iter()
            .enumerate()
            .map(|(index, aside)| aside_info(index, &aside))
            .collect();
        let backups = self
            .storage
            .load("sync-backups")
            .ok()
            .flatten()
            .and_then(|v| v.as_array().map(Vec::len))
            .unwrap_or(0);
        Ok(Status {
            view: settings::view(&self.storage)?,
            destinations,
            last,
            set_aside,
            backups,
            running: self.busy.try_lock().is_err(),
            secrets_encrypted: self.storage.security().status().enabled,
            file_name: self.config.file_name.to_string(),
            automatic: !self.config.task.is_empty(),
        })
    }

    /// Tells the window the state changed.
    fn notify(&self) {
        if let Ok(status) = self.status() {
            if let Ok(value) = serde_json::to_value(status) {
                self.host.emit(EVENT, &value);
            }
        }
    }

    /// Saves the settings the window sends. The host keys the user confirmed are not the window's to
    /// change: they are kept as they were.
    ///
    /// # Errors
    ///
    /// A message when the destination is not offered or the data can't be written.
    pub fn set_settings(&self, mut new: SyncSettings) -> Result<(), String> {
        if let Some(id) = &new.destination {
            if !self.offers(id) {
                return Err(format!(
                    "this application does not offer the destination \"{id}\""
                ));
            }
        }
        new.known_hosts = settings::load_settings(&self.storage)?.known_hosts;
        settings::save_settings(&self.storage, &new)?;
        log::info!("The sync settings were saved");
        self.notify();
        Ok(())
    }

    /// Sets, changes or forgets secrets: a field left out is kept, an empty one is forgotten.
    ///
    /// # Errors
    ///
    /// A message when the data can't be written.
    pub fn set_secrets(
        &self,
        password: Option<String>,
        key_passphrase: Option<String>,
        file_password: Option<String>,
    ) -> Result<(), String> {
        let mut secrets = settings::load_secrets(&self.storage)?;
        if let Some(value) = password {
            secrets.password = value;
        }
        if let Some(value) = key_passphrase {
            secrets.key_passphrase = value;
        }
        if let Some(value) = file_password {
            if !value.is_empty() && value.chars().count() < 8 {
                return Err("the file's password needs at least 8 characters".to_string());
            }
            secrets.file_password = value;
        }
        settings::save_secrets(&self.storage, &secrets)?;
        log::info!("The sync secrets were saved");
        self.notify();
        Ok(())
    }

    /// Remembers a host key the user confirmed.
    ///
    /// # Errors
    ///
    /// A message when the data can't be written.
    pub fn trust_host(&self, fingerprint: &str) -> Result<(), String> {
        let mut current = settings::load_settings(&self.storage)?;
        let host = format!(
            "{}:{}",
            current.host.trim(),
            if current.port == 0 { 22 } else { current.port }
        );
        current.known_hosts.retain(|k| k.host != host);
        current.known_hosts.push(KnownHost {
            host,
            fingerprint: fingerprint.to_string(),
        });
        settings::save_settings(&self.storage, &current)?;
        log::info!("A host key was confirmed by the user");
        self.notify();
        Ok(())
    }

    /// Builds the destination the settings describe.
    fn destination(
        &self,
        current: &SyncSettings,
        secrets: &SyncSecrets,
    ) -> Result<Box<dyn Destination>, String> {
        let id = current
            .destination
            .as_deref()
            .ok_or("choose a destination first")?;
        if !self.offers(id) {
            return Err(format!(
                "this application does not offer the destination \"{id}\""
            ));
        }
        if matches!(id, "sftp" | "ftp") && current.host.trim().is_empty() {
            return Err("enter the server's name".to_string());
        }
        let path = self.remote_path(current);
        match id {
            #[cfg(feature = "sftp")]
            "sftp" => {
                use super::sftp::{Authentication, Sftp};
                let authentication = if current.auth == "key" {
                    Authentication::Key {
                        path: current.key_path.clone(),
                        passphrase: secrets.key_passphrase.clone(),
                    }
                } else {
                    Authentication::Password(secrets.password.clone())
                };
                let port = if current.port == 0 { 22 } else { current.port };
                let known = current
                    .known_hosts
                    .iter()
                    .find(|k| k.host == format!("{}:{port}", current.host.trim()))
                    .map(|k| k.fingerprint.clone());
                Ok(Box::new(Sftp::new(
                    current.host.trim(),
                    current.port,
                    &current.username,
                    authentication,
                    &path,
                    known,
                )?))
            }
            #[cfg(feature = "ftp")]
            "ftp" => Ok(Box::new(super::ftp::Ftp::new(
                current.host.trim(),
                current.port,
                &current.username,
                &secrets.password,
                &path,
                current.ftp_tls,
            ))),
            #[cfg(feature = "drive")]
            "drive" => {
                use super::drive::{Drive, Endpoints, GoogleClient};
                let client = GoogleClient::from_parts(self.config.google.0, self.config.google.1)
                    .ok_or("this application has no Google client")?;
                let name = if current.path.trim().is_empty() {
                    self.config.file_name
                } else {
                    current.path.trim()
                };
                Ok(Box::new(Drive::new(
                    client,
                    Endpoints::default(),
                    secrets.refresh_token.clone(),
                    name,
                )))
            }
            _ => Err(format!(
                "the destination \"{id}\" is not available in this build"
            )),
        }
    }

    /// Tests the connection.
    ///
    /// # Errors
    ///
    /// A message when the settings can't be read.
    pub fn test(&self) -> Result<TestResult, String> {
        let (current, secrets) = (
            settings::load_settings(&self.storage)?,
            settings::load_secrets(&self.storage)?,
        );
        let mut destination = match self.destination(&current, &secrets) {
            Ok(d) => d,
            Err(message) => {
                return Ok(TestResult {
                    ok: false,
                    message,
                    host_key: None,
                })
            }
        };
        Ok(match destination.test() {
            Ok(()) => TestResult {
                ok: true,
                message: "The connection works.".into(),
                host_key: None,
            },
            Err(message) => match host_key_question(&message) {
                Some(question) => TestResult {
                    ok: false,
                    message: if question.changed {
                        "The server's key is not the one you confirmed. It may not be the same server: nothing was sent.".into()
                    } else {
                        "This server is not known yet: check its fingerprint before trusting it."
                            .into()
                    },
                    host_key: Some(question),
                },
                None => TestResult {
                    ok: false,
                    message: sentence(&message),
                    host_key: None,
                },
            },
        })
    }

    /// Runs a sync now, on the user's request.
    ///
    /// # Errors
    ///
    /// The reason the sync failed.
    pub fn run_now(&self) -> Result<Outcome, String> {
        self.run_once(false)
    }

    /// Runs the automatic sync: a failure that may pass is retried later.
    fn run_automatic(self: &Arc<Self>) -> Result<Outcome, String> {
        let result = self.run_once(true);
        match &result {
            Ok(_) => self.failures.store(0, Ordering::SeqCst),
            Err(message) if retryable(message) => {
                let attempt = self.failures.fetch_add(1, Ordering::SeqCst) as usize;
                if let Some(delay) = RETRY_DELAYS.get(attempt) {
                    let this = Arc::clone(self);
                    let delay = *delay;
                    log::info!("The sync will be retried in {delay} seconds");
                    std::thread::spawn(move || {
                        std::thread::sleep(Duration::from_secs(delay));
                        if let Err(e) = this.host.request_run(this.config.task, "retry") {
                            log::warn!("The sync retry could not be requested: {e}");
                        }
                    });
                }
            }
            Err(_) => {}
        }
        result
    }

    /// One sync, with the settings, under the lock.
    fn run_once(&self, _automatic: bool) -> Result<Outcome, String> {
        let _guard = self
            .busy
            .try_lock()
            .map_err(|_| "a sync is already running".to_string())?;
        self.notify();
        let result = self.sync();
        drop(_guard);
        self.notify();
        result
    }

    fn sync(&self) -> Result<Outcome, String> {
        let (current, secrets) = (
            settings::load_settings(&self.storage)?,
            settings::load_secrets(&self.storage)?,
        );
        let mut destination = self.destination(&current, &secrets)?;
        let options = Options {
            file_password: current
                .protect
                .then(|| secrets.file_password.clone())
                .filter(|p| !p.is_empty()),
            cost: None,
        };
        if current.protect && options.file_password.is_none() {
            return Err("enter the password protecting the remote file first".to_string());
        }
        let mut result = Err("the application has no database".to_string());
        let mut ran = false;
        self.host.with_database(&mut |database| {
            ran = true;
            let context = Context {
                storage: &self.storage,
                database,
                app: self.config.app,
            };
            result = super::run(destination.as_mut(), &context, &options, now_millis());
        });
        if !ran {
            return Err("the application has no database".to_string());
        }
        result.map_err(|m| sentence(&m))
    }

    /// Restores a version a merge set aside.
    ///
    /// # Errors
    ///
    /// A message when it is no longer there or can't be written.
    pub fn restore(&self, index: usize) -> Result<(), String> {
        let mut result = Err("the application has no database".to_string());
        self.host.with_database(&mut |database| {
            let context = Context {
                storage: &self.storage,
                database,
                app: self.config.app,
            };
            result = super::restore(&context, index, now_millis());
        });
        self.notify();
        result
    }

    /// Forgets a version a merge set aside, without restoring it.
    ///
    /// # Errors
    ///
    /// A message when it is no longer there or the list can't be written.
    pub fn discard(&self, index: usize) -> Result<(), String> {
        super::discard(&self.storage, index)?;
        self.notify();
        Ok(())
    }

    /// Starts the Google sign-in: returns the address to open in the browser; the access is saved
    /// when the user finishes there.
    ///
    /// # Errors
    ///
    /// A message when no Google client is configured, or a sign-in is already waiting.
    #[cfg(feature = "drive")]
    pub fn google_sign_in(self: &Arc<Self>) -> Result<String, String> {
        use super::drive::{Endpoints, GoogleClient, SignIn};
        let client = GoogleClient::from_parts(self.config.google.0, self.config.google.1)
            .ok_or("this application has no Google client")?;
        let endpoints = Endpoints::default();
        let sign_in = SignIn::begin(&client, &endpoints)?;
        {
            let mut waiting = self.sign_in.lock().map_err(|_| "locked")?;
            if *waiting {
                return Err("a sign-in is already waiting for you in your browser".to_string());
            }
            *waiting = true;
        }
        let url = sign_in.url.clone();
        let this = Arc::clone(self);
        std::thread::spawn(move || {
            let result = sign_in.finish(&client, &endpoints).and_then(|token| {
                let mut secrets = settings::load_secrets(&this.storage)?;
                secrets.refresh_token = token;
                settings::save_secrets(&this.storage, &secrets)
            });
            match result {
                Ok(()) => log::info!("Signed in to Google"),
                Err(e) => log::warn!("The Google sign-in failed: {e}"),
            }
            if let Ok(mut waiting) = this.sign_in.lock() {
                *waiting = false;
            }
            this.notify();
        });
        Ok(url)
    }

    /// Forgets the Google access.
    ///
    /// # Errors
    ///
    /// A message when the data can't be written.
    pub fn google_sign_out(&self) -> Result<(), String> {
        let mut secrets = settings::load_secrets(&self.storage)?;
        secrets.refresh_token.clear();
        settings::save_secrets(&self.storage, &secrets)?;
        log::info!("Signed out of Google");
        self.notify();
        Ok(())
    }
}

/// Describes a version set aside.
fn aside_info(index: usize, aside: &SetAside) -> AsideInfo {
    let data = &aside.item.data;
    let label = ["title", "name"]
        .iter()
        .find_map(|key| data[*key].as_str())
        .unwrap_or(&aside.item.id)
        .to_string();
    AsideInfo {
        index,
        kind: aside.kind.clone(),
        label,
        side: aside.side.clone(),
        reason: aside.reason.clone(),
        when: aside.when,
    }
}

/// Reads a host key refusal.
fn host_key_question(message: &str) -> Option<HostKeyQuestion> {
    let rest = message.strip_prefix("HOSTKEY:")?;
    let (kind, fingerprint) = rest.split_once(':')?;
    Some(HostKeyQuestion {
        fingerprint: fingerprint.to_string(),
        changed: kind == "changed",
    })
}

/// Makes a message a sentence of the page: the first letter in capitals, a full stop at the end,
/// and the codes the code uses between itself taken out.
fn sentence(message: &str) -> String {
    let text = message.strip_prefix("SIGNIN:").unwrap_or(message);
    let text = match host_key_question(text) {
        Some(q) if q.changed => {
            "the server's key changed: it may not be the same server".to_string()
        }
        Some(_) => {
            "the server is not known yet: test the connection to confirm its key".to_string()
        }
        None => text.to_string(),
    };
    let mut chars = text.chars();
    let first = chars
        .next()
        .map(|c| c.to_uppercase().collect::<String>())
        .unwrap_or_default();
    let mut out = format!("{first}{}", chars.as_str());
    if !out.ends_with('.') {
        out.push('.');
    }
    out
}

/// Whether a failure may pass by itself, so that the automatic sync tries again.
fn retryable(message: &str) -> bool {
    let text = message.to_lowercase();
    text.contains("reached") || text.contains("in time") || text.contains("changed during")
}

#[cfg(test)]
mod tests {
    //! Tests of what the service says: sentences, refusals and the retry rule.

    use super::*;

    #[test]
    fn messages_become_sentences_without_the_internal_codes() {
        assert_eq!(
            sentence("the server can't be reached"),
            "The server can't be reached."
        );
        assert!(sentence("SIGNIN:sign in again").starts_with("Sign in again"));
        assert!(sentence("HOSTKEY:unknown:SHA256:abc").contains("not known"));
        assert!(!sentence("HOSTKEY:changed:SHA256:abc").contains("SHA256"));
    }

    #[test]
    fn a_host_key_refusal_is_read() {
        let q = host_key_question("HOSTKEY:changed:SHA256:xyz").unwrap();
        assert!(q.changed && q.fingerprint == "SHA256:xyz");
        assert!(host_key_question("nothing").is_none());
    }

    #[test]
    fn only_failures_that_may_pass_are_retried() {
        assert!(retryable("The server x can't be reached"));
        assert!(retryable("the remote file changed during the sync"));
        assert!(!retryable(
            "The server refused the user name, the password or the key"
        ));
        assert!(!retryable("Sign in again"));
    }
}
