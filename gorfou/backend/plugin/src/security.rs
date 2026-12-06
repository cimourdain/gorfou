//! The password protection of the persisted data: the marker file, the key and the sealed text.
//!
//! The scheme (see DECISIONS.md, "Encryption of the persisted data"): a random 256-bit **data key**
//! encrypts the content (AES-256-GCM); the password only protects that key. It derives a key-
//! encryption key with Argon2id and a random salt, which seals the data key into the marker file,
//! `security.json`, kept in clear. A wrong password fails to open the sealed data key, before any
//! real data is touched, and changing the password re-seals the data key alone: nothing else is
//! rewritten. The data key lives in memory only, while the application runs; the password and the
//! derived key are never stored.
//!
//! A sealed text is `gorfou-enc:1:` and the Base64 of a random 12-byte nonce followed by the
//! ciphertext and its tag, so that an altered text is refused whole.
//!
//! Exports [`Security`], [`SecurityError`], [`Status`], [`Cost`], [`MARKER_FILE`] and [`is_sealed`].

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use aes_gcm::aead::rand_core::RngCore;
use aes_gcm::aead::{Aead, OsRng};
use aes_gcm::{Aes256Gcm, Key, KeyInit, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::Engine as _;
use serde::{Deserialize, Serialize};

/// The marker file's name, in the data folder. It is never encrypted.
pub const MARKER_FILE: &str = "security.json";

/// What starts every sealed text.
const PREFIX: &str = "gorfou-enc:1:";

/// The length of a key and of a salt, in bytes.
const KEY_LEN: usize = 32;

/// The length of an AES-GCM nonce, in bytes.
const NONCE_LEN: usize = 12;

/// What can go wrong with the password protection.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SecurityError {
    /// The data is encrypted and the password was not given yet.
    #[error("the data is locked: enter the password")]
    Locked,
    /// The password is not the right one.
    #[error("wrong password")]
    WrongPassword,
    /// A password is already set, or none is.
    #[error("{0}")]
    State(String),
    /// A sealed text or the marker is damaged or altered; it is kept untouched.
    #[error("the encrypted data is damaged or was altered: {0}")]
    Damaged(String),
    /// The marker can't be read or written.
    #[error("the data folder is not available: {0}")]
    Unavailable(String),
}

/// The cost of the key derivation: Argon2id's memory (KiB), passes and lanes, stored in the marker
/// so that a later version can change them without locking anyone out.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cost {
    /// The memory, in KiB.
    pub memory: u32,
    /// The number of passes.
    pub iterations: u32,
    /// The degree of parallelism.
    pub parallelism: u32,
}

impl Default for Cost {
    /// The OWASP-recommended minimum for Argon2id: 19 MiB, 2 passes, 1 lane.
    fn default() -> Self {
        Self {
            memory: 19 * 1024,
            iterations: 2,
            parallelism: 1,
        }
    }
}

/// Whether a password is set and whether the data is unlocked, as the frontend shows it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// A password is set: the persisted data is encrypted.
    pub enabled: bool,
    /// The key is in memory: the data can be read.
    pub unlocked: bool,
}

/// The marker file's content.
#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Marker {
    /// The format's version.
    version: u32,
    /// The derivation's name, always "argon2id".
    kdf: String,
    /// Its cost.
    cost: Cost,
    /// The random salt, in Base64.
    salt: String,
    /// The data key, sealed with the key the password derives; it verifies the password too.
    wrapped_key: String,
}

/// Says whether a text is a sealed one.
///
/// # Examples
///
/// ```
/// assert!(tauri_plugin_template::security::is_sealed("gorfou-enc:1:AAAA"));
/// assert!(!tauri_plugin_template::security::is_sealed("{}"));
/// ```
pub fn is_sealed(text: &str) -> bool {
    text.starts_with(PREFIX)
}

/// Fills a buffer with random bytes from the system.
fn random<const N: usize>() -> [u8; N] {
    let mut bytes = [0u8; N];
    OsRng.fill_bytes(&mut bytes);
    bytes
}

