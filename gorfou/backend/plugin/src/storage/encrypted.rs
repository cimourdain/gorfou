//! The password protection over any [`Storage`]: JSON, SQLite, PostgreSQL or an application's own.
//!
//! Each element's title and values are sealed together into one text, kept in the element's
//! `values` under the key `$enc`; its identifier and modification date, and the records of deleted
//! elements, stay readable, since a merge and the storage's own keys need them. Because the
//! protection works on the [`Snapshot`] the layer above exchanges, an implementation needs no
//! change to support it. Elements still in clear are read as they are, so that a database being
//! encrypted, or decrypted, is readable at every moment.
//!
//! Exports [`EncryptedStorage`].

use std::collections::BTreeMap;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::{Element, Snapshot, Storage, StorageError};
use crate::security::{is_sealed, Security, SecurityError};

/// The key, in an encrypted element's values, of its sealed content.
pub const SEALED_KEY: &str = "$enc";

/// What an encrypted element hides.
#[derive(Serialize, Deserialize)]
struct Hidden {
    title: String,
    values: BTreeMap<String, Value>,
}

/// Turns a protection's error into the storage's.
fn storage_error(error: SecurityError) -> StorageError {
    match error {
        SecurityError::Locked => StorageError::Locked,
        SecurityError::Damaged(reason) => StorageError::Mismatch(reason),
        other => StorageError::Unavailable(other.to_string()),
    }
}

/// Seals and opens the elements of the storage it wraps.
pub struct EncryptedStorage {
    inner: Box<dyn Storage>,
    security: Arc<Security>,
}

impl EncryptedStorage {
    /// Wraps a storage with the protection the application shares.
    ///
    /// # Examples
    ///
    /// ```
    /// use std::sync::Arc;
    /// use tauri_plugin_template::security::Security;
    /// use tauri_plugin_template::storage::{encrypted::EncryptedStorage, json::JsonStorage};
    /// let dir = std::env::temp_dir().join("gorfou-doc-encrypted");
    /// let security = Arc::new(Security::new(&dir));
    /// let _storage = EncryptedStorage::new(Box::new(JsonStorage::new(dir.join("e.json"))), security);
    /// ```
    pub fn new(inner: Box<dyn Storage>, security: Arc<Security>) -> Self {
        Self { inner, security }
    }
}

impl Storage for EncryptedStorage {
    /// Reads the inner storage and opens the sealed elements.
    ///
    /// # Errors
    ///
    /// [`StorageError::Locked`] when one is sealed and the password was not entered,
    /// [`StorageError::Mismatch`] for an altered one (nothing is overwritten).
    fn read(&mut self) -> Result<Snapshot, StorageError> {
        let mut snapshot = self.inner.read()?;
        for element in &mut snapshot.elements {
            let Some(Value::String(sealed)) = element.values.get(SEALED_KEY) else {
                continue;
            };
            if !is_sealed(sealed) {
                continue;
            }
            log::debug!("Opening a sealed element");
            let text = self.security.open(sealed).map_err(storage_error)?;
            let hidden: Hidden = serde_json::from_str(&text)
                .map_err(|e| StorageError::Mismatch(format!("a sealed element: {e}")))?;
            element.title = hidden.title;
            element.values = hidden.values;
        }
        Ok(snapshot)
    }

    /// Seals the elements when a password is set, then writes through the inner storage.
    ///
    /// # Errors
    ///
    /// [`StorageError::Locked`] when the key is not in memory, those of the inner storage.
    fn write(&mut self, snapshot: &Snapshot) -> Result<(), StorageError> {
        if !self.security.seals_writes() {
            return self.inner.write(snapshot);
        }
        log::debug!("Sealing the elements");
        let mut sealed = Snapshot {
            elements: Vec::with_capacity(snapshot.elements.len()),
            deletions: snapshot.deletions.clone(),
        };
        for element in &snapshot.elements {
            let hidden = Hidden {
                title: element.title.clone(),
                values: element.values.clone(),
            };
            let text = serde_json::to_string(&hidden)
                .map_err(|e| StorageError::Unavailable(e.to_string()))?;
            let mut values = BTreeMap::new();
            values.insert(
                SEALED_KEY.to_string(),
                Value::String(self.security.seal(&text).map_err(storage_error)?),
            );
            sealed.elements.push(Element {
                id: element.id.clone(),
                title: String::new(),
                values,
                modified: element.modified,
            });
        }
        self.inner.write(&sealed)
    }
}

