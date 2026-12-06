//! The application's database: its structure and mock elements (declared in `app/data/`, which the
//! frontend reads too) and the implementation it chose, the template's JSON files.
//!
//! To use SQLite or PostgreSQL instead, replace the storage given to `Database::open` in [`open`]
//! (see the architecture page). Exports [`open`].

use std::path::Path;

use tauri_plugin_template::storage::json::JsonStorage;
use tauri_plugin_template::storage::{Database, Element, Structure};

/// The structure of the elements, shared with the frontend.
const STRUCTURE: &str = include_str!("../../data/structure.json");
/// The mock elements written into an empty database.
const MOCKS: &str = include_str!("../../data/mocks.json");

/// Opens the application's database in a data folder, seeding it with the mocks when empty.
///
/// # Arguments
///
/// * `data_dir` - the application's data folder; the elements file is created in it.
///
/// # Errors
///
/// A message naming the problem when the structure or the mocks are invalid, stored data doesn't
/// match the structure, or the file can't be read or written. Stored data is never overwritten.
///
/// # Examples
///
/// ```
/// let dir = std::env::temp_dir().join("gorfou-doc-data");
/// # let _ = std::fs::remove_dir_all(&dir);
/// let mut database = tauri_plugin_application::data::open(&dir).unwrap();
/// assert_eq!(database.list().unwrap().len(), 12);
/// # let _ = std::fs::remove_dir_all(&dir);
/// ```
pub fn open(data_dir: &Path) -> Result<Database, String> {
    log::debug!("Opening the application's database");
    let structure: Structure =
        serde_json::from_str(STRUCTURE).map_err(|e| format!("invalid structure.json: {e}"))?;
    let mocks: Vec<Element> =
        serde_json::from_str(MOCKS).map_err(|e| format!("invalid mocks.json: {e}"))?;
    let storage = JsonStorage::new(data_dir.join("elements.json"));
    Database::open(structure, Box::new(storage), mocks).map_err(|e| e.to_string())
}