/// Seals bytes with a key.
fn seal_with(key: &[u8; KEY_LEN], plain: &[u8]) -> Result<String, SecurityError> {
    let nonce: [u8; NONCE_LEN] = random();
    let cipher = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key));
    let mut bytes = nonce.to_vec();
    bytes.extend(
        cipher
            .encrypt(Nonce::from_slice(&nonce), plain)
            .map_err(|_| SecurityError::Damaged("encryption failed".to_string()))?,
    );
    Ok(format!(
        "{PREFIX}{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

/// Opens a sealed text with a key.
///
/// # Errors
///
/// [`SecurityError::Damaged`] when the text is malformed or fails its authentication (a wrong key
/// or an altered text; the caller tells them apart).
fn open_with(key: &[u8; KEY_LEN], sealed: &str) -> Result<Vec<u8>, SecurityError> {
    let encoded = sealed
        .strip_prefix(PREFIX)
        .ok_or_else(|| SecurityError::Damaged("not a sealed text".to_string()))?;
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(encoded.trim())
        .map_err(|_| SecurityError::Damaged("the text is not valid".to_string()))?;
    if bytes.len() < NONCE_LEN {
        return Err(SecurityError::Damaged("the text is too short".to_string()));
    }
    let (nonce, cipher_text) = bytes.split_at(NONCE_LEN);
    Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(key))
        .decrypt(Nonce::from_slice(nonce), cipher_text)
        .map_err(|_| SecurityError::Damaged("the authentication failed".to_string()))
}

/// Derives the key a password gives with a salt.
fn derive(password: &str, salt: &[u8], cost: Cost) -> Result<[u8; KEY_LEN], SecurityError> {
    let params = Params::new(
        cost.memory,
        cost.iterations,
        cost.parallelism,
        Some(KEY_LEN),
    )
    .map_err(|e| SecurityError::Damaged(format!("the derivation's cost is invalid: {e}")))?;
    let mut key = [0u8; KEY_LEN];
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(password.as_bytes(), salt, &mut key)
        .map_err(|e| SecurityError::Damaged(format!("the key derivation failed: {e}")))?;
    Ok(key)
}

/// The password protection of one data folder: shared by the storage components, which seal what
/// they write and open what they read, and by the commands that set, change and remove the
/// password.
pub struct Security {
    /// The marker's path.
    marker: PathBuf,
    /// The cost new passwords use.
    cost: Cost,
    /// A password is set (the marker exists).
    enabled: AtomicBool,
    /// Writes are sealed: false while the password is being removed.
    sealing: AtomicBool,
    /// The data key, once unlocked.
    key: Mutex<Option<[u8; KEY_LEN]>>,
}

impl std::fmt::Debug for Security {
    /// Shows the status only: never the key.
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Security")
            .field("status", &self.status())
            .finish()
    }
}

impl Security {
    /// Opens the protection of a data folder: a marker there means a password is set, and the data
    /// is locked until [`Security::unlock`].
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::security::Security;
    /// let security = Security::new(&std::env::temp_dir().join("gorfou-doc-security-new"));
    /// assert!(!security.status().enabled);
    /// ```
    pub fn new(dir: &Path) -> Self {
        Self::with_cost(dir, Cost::default())
    }

    /// As [`Security::new`], with the cost new passwords use (lighter ones for the tests).
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::security::{Cost, Security};
    /// let cost = Cost { memory: 8, iterations: 1, parallelism: 1 };
    /// let _security = Security::with_cost(&std::env::temp_dir().join("gorfou-doc-cost"), cost);
    /// ```
    pub fn with_cost(dir: &Path, cost: Cost) -> Self {
        let marker = dir.join(MARKER_FILE);
        let enabled = marker.exists();
        if enabled {
            log::info!("A password is set: the data is locked until it is entered");
        }
        Self {
            marker,
            cost,
            enabled: AtomicBool::new(enabled),
            sealing: AtomicBool::new(true),
            key: Mutex::new(None),
        }
    }

