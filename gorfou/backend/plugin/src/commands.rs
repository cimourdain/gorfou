//! The template's commands, registered in [`crate::init`] and allowed by `permissions/default.toml`.
//!
//! The application is portable when it runs unpacked from the Windows portable archive
//! (`gorfou/scripts/portable-archive.mjs`), which holds a marker file next to the executable. An
//! installer never writes that file. The marker only tells the two forms apart, to offer to see a
//! release instead of installing an update: both forms use the same data folder, which comes from
//! the identifier.
//!
//! [`list_elements`] reads the list's elements from the database the application opened (see
//! [`crate::storage`]); it fails with a message when the application opened none.
//!
//! The `storage_*` and `collection_*` commands give the frontend [`crate::app_storage`]: named JSON
//! items and collections of identified items, the way every template feature saves its data.
//!
//! Exports [`PORTABLE_MARKER`], [`is_portable_in`] and the [`is_portable`] and [`list_elements`]
//! commands.

use std::path::Path;

use tauri::{AppHandle, Manager, Runtime};

use serde_json::Value;

use crate::app_storage::{AppStorage, Collection};
use crate::storage::{DatabaseState, Element};

/// The marker file the portable archive holds next to the executable.
pub const PORTABLE_MARKER: &str = ".portable";

/// Tells whether a folder holds the portable marker.
///
/// # Arguments
///
/// * `dir` - the folder of the running executable.
///
/// # Returns
///
/// `true` when `dir` has a [`PORTABLE_MARKER`] file; `false` otherwise, a folder that can't be read
/// included. It cannot fail.
///
/// # Examples
///
/// ```
/// use std::path::Path;
/// use tauri_plugin_template::commands::is_portable_in;
///
/// assert!(!is_portable_in(Path::new("/path/that/does/not/exist")));
/// ```
pub fn is_portable_in(dir: &Path) -> bool {
    let portable = dir.join(PORTABLE_MARKER).is_file();
    log::debug!("Looked for the portable marker: {portable}");
    portable
}

/// Tells whether the application runs from the portable archive.
///
/// The frontend calls it as `plugin:template|is_portable`.
///
/// # Returns
///
/// `true` for the portable form. `false` for an installed one, and when the executable's folder
/// can't be found. It cannot fail.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::commands::is_portable;
///
/// // Under `cargo test`, nothing is portable.
/// assert!(!is_portable());
/// ```
#[tauri::command]
pub fn is_portable() -> bool {
    match std::env::current_exe().map(|exe| exe.parent().map(Path::to_path_buf)) {
        Ok(Some(dir)) => is_portable_in(&dir),
        Ok(None) | Err(_) => {
            log::warn!("The executable's folder is unknown: not portable");
            false
        }
    }
}

#[cfg(test)]
mod tests {
    //! Tests of the portable marker, on temporary folders.

    use super::{is_portable_in, PORTABLE_MARKER};
    use std::fs;

    /// Makes an empty folder of its own under the system's temporary one.
    ///
    /// Takes the test's name and returns the folder; panics when it can't be created. Example:
    /// `let dir = temp_dir("example");`.
    fn temp_dir(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "tauri-plugin-template-{name}-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("temporary folder");
        dir
    }

    /// A folder with the marker is portable.
    ///
    /// Takes no argument, returns nothing and panics when the assertion fails. Example:
    /// `cargo test marker_makes_it_portable`.
    #[test]
    fn marker_makes_it_portable() {
        let dir = temp_dir("with-marker");
        fs::write(dir.join(PORTABLE_MARKER), "").expect("marker");
        assert!(is_portable_in(&dir));
        let _ = fs::remove_dir_all(&dir);
    }

    /// A folder without the marker, as an installation, is not portable; a folder named like the
    /// marker doesn't count.
    ///
    /// Takes no argument, returns nothing and panics when the assertion fails. Example:
    /// `cargo test no_marker_is_installed`.
    #[test]
    fn no_marker_is_installed() {
        let dir = temp_dir("without-marker");
        assert!(!is_portable_in(&dir));
        fs::create_dir(dir.join(PORTABLE_MARKER)).expect("folder");
        assert!(!is_portable_in(&dir));
        let _ = fs::remove_dir_all(&dir);
    }
}

