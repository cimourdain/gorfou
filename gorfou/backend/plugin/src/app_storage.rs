//! `AppStorage`, the only way the template's features (presets, themes, settings, …) save and load
//! their own data: named JSON items and collections of identified items, in the application's data
//! folder. The frontend asks for them through commands and never touches the file system.
//!
//! * A name is lowercase letters, digits and dashes: it can't lead outside the folder.
//! * A write goes through a temporary file and a rename: an interrupted write keeps the former
//!   content.
//! * A damaged item is reported by every read and kept: before a write replaces it, it is copied
//!   to `<name>.damaged.json`.
//! * A collection records each item's identifier and modification date, and each deletion, for
//!   Story SYN's merge.
//! * Items are written as plain JSON; Story CPP adds encryption in [`AppStorage::write_item`] and
//!   [`AppStorage::read_item`], without changing their callers.
//!
//! The application's own database goes through [`crate::storage`], not through this module.
//!
//! Exports [`AppStorage`], [`AppStorageError`], [`Collection`], [`CollectionItem`] and
//! [`CollectionDeletion`].

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::security::{Security, SecurityError};

/// What can go wrong in [`AppStorage`].
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AppStorageError {
    /// The name is not lowercase letters, digits and dashes.
    #[error("\"{0}\" is not a valid name: use lowercase letters, digits and dashes")]
    InvalidName(String),
    /// The item exists but can't be understood; it is kept as it is.
    #[error("the saved item \"{0}\" is damaged and was kept untouched")]
    Damaged(String),
    /// The folder or file can't be read or written.
    #[error("the data folder is not available: {0}")]
    Unavailable(String),
    /// The data is encrypted and the password was not entered yet.
    #[error("the data is locked: enter the password")]
    Locked,
}

/// One item of a collection.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CollectionItem {
    /// Its stable identifier.
    pub id: String,
    /// When it was last put, in milliseconds since the Unix epoch.
    pub modified: i64,
    /// Its content.
    pub data: Value,
}

/// The record of a removed item.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CollectionDeletion {
    /// The identifier the item had.
    pub id: String,
    /// When it was removed, in milliseconds since the Unix epoch.
    pub deleted: i64,
}

/// A saved collection: its items and the record of its deletions.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Collection {
    /// The items, in the order they were first put.
    #[serde(default)]
    pub items: Vec<CollectionItem>,
    /// The removed items.
    #[serde(default)]
    pub deletions: Vec<CollectionDeletion>,
}

/// The template's named-item storage, over one folder.
#[derive(Debug, Clone)]
pub struct AppStorage {
    dir: PathBuf,
    security: Arc<Security>,
    /// The names of files in the folder that another storage component owns (the database's), which
    /// re-encryption leaves alone.
    external: Vec<String>,
}

/// The current time in milliseconds since the Unix epoch.
fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

/// Writes a file through a temporary one next to it, so that a failure keeps the former content.
///
/// # Errors
///
/// [`AppStorageError::Unavailable`] when the folder or the file can't be written.
pub(crate) fn write_atomic(path: &Path, text: &str) -> Result<(), AppStorageError> {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let unavailable = |e: std::io::Error| AppStorageError::Unavailable(e.to_string());
    if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
        fs::create_dir_all(parent).map_err(unavailable)?;
    }
    let temporary = path.with_extension(format!(
        "json.{}-{}.tmp",
        std::process::id(),
        COUNTER.fetch_add(1, Ordering::Relaxed)
    ));
    fs::write(&temporary, text).map_err(unavailable)?;
    fs::rename(&temporary, path).map_err(|e| {
        let _ = fs::remove_file(&temporary);
        unavailable(e)
    })
}

impl AppStorage {
    /// Creates the storage of a folder, which need not exist yet.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// let _storage = AppStorage::new(std::env::temp_dir().join("gorfou-doc-app-storage"));
    /// ```
    pub fn new(dir: PathBuf) -> Self {
        let security = Arc::new(Security::new(&dir));
        Self::with_security(dir, security)
    }