    /// Locks the key slot.
    fn slot(&self) -> std::sync::MutexGuard<'_, Option<[u8; KEY_LEN]>> {
        self.key.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Says whether a password is set and the data unlocked.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::security::Security;
    /// let status = Security::new(&std::env::temp_dir().join("gorfou-doc-status")).status();
    /// assert!(!status.enabled && !status.unlocked);
    /// ```
    pub fn status(&self) -> Status {
        Status {
            enabled: self.enabled.load(Ordering::SeqCst),
            unlocked: self.slot().is_some(),
        }
    }

    /// Says whether what is written must be sealed: a password is set, and is not being removed.
    pub fn seals_writes(&self) -> bool {
        self.enabled.load(Ordering::SeqCst) && self.sealing.load(Ordering::SeqCst)
    }

    /// Reads the marker.
    fn read_marker(&self) -> Result<Marker, SecurityError> {
        let text = fs::read_to_string(&self.marker)
            .map_err(|e| SecurityError::Unavailable(e.to_string()))?;
        serde_json::from_str(&text)
            .map_err(|e| SecurityError::Damaged(format!("the marker file: {e}")))
    }

    /// Writes the marker atomically.
    fn write_marker(&self, marker: &Marker) -> Result<(), SecurityError> {
        let text = serde_json::to_string_pretty(marker)
            .map_err(|e| SecurityError::Unavailable(e.to_string()))?;
        crate::app_storage::write_atomic(&self.marker, &text)
            .map_err(|e| SecurityError::Unavailable(e.to_string()))
    }

    /// Opens the data key the marker seals, with a password.
    fn data_key(&self, password: &str) -> Result<[u8; KEY_LEN], SecurityError> {
        let marker = self.read_marker()?;
        let salt = base64::engine::general_purpose::STANDARD
            .decode(&marker.salt)
            .map_err(|_| SecurityError::Damaged("the marker's salt".to_string()))?;
        let kek = derive(password, &salt, marker.cost)?;
        // The authentication fails with a wrong password: it is the verification.
        let key = open_with(&kek, &marker.wrapped_key).map_err(|_| SecurityError::WrongPassword)?;
        key.try_into()
            .map_err(|_| SecurityError::Damaged("the data key's length".to_string()))
    }

    /// Checks a password against the marker, changing nothing.
    ///
    /// # Errors
    ///
    /// [`SecurityError::State`] when no password is set, [`SecurityError::WrongPassword`].
    pub fn verify(&self, password: &str) -> Result<(), SecurityError> {
        log::debug!("Checking a password");
        if !self.status().enabled {
            return Err(SecurityError::State("no password is set".to_string()));
        }
        self.data_key(password).map(|_| ())
    }

    /// Sets the first password: writes the marker, with a new random data key, and unlocks. The
    /// caller then re-encrypts what exists (the marker comes first, so an interruption leaves data
    /// that is still readable).
    ///
    /// # Errors
    ///
    /// [`SecurityError::State`] when a password is set or the given one is empty.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::security::{Cost, Security};
    /// let dir = std::env::temp_dir().join("gorfou-doc-enable");
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// std::fs::create_dir_all(&dir).unwrap();
    /// let cost = Cost { memory: 8, iterations: 1, parallelism: 1 };
    /// let security = Security::with_cost(&dir, cost);
    /// security.enable("correct horse").unwrap();
    /// let sealed = security.seal("secret").unwrap();
    /// assert_eq!(security.open(&sealed).unwrap(), "secret");
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// ```
    pub fn enable(&self, password: &str) -> Result<(), SecurityError> {
        if self.status().enabled {
            return Err(SecurityError::State(
                "a password is already set".to_string(),
            ));
        }
        if password.is_empty() {
            return Err(SecurityError::State("the password is empty".to_string()));
        }
        log::info!("Setting a password");
        let data_key: [u8; KEY_LEN] = random();
        self.write_marker(&self.sealed_marker(password, &data_key)?)?;
        *self.slot() = Some(data_key);
        self.sealing.store(true, Ordering::SeqCst);
        self.enabled.store(true, Ordering::SeqCst);
        Ok(())
    }

