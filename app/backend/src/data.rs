//! The application's database: its structure and mock elements (declared in `app/data/`, which the
//! frontend reads too) and the implementation it chose, the template's JSON files.
//!
//! To use SQLite or PostgreSQL instead, replace the storage given to `Database::open` in [`open`]
//! (see the architecture page). The mocks name their pictures by file (`images/<file>`, in
//! `app/data/images/`): the build embeds those files, and seeding turns each name into a `data:`
//! address the frontend can show. Exports [`open`] and [`DATABASE_FILE`].

use std::path::Path;
use std::sync::Arc;

use base64::Engine as _;
use serde_json::Value;
use tauri_plugin_template::security::Security;
use tauri_plugin_template::storage::encrypted::EncryptedStorage;
use tauri_plugin_template::storage::json::JsonStorage;
use tauri_plugin_template::storage::{AttributeType, Database, Element, Structure};

/// The name, without `.json`, of the file holding the elements: the database's own, which the
/// template's re-encryption of its items leaves to the database.
pub const DATABASE_FILE: &str = "elements";

/// The structure of the elements, shared with the frontend.
const STRUCTURE: &str = include_str!("../../data/structure.json");
/// The mock elements written into an empty database.
const MOCKS: &str = include_str!("../../data/mocks.json");

/// The pictures of `app/data/images/`, embedded by the build script: `(name, bytes)`.
const IMAGES: &[(&str, &[u8])] = include!(concat!(env!("OUT_DIR"), "/embedded_images.rs"));

/// Replaces, in the mocks' image attributes (`thumbnails`), each picture's file name with a `data:` address.
///
/// # Arguments
///
/// * `structure` - tells which attributes hold images.
/// * `mocks` - the mock elements, changed in place.
/// * `files` - the embedded pictures, `(name, bytes)`.
///
/// # Errors
///
/// A message naming the element and the file when a name matches no embedded picture. An address
/// that already is a URL or a `data:` address is kept.
///
/// # Examples
///
/// ```text
/// resolve_images(&structure, &mut mocks, IMAGES)?; // "images/a.png" -> "data:image/png;base64,…"
/// ```
fn resolve_images(
    structure: &Structure,
    mocks: &mut [Element],
    files: &[(&str, &[u8])],
) -> Result<(), String> {
    for attribute in structure
        .attributes
        .iter()
        .filter(|a| a.kind == AttributeType::Images)
    {
        for element in mocks.iter_mut() {
            let Some(Value::Array(names)) = element.values.get_mut(&attribute.key) else {
                continue;
            };
            for name in names.iter_mut() {
                let Some(text) = name.as_str() else { continue };
                if text.starts_with("data:") || text.contains("://") {
                    continue;
                }
                let (_, bytes) = files.iter().find(|(n, _)| *n == text).ok_or_else(|| {
                    format!(
                        "the picture {text} of {} is not in app/data/images/",
                        element.id
                    )
                })?;
                log::debug!("Embedding the picture {text} of {}", element.id);
                let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
                *name = Value::String(format!("data:image/png;base64,{encoded}"));
            }
        }
    }
    Ok(())
}