    /// Creates the storage of a folder with the protection it shares with the other storage
    /// components (the database's), so that one password locks them all.
    ///
    /// # Examples
    ///
    /// ```
    /// use std::sync::Arc;
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// use tauri_plugin_template::security::Security;
    /// let dir = std::env::temp_dir().join("gorfou-doc-shared-security");
    /// let security = Arc::new(Security::new(&dir));
    /// let _storage = AppStorage::with_security(dir, security);
    /// ```
    pub fn with_security(dir: PathBuf, security: Arc<Security>) -> Self {
        Self {
            dir,
            security,
            external: Vec::new(),
        }
    }

    /// Names a file (without `.json`) that another storage component owns: re-encryption leaves it
    /// alone.
    pub fn with_external(mut self, name: &str) -> Self {
        self.external.push(name.to_string());
        self
    }

    /// The protection this storage shares.
    pub fn security(&self) -> Arc<Security> {
        Arc::clone(&self.security)
    }

    /// The data folder.
    pub fn dir(&self) -> &Path {
        &self.dir
    }

    /// Rewrites every item of the folder as the protection now asks: sealed while a password is
    /// set, in clear while it is being removed. An item already so is left as it is, so that it
    /// can be run again after an interruption. Files that aren't items (the marker, the backups of
    /// damaged items, the external ones) are left alone.
    ///
    /// # Errors
    ///
    /// [`AppStorageError::Locked`], [`AppStorageError::Unavailable`], [`AppStorageError::Damaged`]
    /// for an item that can't be read (nothing after it is rewritten).
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// let dir = std::env::temp_dir().join("gorfou-doc-rewrite-all");
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// let storage = AppStorage::new(dir.clone());
    /// storage.rewrite_all().unwrap();
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// ```
    pub fn rewrite_all(&self) -> Result<(), AppStorageError> {
        log::debug!("Rewriting the saved items");
        let entries = match fs::read_dir(&self.dir) {
            Ok(entries) => entries,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(e) => return Err(AppStorageError::Unavailable(e.to_string())),
        };
        for entry in entries.flatten() {
            let file = entry.file_name().to_string_lossy().into_owned();
            let Some(name) = file.strip_suffix(".json") else {
                continue;
            };
            let skipped = name == crate::security::MARKER_FILE.trim_end_matches(".json")
                || self.external.iter().any(|n| n == name)
                || self.path(name).is_err();
            if skipped {
                continue;
            }
            let text = fs::read_to_string(entry.path())
                .map_err(|e| AppStorageError::Unavailable(e.to_string()))?;
            if crate::security::is_sealed(&text) == self.security.seals_writes() {
                continue;
            }
            let plain = self.decode(name, text)?;
            write_atomic(&entry.path(), &self.encode(&plain)?)?;
        }
        Ok(())
    }

    /// Opens an item's text when it is sealed.
    fn decode(&self, name: &str, text: String) -> Result<String, AppStorageError> {
        if !crate::security::is_sealed(&text) {
            return Ok(text);
        }
        self.security.open(&text).map_err(|e| match e {
            SecurityError::Locked => AppStorageError::Locked,
            _ => {
                log::error!("A saved item can't be decrypted");
                AppStorageError::Damaged(name.to_string())
            }
        })
    }

    /// Seals an item's text when a password is set.
    fn encode(&self, text: &str) -> Result<String, AppStorageError> {
        if !self.security.seals_writes() {
            return Ok(text.to_string());
        }
        self.security.seal(text).map_err(|e| match e {
            SecurityError::Locked => AppStorageError::Locked,
            other => AppStorageError::Unavailable(other.to_string()),
        })
    }

    /// Gives the file of an item, after checking its name.
    ///
    /// # Errors
    ///
    /// [`AppStorageError::InvalidName`] for a name that isn't lowercase letters, digits and dashes
    /// (starting with a letter).
    fn path(&self, name: &str) -> Result<PathBuf, AppStorageError> {
        let valid = name.chars().next().is_some_and(|c| c.is_ascii_lowercase())
            && name
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
        if !valid {
            log::warn!("Refusing an invalid storage name");
            return Err(AppStorageError::InvalidName(name.to_string()));
        }
        Ok(self.dir.join(format!("{name}.json")))
    }