    /// Builds a marker sealing a data key under a password, with a new salt.
    fn sealed_marker(
        &self,
        password: &str,
        data_key: &[u8; KEY_LEN],
    ) -> Result<Marker, SecurityError> {
        let salt: [u8; KEY_LEN] = random();
        let kek = derive(password, &salt, self.cost)?;
        Ok(Marker {
            version: 1,
            kdf: "argon2id".to_string(),
            cost: self.cost,
            salt: base64::engine::general_purpose::STANDARD.encode(salt),
            wrapped_key: seal_with(&kek, data_key)?,
        })
    }

    /// Unlocks the data with the password; a wrong one is refused before any data is read.
    ///
    /// # Errors
    ///
    /// [`SecurityError::State`] when no password is set, [`SecurityError::WrongPassword`].
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::security::{Cost, Security};
    /// let dir = std::env::temp_dir().join("gorfou-doc-unlock");
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// std::fs::create_dir_all(&dir).unwrap();
    /// let cost = Cost { memory: 8, iterations: 1, parallelism: 1 };
    /// Security::with_cost(&dir, cost).enable("correct horse").unwrap();
    /// let reopened = Security::with_cost(&dir, cost);
    /// assert!(reopened.unlock("wrong").is_err());
    /// reopened.unlock("correct horse").unwrap();
    /// assert!(reopened.status().unlocked);
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// ```
    pub fn unlock(&self, password: &str) -> Result<(), SecurityError> {
        log::debug!("Unlocking the data");
        if !self.status().enabled {
            return Err(SecurityError::State("no password is set".to_string()));
        }
        let key = self.data_key(password)?;
        *self.slot() = Some(key);
        log::info!("The data is unlocked");
        Ok(())
    }

    /// Changes the password: only the sealed data key in the marker is rewritten.
    ///
    /// # Errors
    ///
    /// [`SecurityError::WrongPassword`] when `current` is wrong (nothing changes),
    /// [`SecurityError::State`] when no password is set or `new` is empty.
    pub fn change(&self, current: &str, new: &str) -> Result<(), SecurityError> {
        log::info!("Changing the password");
        if new.is_empty() {
            return Err(SecurityError::State(
                "the new password is empty".to_string(),
            ));
        }
        if !self.status().enabled {
            return Err(SecurityError::State("no password is set".to_string()));
        }
        let key = self.data_key(current)?;
        self.write_marker(&self.sealed_marker(new, &key)?)?;
        *self.slot() = Some(key);
        Ok(())
    }

    /// Starts removing the password: writes stop being sealed, so that the caller can rewrite
    /// everything in clear while the key still opens what is sealed. Call [`Security::finish_disable`] after.
    ///
    /// # Errors
    ///
    /// [`SecurityError::WrongPassword`] (nothing changes), [`SecurityError::State`].
    pub fn begin_disable(&self, current: &str) -> Result<(), SecurityError> {
        log::info!("Removing the password");
        self.verify(current)?;
        let key = self.data_key(current)?;
        *self.slot() = Some(key);
        self.sealing.store(false, Ordering::SeqCst);
        Ok(())
    }

    /// Ends the removal: deletes the marker (last, so that an interruption keeps it) and forgets the key.
    ///
    /// # Errors
    ///
    /// [`SecurityError::Unavailable`] when the marker can't be deleted.
    pub fn finish_disable(&self) -> Result<(), SecurityError> {
        match fs::remove_file(&self.marker) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(SecurityError::Unavailable(e.to_string())),
        }
        self.enabled.store(false, Ordering::SeqCst);
        self.sealing.store(true, Ordering::SeqCst);
        *self.slot() = None;
        Ok(())
    }

    /// Stops a removal that failed: writes are sealed again.
    pub fn abort_disable(&self) {
        self.sealing.store(true, Ordering::SeqCst);
    }

    /// Seals a text with the data key.
    ///
    /// # Errors
    ///
    /// [`SecurityError::Locked`] when the data key is not in memory.
    pub fn seal(&self, text: &str) -> Result<String, SecurityError> {
        let key = (*self.slot()).ok_or(SecurityError::Locked)?;
        seal_with(&key, text.as_bytes())
    }

    /// Opens a sealed text with the data key.
    ///
    /// # Errors
    ///
    /// [`SecurityError::Locked`], [`SecurityError::Damaged`] for an altered or malformed text.
    pub fn open(&self, sealed: &str) -> Result<String, SecurityError> {
        let key = (*self.slot()).ok_or(SecurityError::Locked)?;
        String::from_utf8(open_with(&key, sealed)?)
            .map_err(|_| SecurityError::Damaged("the content is not text".to_string()))
    }
}