/// Lists the elements of the application's database.
///
/// The frontend calls it as `plugin:template|list_elements`. The elements are the user's data:
/// they are not logged.
///
/// # Returns
///
/// Every element, in storage order.
///
/// # Errors
///
/// A message for the user when the application opened no database or it can't be read; the data is
/// never changed by a failed read.
#[tauri::command]
pub fn list_elements<R: Runtime>(app: AppHandle<R>) -> Result<Vec<Element>, String> {
    log::debug!("Listing the elements for the frontend");
    let state = app
        .try_state::<DatabaseState>()
        .ok_or_else(|| "the application opened no database".to_string())?;
    let mut database = state
        .lock()
        .map_err(|_| "the database is locked by a failure".to_string())?;
    database.list().map_err(|e| {
        log::error!("The elements could not be listed: {e}");
        e.to_string()
    })
}

/// Gets the application's [`AppStorage`], which its plugin manages.
///
/// # Errors
///
/// A message when the application didn't manage one.
fn app_storage<R: Runtime>(app: &AppHandle<R>) -> Result<tauri::State<'_, AppStorage>, String> {
    app.try_state::<AppStorage>()
        .ok_or_else(|| "the application set up no storage".to_string())
}

/// Turns a storage error into the message the frontend gets, after logging it.
fn message(error: crate::app_storage::AppStorageError) -> String {
    log::error!("The storage failed: {error}");
    error.to_string()
}

/// Loads a saved item (`plugin:template|storage_load`).
///
/// # Returns
///
/// The item's JSON, or `null` when it was never saved.
///
/// # Errors
///
/// A message when the name is invalid, the item is damaged (it is kept) or the folder is
/// unavailable. The content is the user's: it is not logged.
#[tauri::command]
pub fn storage_load<R: Runtime>(app: AppHandle<R>, name: String) -> Result<Option<Value>, String> {
    app_storage(&app)?.load(&name).map_err(message)
}

/// Saves an item, replacing the former content (`plugin:template|storage_save`).
///
/// # Errors
///
/// A message when the name is invalid or the folder is unavailable; the former content is kept.
#[tauri::command]
pub fn storage_save<R: Runtime>(
    app: AppHandle<R>,
    name: String,
    value: Value,
) -> Result<(), String> {
    app_storage(&app)?.save(&name, &value).map_err(message)
}

/// Deletes an item (`plugin:template|storage_delete`).
///
/// # Errors
///
/// A message when the name is invalid or the folder is unavailable.
#[tauri::command]
pub fn storage_delete<R: Runtime>(app: AppHandle<R>, name: String) -> Result<(), String> {
    app_storage(&app)?.delete(&name).map_err(message)
}

/// Gets a collection with its deletion records (`plugin:template|collection_get`).
///
/// # Errors
///
/// As [`storage_load`].
#[tauri::command]
pub fn collection_get<R: Runtime>(app: AppHandle<R>, name: String) -> Result<Collection, String> {
    app_storage(&app)?.collection(&name).map_err(message)
}

/// Adds or replaces an item of a collection (`plugin:template|collection_put`).
///
/// # Errors
///
/// As [`storage_save`].
#[tauri::command]
pub fn collection_put<R: Runtime>(
    app: AppHandle<R>,
    name: String,
    id: String,
    data: Value,
) -> Result<(), String> {
    app_storage(&app)?.put(&name, &id, data).map_err(message)
}

/// Removes an item of a collection (`plugin:template|collection_remove`).
///
/// # Errors
///
/// As [`storage_save`].
#[tauri::command]
pub fn collection_remove<R: Runtime>(
    app: AppHandle<R>,
    name: String,
    id: String,
) -> Result<(), String> {
    app_storage(&app)?.remove(&name, &id).map_err(message)
}