    /// Reads the text of an item: the one place where encryption will be removed.
    fn read_item(&self, name: &str) -> Result<Option<String>, AppStorageError> {
        match fs::read_to_string(self.path(name)?) {
            Ok(text) => self.decode(name, text).map(Some),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(AppStorageError::Unavailable(e.to_string())),
        }
    }

    /// Writes the text of an item: the one place where encryption will be added. A damaged former
    /// content is copied aside first.
    fn write_item(&self, name: &str, text: &str) -> Result<(), AppStorageError> {
        let path = self.path(name)?;
        if let Some(former) = self.read_item(name)? {
            if serde_json::from_str::<Value>(&former).is_err() {
                log::warn!("Keeping a damaged item before replacing it");
                write_atomic(&self.dir.join(format!("{name}.damaged.json")), &former)?;
            }
        }
        write_atomic(&path, &self.encode(text)?)
    }

    /// Loads an item.
    ///
    /// # Returns
    ///
    /// The item, or `None` when it was never saved.
    ///
    /// # Errors
    ///
    /// [`AppStorageError::InvalidName`], [`AppStorageError::Damaged`] when the file isn't JSON (it is
    /// kept), [`AppStorageError::Unavailable`].
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// let storage = AppStorage::new(std::env::temp_dir().join("gorfou-doc-load"));
    /// assert_eq!(storage.load("never-saved").unwrap(), None);
    /// assert!(storage.load("../escape").is_err());
    /// ```
    pub fn load(&self, name: &str) -> Result<Option<Value>, AppStorageError> {
        log::debug!("Loading a saved item");
        match self.read_item(name)? {
            None => Ok(None),
            Some(text) => serde_json::from_str(&text).map(Some).map_err(|_| {
                log::error!("A saved item is damaged");
                AppStorageError::Damaged(name.to_string())
            }),
        }
    }

    /// Saves an item, replacing the former content.
    ///
    /// # Errors
    ///
    /// [`AppStorageError::InvalidName`], [`AppStorageError::Unavailable`]; the former content is
    /// kept on failure.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// let dir = std::env::temp_dir().join("gorfou-doc-save-item");
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// let storage = AppStorage::new(dir.clone());
    /// storage.save("theme", &serde_json::json!({ "name": "dark" })).unwrap();
    /// assert_eq!(storage.load("theme").unwrap().unwrap()["name"], "dark");
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// ```
    pub fn save(&self, name: &str, value: &Value) -> Result<(), AppStorageError> {
        log::debug!("Saving an item");
        let text = serde_json::to_string_pretty(value)
            .map_err(|e| AppStorageError::Unavailable(e.to_string()))?;
        self.write_item(name, &text)
    }