/// Seals a text with a password of its own, for a portable file (an export): a salt and the cost
/// travel with it, so that the file alone and the password are enough anywhere.
///
/// The result is `gorfou-enc:1:` text holding, in JSON, the salt, the cost and the sealed content.
///
/// # Errors
///
/// [`SecurityError::State`] for an empty password.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::security::{open_with_password, seal_with_password, Cost};
/// let cost = Cost { memory: 8, iterations: 1, parallelism: 1 };
/// let sealed = seal_with_password("hello", "pw", cost).unwrap();
/// assert_eq!(open_with_password(&sealed, "pw").unwrap(), "hello");
/// ```
pub fn seal_with_password(text: &str, password: &str, cost: Cost) -> Result<String, SecurityError> {
    if password.is_empty() {
        return Err(SecurityError::State("the password is empty".to_string()));
    }
    let salt: [u8; KEY_LEN] = random();
    let key = derive(password, &salt, cost)?;
    let portable = serde_json::json!({
        "gorfouEncrypted": 1,
        "kdf": "argon2id",
        "cost": cost,
        "salt": base64::engine::general_purpose::STANDARD.encode(salt),
        "content": seal_with(&key, text.as_bytes())?,
    });
    Ok(portable.to_string())
}

/// Says whether a text is a file [`seal_with_password`] made.
///
/// # Examples
///
/// ```
/// assert!(!tauri_plugin_template::security::is_password_sealed("{\"elements\":[]}"));
/// ```
pub fn is_password_sealed(text: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(text)
        .ok()
        .is_some_and(|v| v.get("gorfouEncrypted").is_some())
}

/// Opens a text [`seal_with_password`] made.
///
/// # Errors
///
/// [`SecurityError::WrongPassword`] when the password is wrong, [`SecurityError::Damaged`] for a
/// malformed or altered file.
pub fn open_with_password(text: &str, password: &str) -> Result<String, SecurityError> {
    #[derive(Deserialize)]
    struct Portable {
        cost: Cost,
        salt: String,
        content: String,
    }
    let portable: Portable =
        serde_json::from_str(text).map_err(|e| SecurityError::Damaged(format!("the file: {e}")))?;
    let salt = base64::engine::general_purpose::STANDARD
        .decode(&portable.salt)
        .map_err(|_| SecurityError::Damaged("the salt".to_string()))?;
    let key = derive(password, &salt, portable.cost)?;
    // Authentication cannot tell a wrong password from an altered file: a file that is not even
    // well formed is damaged, anything else fails as a wrong password.
    let bytes = match open_with(&key, &portable.content) {
        Ok(bytes) => bytes,
        Err(SecurityError::Damaged(reason)) if reason == "the authentication failed" => {
            return Err(SecurityError::WrongPassword)
        }
        Err(other) => return Err(other),
    };
    String::from_utf8(bytes).map_err(|_| SecurityError::Damaged("the content".to_string()))
}

#[cfg(test)]
mod tests {
    //! Tests of the password protection.

    use super::*;

    /// A cheap cost, so that the tests run fast.
    const LIGHT: Cost = Cost {
        memory: 8,
        iterations: 1,
        parallelism: 1,
    };

