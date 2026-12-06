//! The JSON implementation of [`Storage`]: one file holding the elements and the deletion records.
//!
//! Exports [`JsonStorage`].

use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};

use super::{Snapshot, Storage, StorageError};

/// Stores a [`Snapshot`] in one JSON file, written atomically (a temporary file, then a rename), so
/// that a failed write keeps the previous content.
pub struct JsonStorage {
    path: PathBuf,
}

impl JsonStorage {
    /// Creates the storage of a file, which need not exist yet (it then reads as empty).
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::storage::json::JsonStorage;
    /// let _storage = JsonStorage::new(std::env::temp_dir().join("elements.json"));
    /// ```
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }
}

impl Storage for JsonStorage {
    /// Reads the file; a missing file is an empty database, an unparsable one a mismatch that is
    /// never overwritten.
    fn read(&mut self) -> Result<Snapshot, StorageError> {
        log::debug!("Reading the JSON database");
        match fs::read_to_string(&self.path) {
            Ok(text) => serde_json::from_str(&text)
                .map_err(|e| StorageError::Mismatch(format!("the file is not valid: {e}"))),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Snapshot::default()),
            Err(e) => Err(StorageError::Unavailable(e.to_string())),
        }
    }

    /// Writes the file through a temporary one next to it.
    fn write(&mut self, snapshot: &Snapshot) -> Result<(), StorageError> {
        log::debug!("Writing the JSON database");
        let unavailable = |e: std::io::Error| StorageError::Unavailable(e.to_string());
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent).map_err(unavailable)?;
        }
        let text = serde_json::to_string_pretty(snapshot)
            .map_err(|e| StorageError::Unavailable(e.to_string()))?;
        // A name of its own, so that two writers never share a temporary file.
        static COUNTER: AtomicU64 = AtomicU64::new(0);
        let temporary = self.path.with_extension(format!(
            "json.{}-{}.tmp",
            std::process::id(),
            COUNTER.fetch_add(1, Ordering::Relaxed)
        ));
        fs::write(&temporary, text).map_err(unavailable)?;
        fs::rename(&temporary, &self.path).map_err(unavailable)
    }
}

#[cfg(test)]
mod tests {
    //! Tests of the JSON implementation.

    use super::*;
    use crate::storage::tests::{contract, structure};
    use crate::storage::Database;

    /// A folder of its own for a test.
    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("gorfou-json-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    /// The contract holds over files.
    #[test]
    fn json_storage_honours_the_contract() {
        let dir = folder("contract");
        contract(|snapshot| {
            let path = dir.join("elements.json");
            let mut storage = JsonStorage::new(path);
            storage.write(&snapshot).expect("writes");
            if snapshot == Snapshot::default() {
                let _ = fs::remove_file(&storage.path);
            }
            Box::new(storage)
        });
        let _ = fs::remove_dir_all(dir);
    }

    /// A corrupt file fails clearly and stays as it was.
    #[test]
    fn corrupt_file_is_kept() {
        let dir = folder("corrupt");
        fs::create_dir_all(&dir).expect("folder");
        let path = dir.join("elements.json");
        fs::write(&path, "not json").expect("file");
        let result = Database::open(
            structure(),
            Box::new(JsonStorage::new(path.clone())),
            vec![],
        );
        assert!(matches!(result, Err(StorageError::Mismatch(_))));
        assert_eq!(fs::read_to_string(&path).expect("read"), "not json");
        let _ = fs::remove_dir_all(dir);
    }
}