    /// Deletes an item; deleting one that was never saved changes nothing.
    ///
    /// # Errors
    ///
    /// [`AppStorageError::InvalidName`], [`AppStorageError::Unavailable`].
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// let storage = AppStorage::new(std::env::temp_dir().join("gorfou-doc-delete"));
    /// storage.delete("never-saved").unwrap();
    /// ```
    pub fn delete(&self, name: &str) -> Result<(), AppStorageError> {
        log::debug!("Deleting an item");
        match fs::remove_file(self.path(name)?) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(AppStorageError::Unavailable(e.to_string())),
        }
    }

    /// Loads a collection; one never saved is empty.
    ///
    /// # Errors
    ///
    /// As [`AppStorage::load`]; a file that isn't a collection is [`AppStorageError::Damaged`].
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// let storage = AppStorage::new(std::env::temp_dir().join("gorfou-doc-collection"));
    /// assert!(storage.collection("presets").unwrap().items.is_empty());
    /// ```
    pub fn collection(&self, name: &str) -> Result<Collection, AppStorageError> {
        match self.load(name)? {
            None => Ok(Collection::default()),
            Some(value) => serde_json::from_value(value).map_err(|_| {
                log::error!("A saved collection is damaged");
                AppStorageError::Damaged(name.to_string())
            }),
        }
    }

    /// Adds or replaces an item of a collection, stamping its modification date; putting an item
    /// that was removed clears its deletion record.
    ///
    /// # Errors
    ///
    /// As [`AppStorage::collection`] and [`AppStorage::save`].
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// let dir = std::env::temp_dir().join("gorfou-doc-put");
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// let storage = AppStorage::new(dir.clone());
    /// storage.put("presets", "recent", serde_json::json!({ "search": "" })).unwrap();
    /// assert_eq!(storage.collection("presets").unwrap().items.len(), 1);
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// ```
    pub fn put(&self, name: &str, id: &str, data: Value) -> Result<(), AppStorageError> {
        log::debug!("Putting an item of a collection");
        let mut collection = self.collection(name)?;
        collection.deletions.retain(|d| d.id != id);
        let item = CollectionItem {
            id: id.to_string(),
            modified: now_millis(),
            data,
        };
        match collection.items.iter_mut().find(|i| i.id == id) {
            Some(existing) => *existing = item,
            None => collection.items.push(item),
        }
        self.save_collection(name, &collection)
    }

    /// Removes an item of a collection and records the deletion; an unknown id changes nothing.
    ///
    /// # Errors
    ///
    /// As [`AppStorage::collection`] and [`AppStorage::save`].
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::AppStorage;
    /// let storage = AppStorage::new(std::env::temp_dir().join("gorfou-doc-remove"));
    /// storage.remove("presets", "unknown").unwrap();
    /// ```
    pub fn remove(&self, name: &str, id: &str) -> Result<(), AppStorageError> {
        log::debug!("Removing an item of a collection");
        let mut collection = self.collection(name)?;
        let before = collection.items.len();
        collection.items.retain(|i| i.id != id);
        if collection.items.len() == before {
            return Ok(());
        }
        collection.deletions.push(CollectionDeletion {
            id: id.to_string(),
            deleted: now_millis(),
        });
        self.save_collection(name, &collection)
    }

    /// Replaces a whole collection, items and deletion records, keeping each item's identifier and
    /// modification date (what an import carries).
    ///
    /// # Errors
    ///
    /// As [`AppStorage::save`].
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::app_storage::{AppStorage, Collection};
    /// let dir = std::env::temp_dir().join("gorfou-doc-replace");
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// let storage = AppStorage::new(dir.clone());
    /// storage.replace_collection("presets", &Collection::default()).unwrap();
    /// assert!(storage.collection("presets").unwrap().items.is_empty());
    /// # let _ = std::fs::remove_dir_all(&dir);
    /// ```
    pub fn replace_collection(
        &self,
        name: &str,
        collection: &Collection,
    ) -> Result<(), AppStorageError> {
        log::debug!("Replacing a collection");
        self.save_collection(name, collection)
    }

    /// Saves a collection.
    fn save_collection(&self, name: &str, collection: &Collection) -> Result<(), AppStorageError> {
        let value = serde_json::to_value(collection)
            .map_err(|e| AppStorageError::Unavailable(e.to_string()))?;
        self.save(name, &value)
    }
}

#[cfg(test)]
mod tests {
    //! Tests of the named-item storage.

    use super::*;
    use serde_json::json;