/// Opens the application's database in a data folder, seeding it with the mocks when empty.
///
/// # Arguments
///
/// * `data_dir` - the application's data folder; the elements file is created in it.
/// * `security` - the password protection shared with the template's storage.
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
/// let security = std::sync::Arc::new(tauri_plugin_template::security::Security::new(&dir));
/// let mut database = tauri_plugin_application::data::open(&dir, security).unwrap();
/// assert_eq!(database.list().unwrap().len(), 12);
/// # let _ = std::fs::remove_dir_all(&dir);
/// ```
pub fn open(data_dir: &Path, security: Arc<Security>) -> Result<Database, String> {
    log::debug!("Opening the application's database");
    let structure: Structure =
        serde_json::from_str(STRUCTURE).map_err(|e| format!("invalid structure.json: {e}"))?;
    let mut mocks: Vec<Element> =
        serde_json::from_str(MOCKS).map_err(|e| format!("invalid mocks.json: {e}"))?;
    resolve_images(&structure, &mut mocks, IMAGES)?;
    let storage = EncryptedStorage::new(
        Box::new(JsonStorage::new(
            data_dir.join(format!("{DATABASE_FILE}.json")),
        )),
        security,
    );
    Database::open(structure, Box::new(storage), mocks).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mock_pictures_become_data_addresses() {
        let structure: Structure = serde_json::from_str(STRUCTURE).unwrap();
        let mut mocks: Vec<Element> = serde_json::from_str(MOCKS).unwrap();
        resolve_images(&structure, &mut mocks, IMAGES).unwrap();
        let with: Vec<_> = mocks
            .iter()
            .filter(|e| e.values.contains_key("thumbnails"))
            .collect();
        assert_eq!(with.len(), 9);
        let first = with[0].values["thumbnails"][0].as_str().unwrap();
        assert!(first.starts_with("data:image/png;base64,"));
        assert!(mocks.iter().any(|e| !e.values.contains_key("thumbnails")));
    }

    #[test]
    fn an_unknown_picture_is_an_error() {
        let structure: Structure = serde_json::from_str(STRUCTURE).unwrap();
        let mut mocks: Vec<Element> = serde_json::from_str(MOCKS).unwrap();
        let error = resolve_images(&structure, &mut mocks, &[]).unwrap_err();
        assert!(error.contains("images/element-01-1.png"));
    }

    /// The mocks' own titles and one value, which are readable in a clear file.
    fn mock_samples() -> Vec<String> {
        let mocks: Vec<Element> = serde_json::from_str(MOCKS).unwrap();
        mocks.into_iter().map(|e| e.title).collect()
    }

    /// The example's elements file holds the mock values without a password, none of them once one
    /// is set, and they come back after unlocking; the file is plain again once the password is
    /// removed. It stays the same through the same steps the commands take.
    #[test]
    fn the_elements_file_is_readable_without_a_password_and_unreadable_with_one() {
        use tauri_plugin_template::app_storage::AppStorage;
        use tauri_plugin_template::security::Cost;

        let dir = std::env::temp_dir().join(format!("gorfou-e2e-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let light = Cost {
            memory: 8,
            iterations: 1,
            parallelism: 1,
        };
        let security = Arc::new(Security::with_cost(&dir, light));
        let storage = AppStorage::with_security(dir.clone(), Arc::clone(&security))
            .with_external(DATABASE_FILE);
        let mut database = open(&dir, Arc::clone(&security)).unwrap();
        let file = dir.join(format!("{DATABASE_FILE}.json"));
        let titles = mock_samples();
        let clear = std::fs::read_to_string(&file).unwrap();
        assert!(titles.iter().all(|t| clear.contains(t.as_str())));

        security.enable("a long password").unwrap();
        storage.rewrite_all().unwrap();
        database.rewrite().unwrap();
        let sealed = std::fs::read_to_string(&file).unwrap();
        assert!(
            titles.iter().all(|t| !sealed.contains(t.as_str())),
            "no title is readable"
        );
        assert!(!sealed.contains("data:image"), "no picture is readable");

        // A new run starts locked, and everything comes back after unlocking.
        let reopened = Arc::new(Security::with_cost(&dir, light));
        let mut locked = open(&dir, Arc::clone(&reopened)).unwrap();
        assert!(locked.list().is_err());
        reopened.unlock("a long password").unwrap();
        assert_eq!(locked.list().unwrap().len(), titles.len());

        security.begin_disable("a long password").unwrap();
        storage.rewrite_all().unwrap();
        database.rewrite().unwrap();
        security.finish_disable().unwrap();
        let again = std::fs::read_to_string(&file).unwrap();
        assert!(titles.iter().all(|t| again.contains(t.as_str())));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