    /// A folder of its own for a test.
    fn folder(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("gorfou-security-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn the_marker_never_holds_the_password_nor_the_key() {
        let dir = folder("marker");
        let security = Security::with_cost(&dir, LIGHT);
        security.enable("hunter2 hunter2").unwrap();
        let marker = fs::read_to_string(dir.join(MARKER_FILE)).unwrap();
        assert!(!marker.contains("hunter2"));
        assert!(marker.contains("argon2id") && marker.contains("wrappedKey"));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_wrong_password_is_refused_before_any_data_is_read() {
        let dir = folder("wrong");
        Security::with_cost(&dir, LIGHT)
            .enable("right one")
            .unwrap();
        let reopened = Security::with_cost(&dir, LIGHT);
        assert!(reopened.status().enabled && !reopened.status().unlocked);
        assert_eq!(
            reopened.unlock("wrong one"),
            Err(SecurityError::WrongPassword)
        );
        assert!(!reopened.status().unlocked);
        assert_eq!(reopened.seal("x"), Err(SecurityError::Locked));
        reopened.unlock("right one").unwrap();
        assert!(reopened.status().unlocked);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_sealed_text_round_trips_and_an_altered_one_is_refused() {
        let dir = folder("seal");
        let security = Security::with_cost(&dir, LIGHT);
        security.enable("pass phrase").unwrap();
        let sealed = security.seal("the content").unwrap();
        assert!(is_sealed(&sealed) && !sealed.contains("content"));
        assert_ne!(
            sealed,
            security.seal("the content").unwrap(),
            "a fresh nonce each time"
        );
        assert_eq!(security.open(&sealed).unwrap(), "the content");
        let mut altered = sealed.clone().into_bytes();
        let last = altered.len() - 6;
        altered[last] = if altered[last] == b'A' { b'B' } else { b'A' };
        assert!(matches!(
            security.open(&String::from_utf8(altered).unwrap()),
            Err(SecurityError::Damaged(_))
        ));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn changing_the_password_keeps_the_data_readable() {
        let dir = folder("change");
        let security = Security::with_cost(&dir, LIGHT);
        security.enable("first one").unwrap();
        let sealed = security.seal("kept").unwrap();
        assert_eq!(
            security.change("not it", "second one"),
            Err(SecurityError::WrongPassword)
        );
        security.change("first one", "second one").unwrap();
        let reopened = Security::with_cost(&dir, LIGHT);
        assert_eq!(
            reopened.unlock("first one"),
            Err(SecurityError::WrongPassword)
        );
        reopened.unlock("second one").unwrap();
        assert_eq!(reopened.open(&sealed).unwrap(), "kept");
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn removing_the_password_deletes_the_marker_last() {
        let dir = folder("remove");
        let security = Security::with_cost(&dir, LIGHT);
        security.enable("to remove").unwrap();
        assert_eq!(
            security.begin_disable("nope"),
            Err(SecurityError::WrongPassword)
        );
        assert!(security.seals_writes());
        security.begin_disable("to remove").unwrap();
        assert!(!security.seals_writes() && dir.join(MARKER_FILE).exists());
        security.finish_disable().unwrap();
        assert!(!dir.join(MARKER_FILE).exists() && !security.status().enabled);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_password_sealed_file_needs_only_the_file_and_the_password() {
        let sealed = seal_with_password("{\"a\":1}", "portable pw", LIGHT).unwrap();
        assert!(is_password_sealed(&sealed) && !sealed.contains("\"a\""));
        assert_eq!(
            open_with_password(&sealed, "portable pw").unwrap(),
            "{\"a\":1}"
        );
        assert_eq!(
            open_with_password(&sealed, "other"),
            Err(SecurityError::WrongPassword)
        );
        let mut value: serde_json::Value = serde_json::from_str(&sealed).unwrap();
        let content = value["content"].as_str().unwrap().to_string();
        value["content"] = format!("{content}AAAA").into();
        assert!(open_with_password(&value.to_string(), "portable pw").is_err());
        assert!(matches!(
            open_with_password("{", "x"),
            Err(SecurityError::Damaged(_))
        ));
    }
}