    /// A storage over a folder of its own for a test.
    fn storage(name: &str) -> (AppStorage, PathBuf) {
        let dir =
            std::env::temp_dir().join(format!("gorfou-app-storage-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        (AppStorage::new(dir.clone()), dir)
    }

    /// Items round-trip, and a missing one is `None`.
    #[test]
    fn saves_loads_and_deletes_an_item() {
        let (storage, dir) = storage("item");
        assert_eq!(storage.load("settings").expect("loads"), None);
        storage.save("settings", &json!({ "a": 1 })).expect("saves");
        assert_eq!(
            storage.load("settings").expect("loads"),
            Some(json!({ "a": 1 }))
        );
        storage.delete("settings").expect("deletes");
        assert_eq!(storage.load("settings").expect("loads"), None);
        storage.delete("settings").expect("deleting twice is fine");
        let _ = fs::remove_dir_all(dir);
    }

    /// A name can't lead outside the folder.
    #[test]
    fn refuses_names_leading_outside_the_folder() {
        let (storage, dir) = storage("names");
        for name in [
            "../x", "a/b", "a\\b", "", ".hidden", "Up", "-dash", "a.b", "a b",
        ] {
            assert!(
                matches!(
                    storage.save(name, &json!(1)),
                    Err(AppStorageError::InvalidName(_))
                ),
                "{name}"
            );
            assert!(storage.load(name).is_err(), "{name}");
            assert!(storage.delete(name).is_err(), "{name}");
        }
        assert!(!dir.exists(), "nothing was written");
    }

    /// A damaged item is reported, kept, and copied aside before a save replaces it.
    #[test]
    fn reports_and_keeps_a_damaged_item() {
        let (storage, dir) = storage("damaged");
        fs::create_dir_all(&dir).expect("folder");
        fs::write(dir.join("presets.json"), "{broken").expect("file");
        assert_eq!(
            storage.load("presets"),
            Err(AppStorageError::Damaged("presets".into()))
        );
        assert_eq!(
            storage.collection("presets"),
            Err(AppStorageError::Damaged("presets".into()))
        );
        assert_eq!(
            fs::read_to_string(dir.join("presets.json")).expect("read"),
            "{broken"
        );
        storage.save("presets", &json!({})).expect("saves");
        assert_eq!(
            fs::read_to_string(dir.join("presets.damaged.json")).expect("read"),
            "{broken"
        );
        let _ = fs::remove_dir_all(dir);
    }

    /// An interrupted write leaves the former content and no temporary file in the way.
    #[test]
    fn a_failed_write_keeps_the_former_content() {
        let (storage, dir) = storage("atomic");
        storage.save("settings", &json!({ "a": 1 })).expect("saves");
        // A folder in the way of the rename makes the final step fail.
        let blocked = dir.join("blocked.json");
        fs::create_dir_all(blocked.join("inner")).expect("folder");
        assert!(storage.save("blocked", &json!(2)).is_err());
        assert_eq!(
            storage.load("settings").expect("loads"),
            Some(json!({ "a": 1 }))
        );
        let leftovers = fs::read_dir(&dir)
            .expect("dir")
            .filter_map(Result::ok)
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp"))
            .count();
        assert_eq!(leftovers, 0);
        let _ = fs::remove_dir_all(dir);
    }

    /// A collection stamps dates, replaces by id and records deletions.
    #[test]
    fn collection_records_identifiers_dates_and_deletions() {
        let (storage, dir) = storage("collection");
        storage
            .put("presets", "a", json!({ "n": 1 }))
            .expect("puts");
        storage
            .put("presets", "b", json!({ "n": 2 }))
            .expect("puts");
        storage
            .put("presets", "a", json!({ "n": 3 }))
            .expect("replaces");
        let collection = storage.collection("presets").expect("reads");
        assert_eq!(collection.items.len(), 2);
        assert_eq!(collection.items[0].data, json!({ "n": 3 }));
        assert!(collection.items.iter().all(|i| i.modified > 0));

        storage.remove("presets", "a").expect("removes");
        storage.remove("presets", "unknown").expect("ignores");
        let collection = storage.collection("presets").expect("reads");
        assert_eq!(collection.items.len(), 1);
        assert_eq!(collection.deletions.len(), 1);
        assert_eq!(collection.deletions[0].id, "a");

        storage.put("presets", "a", json!({})).expect("puts again");
        assert!(storage
            .collection("presets")
            .expect("reads")
            .deletions
            .is_empty());
        let _ = fs::remove_dir_all(dir);
    }

    /// A light cost for the tests.
    fn light() -> crate::security::Cost {
        crate::security::Cost {
            memory: 8,
            iterations: 1,
            parallelism: 1,
        }
    }

    /// Setting a password seals what exists, a later save is sealed, an unlocked read gives it back
    /// and removing the password makes the files plain again.
    #[test]
    fn items_are_sealed_with_a_password_and_plain_without() {
        let (_, dir) = storage("sealed");
        let security = Arc::new(Security::with_cost(&dir, light()));
        let storage = AppStorage::with_security(dir.clone(), Arc::clone(&security));
        storage
            .save("presets", &json!({ "name": "Recent" }))
            .unwrap();
        security.enable("a long password").unwrap();
        storage.rewrite_all().unwrap();
        let text = fs::read_to_string(dir.join("presets.json")).unwrap();
        assert!(crate::security::is_sealed(&text) && !text.contains("Recent"));
        storage.save("themes", &json!({ "name": "Dusk" })).unwrap();
        assert!(!fs::read_to_string(dir.join("themes.json"))
            .unwrap()
            .contains("Dusk"));
        assert_eq!(
            storage.load("themes").unwrap(),
            Some(json!({ "name": "Dusk" }))
        );
        assert!(fs::read_to_string(dir.join(crate::security::MARKER_FILE))
            .unwrap()
            .contains("argon2id"));

        // A new run is locked: reads fail, and nothing is overwritten.
        let reopened =
            AppStorage::with_security(dir.clone(), Arc::new(Security::with_cost(&dir, light())));
        assert_eq!(reopened.load("presets"), Err(AppStorageError::Locked));
        assert_eq!(
            reopened.save("presets", &json!({})),
            Err(AppStorageError::Locked)
        );
        assert!(!fs::read_to_string(dir.join("presets.json"))
            .unwrap()
            .contains("{}"));
        reopened.security().unlock("a long password").unwrap();
        assert_eq!(
            reopened.load("presets").unwrap(),
            Some(json!({ "name": "Recent" }))
        );

        security.begin_disable("a long password").unwrap();
        storage.rewrite_all().unwrap();
        security.finish_disable().unwrap();
        assert!(fs::read_to_string(dir.join("presets.json"))
            .unwrap()
            .contains("Recent"));
        let _ = fs::remove_dir_all(&dir);
    }

    /// An altered sealed item is reported damaged and kept as it is.
    #[test]
    fn an_altered_sealed_item_is_refused_and_kept() {
        let (_, dir) = storage("altered");
        let security = Arc::new(Security::with_cost(&dir, light()));
        security.enable("a long password").unwrap();
        let storage = AppStorage::with_security(dir.clone(), security);
        storage.save("presets", &json!({ "a": 1 })).unwrap();
        let path = dir.join("presets.json");
        let altered = format!("{}AAAA", fs::read_to_string(&path).unwrap());
        fs::write(&path, &altered).unwrap();
        assert_eq!(
            storage.load("presets"),
            Err(AppStorageError::Damaged("presets".to_string()))
        );
        assert_eq!(fs::read_to_string(&path).unwrap(), altered);
        let _ = fs::remove_dir_all(&dir);
    }

    /// Nothing but the storage components writes persisted content: a file written elsewhere in
    /// the backend's code would skip the encryption. The listed files are the components, and the
    /// commands that write a file the user chose.
    #[test]
    fn only_the_storage_components_write_files() {
        let allowed = [
            "app_storage.rs",
            "json.rs",
            "commands.rs",
            "security.rs",
            "local_file.rs",
            "tests.rs",
        ];
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");
        let mut offenders = Vec::new();
        for folder in [
            "gorfou/backend/plugin/src",
            "gorfou/backend/host/src",
            "app/backend/src",
        ] {
            scan(&root.join(folder), &allowed, &mut offenders);
        }
        assert!(
            offenders.is_empty(),
            "writes outside the storage components: {offenders:?}"
        );
    }

    /// Collects the Rust files under a folder that write files and are not allowed to.
    fn scan(dir: &Path, allowed: &[&str], offenders: &mut Vec<String>) {
        let Ok(entries) = fs::read_dir(dir) else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                scan(&path, allowed, offenders);
                continue;
            }
            let name = path.file_name().unwrap().to_string_lossy().into_owned();
            if !name.ends_with(".rs") || allowed.contains(&name.as_str()) {
                continue;
            }
            let text = fs::read_to_string(&path).unwrap();
            // The tests of a file may build their fixtures.
            let code = text.split("#[cfg(test)]").next().unwrap_or("");
            if ["fs::write(", "File::create(", "fs::rename(", "OpenOptions"]
                .iter()
                .any(|call| code.contains(call))
            {
                offenders.push(path.display().to_string());
            }
        }
    }
}
