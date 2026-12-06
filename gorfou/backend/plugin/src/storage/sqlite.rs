//! The SQLite implementation of [`Storage`], behind the `sqlite` feature: a database file with one
//! table of elements and one of deletion records.
//!
//! Every query is parameterized and the application's attributes are stored in one JSON column, so
//! that no attribute name ever becomes SQL. Exports [`SqliteStorage`].

use std::path::Path;

use rusqlite::{params, Connection};

use super::{Deletion, Element, Snapshot, Storage, StorageError};

/// Stores a [`Snapshot`] in a SQLite file; a write is one transaction, so a failure keeps the
/// previous content.
pub struct SqliteStorage {
    connection: Connection,
}

/// Turns a SQLite error into the storage's.
fn unavailable(error: rusqlite::Error) -> StorageError {
    StorageError::Unavailable(error.to_string())
}

impl SqliteStorage {
    /// Opens (and creates, with its tables) the database file.
    ///
    /// # Errors
    ///
    /// [`StorageError::Unavailable`] when the file can't be opened or prepared.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::storage::sqlite::SqliteStorage;
    /// let path = std::env::temp_dir().join("gorfou-doc.sqlite");
    /// # let _ = std::fs::remove_file(&path);
    /// assert!(SqliteStorage::open(&path).is_ok());
    /// # let _ = std::fs::remove_file(&path);
    /// ```
    pub fn open(path: &Path) -> Result<Self, StorageError> {
        log::debug!("Opening the SQLite database");
        if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
            std::fs::create_dir_all(parent)
                .map_err(|e| StorageError::Unavailable(e.to_string()))?;
        }
        let connection = Connection::open(path).map_err(unavailable)?;
        connection
            .execute_batch(
                "CREATE TABLE IF NOT EXISTS elements (
                     id TEXT PRIMARY KEY, title TEXT NOT NULL,
                     content TEXT NOT NULL, modified INTEGER NOT NULL);
                 CREATE TABLE IF NOT EXISTS deletions (
                     id TEXT PRIMARY KEY, deleted INTEGER NOT NULL);",
            )
            .map_err(unavailable)?;
        Ok(Self { connection })
    }
}

impl Storage for SqliteStorage {
    /// Reads both tables; a row whose content isn't JSON is a mismatch.
    fn read(&mut self) -> Result<Snapshot, StorageError> {
        log::debug!("Reading the SQLite database");
        let mut statement = self
            .connection
            .prepare("SELECT id, title, content, modified FROM elements ORDER BY rowid")
            .map_err(unavailable)?;
        let rows = statement
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i64>(3)?,
                ))
            })
            .map_err(unavailable)?;
        let mut elements = Vec::new();
        for row in rows {
            let (id, title, content, modified) = row.map_err(unavailable)?;
            let values = serde_json::from_str(&content)
                .map_err(|e| StorageError::Mismatch(format!("element \"{id}\": {e}")))?;
            elements.push(Element {
                id,
                title,
                values,
                modified,
            });
        }
        let mut statement = self
            .connection
            .prepare("SELECT id, deleted FROM deletions ORDER BY rowid")
            .map_err(unavailable)?;
        let deletions = statement
            .query_map([], |row| {
                Ok(Deletion {
                    id: row.get(0)?,
                    deleted: row.get(1)?,
                })
            })
            .map_err(unavailable)?
            .collect::<Result<Vec<_>, _>>()
            .map_err(unavailable)?;
        Ok(Snapshot {
            elements,
            deletions,
        })
    }

    /// Replaces both tables in one transaction.
    fn write(&mut self, snapshot: &Snapshot) -> Result<(), StorageError> {
        log::debug!("Writing the SQLite database");
        let transaction = self.connection.transaction().map_err(unavailable)?;
        transaction
            .execute("DELETE FROM elements", [])
            .map_err(unavailable)?;
        transaction
            .execute("DELETE FROM deletions", [])
            .map_err(unavailable)?;
        for element in &snapshot.elements {
            let content = serde_json::to_string(&element.values)
                .map_err(|e| StorageError::Unavailable(e.to_string()))?;
            transaction
                .execute(
                    "INSERT INTO elements (id, title, content, modified) VALUES (?1, ?2, ?3, ?4)",
                    params![element.id, element.title, content, element.modified],
                )
                .map_err(unavailable)?;
        }
        for deletion in &snapshot.deletions {
            transaction
                .execute(
                    "INSERT INTO deletions (id, deleted) VALUES (?1, ?2)",
                    params![deletion.id, deletion.deleted],
                )
                .map_err(unavailable)?;
        }
        transaction.commit().map_err(unavailable)
    }
}

#[cfg(test)]
mod tests {
    //! The SQLite implementation passes the same contract as the others.

    use super::*;
    use crate::storage::tests::contract;

    /// The password protection hides titles and values in the SQLite file and restores them.
    #[test]
    fn sqlite_storage_is_protected_by_the_password() {
        let dir = std::env::temp_dir().join(format!("gorfou-sqlite-enc-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("e.sqlite");
        crate::storage::encrypted::protection_holds(
            || Box::new(SqliteStorage::open(&path).expect("opens")),
            &dir,
        );
        let _ = std::fs::remove_dir_all(dir);
    }

    /// The contract holds over SQLite, and a hostile title or id is only data.
    #[test]
    fn sqlite_storage_honours_the_contract() {
        let dir = std::env::temp_dir().join(format!("gorfou-sqlite-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let n = std::cell::Cell::new(0);
        contract(|snapshot| {
            n.set(n.get() + 1);
            let mut storage =
                SqliteStorage::open(&dir.join(format!("{}.sqlite", n.get()))).expect("opens");
            storage.write(&snapshot).expect("writes");
            Box::new(storage)
        });

        let mut storage = SqliteStorage::open(&dir.join("hostile.sqlite")).expect("opens");
        let mut element = crate::storage::tests::element("x'); DROP TABLE elements;--");
        element.title = "Robert'); DROP TABLE elements;--".into();
        let snapshot = Snapshot {
            elements: vec![element],
            deletions: vec![],
        };
        storage.write(&snapshot).expect("writes");
        assert_eq!(storage.read().expect("reads"), snapshot);
        let _ = std::fs::remove_dir_all(dir);
    }
}