/// Checks the protection over an implementation: with a password, what `raw` (a second handle on
/// the same database) reads holds no title nor value, only identifiers and dates, and the
/// protected handle reads everything back; in clear again once the password is removed. The
/// SQLite and PostgreSQL tests run it against their own database.
///
/// # Arguments
///
/// * `make` - opens a handle on the database, to wrap.
/// * `dir` - a folder for the marker.
///
/// # Panics
///
/// When a title or value stays readable or does not come back.
#[cfg(test)]
pub(crate) fn protection_holds(make: impl Fn() -> Box<dyn Storage>, dir: &std::path::Path) {
    use crate::security::Cost;
    use crate::storage::tests::element;

    std::fs::create_dir_all(dir).unwrap();
    let security = Arc::new(Security::with_cost(
        dir,
        Cost {
            memory: 8,
            iterations: 1,
            parallelism: 1,
        },
    ));
    let mut protected = EncryptedStorage::new(make(), security.clone());
    let snapshot = Snapshot {
        elements: vec![element("a"), element("b")],
        deletions: vec![],
    };
    protected.write(&snapshot).unwrap();
    assert_eq!(
        make().read().unwrap(),
        snapshot,
        "readable without a password"
    );

    security.enable("a long password").unwrap();
    protected.write(&snapshot).unwrap();
    let raw = make().read().unwrap();
    assert_eq!(raw.elements.len(), 2);
    for (seen, original) in raw.elements.iter().zip(&snapshot.elements) {
        assert_eq!(seen.id, original.id);
        assert_eq!(seen.modified, original.modified);
        assert!(seen.title.is_empty());
        assert_eq!(seen.values.keys().collect::<Vec<_>>(), vec![SEALED_KEY]);
    }
    assert_eq!(protected.read().unwrap(), snapshot, "back after unlocking");

    security.begin_disable("a long password").unwrap();
    let opened = protected.read().unwrap();
    protected.write(&opened).unwrap();
    security.finish_disable().unwrap();
    assert_eq!(make().read().unwrap(), snapshot, "plain again once removed");
}

#[cfg(test)]
mod tests {
    //! Tests of the protection over the in-memory and the JSON storages.

    use super::*;
    use crate::security::Cost;
    use crate::storage::json::JsonStorage;
    use crate::storage::tests::{element, MemoryStorage};

    const LIGHT: Cost = Cost {
        memory: 8,
        iterations: 1,
        parallelism: 1,
    };

    /// A folder of its own for a test.
    fn folder(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("gorfou-enc-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_json_file_hides_titles_and_values_but_not_identifiers() {
        let dir = folder("json");
        let security = Arc::new(Security::with_cost(&dir, LIGHT));
        let path = dir.join("elements.json");
        let mut storage =
            EncryptedStorage::new(Box::new(JsonStorage::new(path.clone())), security.clone());
        let snapshot = Snapshot {
            elements: vec![element("a")],
            deletions: vec![],
        };
        storage.write(&snapshot).unwrap();
        assert!(std::fs::read_to_string(&path)
            .unwrap()
            .contains(&element("a").title));
        security.enable("pass phrase").unwrap();
        storage.write(&snapshot).unwrap();
        let text = std::fs::read_to_string(&path).unwrap();
        assert!(!text.contains(&element("a").title) && text.contains("\"id\": \"a\""));
        assert_eq!(storage.read().unwrap(), snapshot);
        // A new session is locked until the password is entered.
        let reopened = Arc::new(Security::with_cost(&dir, LIGHT));
        let mut locked = EncryptedStorage::new(Box::new(JsonStorage::new(path)), reopened.clone());
        assert_eq!(locked.read(), Err(StorageError::Locked));
        reopened.unlock("pass phrase").unwrap();
        assert_eq!(locked.read().unwrap(), snapshot);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn the_protection_holds_over_the_json_file() {
        let dir = folder("holds");
        let path = dir.join("elements.json");
        protection_holds(|| Box::new(JsonStorage::new(path.clone())), &dir);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn plain_elements_stay_readable_and_removal_writes_them_in_clear() {
        let dir = folder("plain");
        let security = Arc::new(Security::with_cost(&dir, LIGHT));
        let plain = Snapshot {
            elements: vec![element("a")],
            deletions: vec![],
        };
        let mut storage =
            EncryptedStorage::new(Box::new(MemoryStorage(plain.clone())), security.clone());
        security.enable("pass phrase").unwrap();
        assert_eq!(
            storage.read().unwrap(),
            plain,
            "clear data is read while the password is set"
        );
        storage.write(&plain).unwrap();
        security.begin_disable("pass phrase").unwrap();
        let sealed = storage.read().unwrap();
        storage.write(&sealed).unwrap();
        security.finish_disable().unwrap();
        assert_eq!(storage.read().unwrap(), plain);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn an_altered_element_is_refused() {
        let dir = folder("altered");
        let security = Arc::new(Security::with_cost(&dir, LIGHT));
        security.enable("pass phrase").unwrap();
        let mut storage =
            EncryptedStorage::new(Box::new(MemoryStorage(Snapshot::default())), security);
        storage
            .write(&Snapshot {
                elements: vec![element("a")],
                deletions: vec![],
            })
            .unwrap();
        let mut snapshot = storage.inner.read().unwrap();
        if let Some(Value::String(text)) = snapshot.elements[0].values.get_mut(SEALED_KEY) {
            text.push_str("AAAA");
        }
        storage.inner.write(&snapshot).unwrap();
        assert!(matches!(storage.read(), Err(StorageError::Mismatch(_))));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
