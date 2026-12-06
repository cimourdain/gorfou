//! The sync settings and the secrets they need.
//!
//! The settings (the destination, its server and path, whether the file is protected, whether sync
//! is paused) are the `sync-settings` item of `AppStorage`; the secrets (the server's password, the
//! key's passphrase, the file's password, Google's tokens) are the `sync-secrets` item, which is
//! encrypted when the application has a password and **readable in the data folder otherwise**:
//! the page says so. The window can set a secret but never reads one back: it only learns whether it
//! is set. Secrets are never exported, logged or committed.
//!
//! Exports [`SyncSettings`], [`SyncSecrets`], [`SettingsView`], [`load_settings`], [`save_settings`],
//! [`load_secrets`], [`save_secrets`] and [`view`].

use serde::{Deserialize, Serialize};

use crate::app_storage::AppStorage;

const SETTINGS: &str = "sync-settings";
const SECRETS: &str = "sync-secrets";

/// Where and how to sync.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SyncSettings {
    /// "sftp", "ftp" or "drive"; none: sync is not set up.
    pub destination: Option<String>,
    /// The server.
    pub host: String,
    /// Its port; 0 for the protocol's own.
    pub port: u16,
    /// The user name.
    pub username: String,
    /// The remote file's path (a folder is completed with the file's name).
    pub path: String,
    /// SFTP: "password" or "key".
    pub auth: String,
    /// SFTP: the private key file.
    pub key_path: String,
    /// FTP: encrypt the connection (FTPS). Plain FTP needs this off, explicitly.
    pub ftp_tls: bool,
    /// Protect the remote file with a password.
    pub protect: bool,
    /// Sync automatically is paused.
    pub paused: bool,
    /// SFTP: the fingerprints of the host keys the user confirmed, by host.
    pub known_hosts: Vec<KnownHost>,
}

impl Default for SyncSettings {
    /// Nothing set up; an FTP connection is encrypted unless the user chooses otherwise.
    fn default() -> Self {
        Self {
            destination: None,
            host: String::new(),
            port: 0,
            username: String::new(),
            path: String::new(),
            auth: "password".to_string(),
            key_path: String::new(),
            ftp_tls: true,
            protect: false,
            paused: false,
            known_hosts: Vec::new(),
        }
    }
}

/// A host key the user confirmed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct KnownHost {
    /// The host and port.
    pub host: String,
    /// The key's SHA-256 fingerprint.
    pub fingerprint: String,
}

/// The secrets of the sync.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SyncSecrets {
    /// The server's password.
    pub password: String,
    /// The private key's passphrase.
    pub key_passphrase: String,
    /// The password protecting the remote file.
    pub file_password: String,
    /// Google: the refresh token.
    pub refresh_token: String,
}

/// What the window may know: the settings and which secrets are set.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsView {
    /// The settings.
    pub settings: SyncSettings,
    /// The server's password is set.
    pub has_password: bool,
    /// The key's passphrase is set.
    pub has_key_passphrase: bool,
    /// The file's password is set.
    pub has_file_password: bool,
    /// Google access is granted.
    pub has_google_access: bool,
}

/// Reads the settings, the defaults when never saved.
///
/// # Errors
///
/// A message when the data is locked or damaged.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::app_storage::AppStorage;
/// use tauri_plugin_template::sync::settings::load_settings;
/// let storage = AppStorage::new(std::env::temp_dir().join("gorfou-doc-sync-settings"));
/// assert_eq!(load_settings(&storage).unwrap().destination, None);
/// ```
pub fn load_settings(storage: &AppStorage) -> Result<SyncSettings, String> {
    Ok(storage
        .load(SETTINGS)
        .map_err(|e| e.to_string())?
        .and_then(|v| serde_json::from_value(v).ok())
        .unwrap_or_default())
}

/// Saves the settings.
///
/// # Errors
///
/// A message when they can't be written.
pub fn save_settings(storage: &AppStorage, settings: &SyncSettings) -> Result<(), String> {
    let value = serde_json::to_value(settings).map_err(|e| e.to_string())?;
    storage.save(SETTINGS, &value).map_err(|e| e.to_string())
}

/// Reads the secrets, empty when never saved.
///
/// # Errors
///
/// A message when the data is locked or damaged.
pub fn load_secrets(storage: &AppStorage) -> Result<SyncSecrets, String> {
    Ok(storage
        .load(SECRETS)
        .map_err(|e| e.to_string())?
        .and_then(|v| serde_json::from_value(v).ok())
        .unwrap_or_default())
}

/// Saves the secrets.
///
/// # Errors
///
/// A message when they can't be written.
pub fn save_secrets(storage: &AppStorage, secrets: &SyncSecrets) -> Result<(), String> {
    let value = serde_json::to_value(secrets).map_err(|e| e.to_string())?;
    storage.save(SECRETS, &value).map_err(|e| e.to_string())
}

/// What the window may see of the settings and the secrets.
///
/// # Errors
///
/// A message when they can't be read.
pub fn view(storage: &AppStorage) -> Result<SettingsView, String> {
    let secrets = load_secrets(storage)?;
    Ok(SettingsView {
        settings: load_settings(storage)?,
        has_password: !secrets.password.is_empty(),
        has_key_passphrase: !secrets.key_passphrase.is_empty(),
        has_file_password: !secrets.file_password.is_empty(),
        has_google_access: !secrets.refresh_token.is_empty(),
    })
}

#[cfg(test)]
mod tests {
    //! Tests of the settings and the secrets.

    use super::*;

    #[test]
    fn a_new_setup_encrypts_ftp_and_signs_in_with_a_password() {
        let defaults = SyncSettings::default();
        assert!(defaults.ftp_tls && defaults.auth == "password" && defaults.destination.is_none());
        let parsed: SyncSettings = serde_json::from_str(r#"{ "destination": "ftp" }"#).unwrap();
        assert!(parsed.ftp_tls, "a field left out takes its default");
    }

    #[test]
    fn the_view_never_holds_a_secret_but_says_which_are_set() {
        let dir = std::env::temp_dir().join(format!("gorfou-sync-settings-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let storage = AppStorage::new(dir.clone());
        save_secrets(
            &storage,
            &SyncSecrets {
                password: "hunter2 hunter2".into(),
                ..Default::default()
            },
        )
        .unwrap();
        save_settings(
            &storage,
            &SyncSettings {
                destination: Some("sftp".into()),
                host: "example.org".into(),
                ..Default::default()
            },
        )
        .unwrap();
        let view = view(&storage).unwrap();
        let text = serde_json::to_string(&view).unwrap();
        assert!(!text.contains("hunter2"));
        assert!(view.has_password && !view.has_file_password);
        assert_eq!(view.settings.host, "example.org");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
