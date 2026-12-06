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
//! The `elements_export` and `elements_import` commands read and replace the whole database, `collection_replace` a
//! whole collection, and `file_read_text` and `file_write_text` read and write a text file the user chose
//! with a dialog: what the Settings' import and export are made of.
//!
//! Exports [`PORTABLE_MARKER`], [`is_portable_in`] and the [`is_portable`] and [`list_elements`]
//! commands.

use std::path::Path;

use tauri::{AppHandle, Manager, Runtime};

use serde_json::Value;

use crate::app_storage::{AppStorage, Collection};
use crate::storage::{DatabaseState, Element, Snapshot};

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

/// What decides whether the running application can replace itself.
#[derive(Debug, Clone, Default)]
pub struct InstallEnvironment {
    /// A phone or a tablet: it has no self-update.
    pub mobile: bool,
    /// A development build, such as one run from the source.
    pub debug_build: bool,
    /// The Windows portable archive, updated by hand.
    pub portable: bool,
    /// The operating system, as `std::env::consts::OS` names it.
    pub os: String,
    /// The AppImage file the application runs from (Linux), when it runs from one.
    pub appimage: Option<std::path::PathBuf>,
    /// The executable's path.
    pub executable: Option<std::path::PathBuf>,
}

/// Tells whether a folder can be written, by creating and removing a file in it.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::commands::folder_is_writable;
/// assert!(folder_is_writable(&std::env::temp_dir()));
/// assert!(!folder_is_writable(std::path::Path::new("/path/that/does/not/exist")));
/// ```
pub fn folder_is_writable(dir: &Path) -> bool {
    let probe = dir.join(format!(".write-test-{}", std::process::id()));
    let writable = std::fs::File::create(&probe).is_ok();
    let _ = std::fs::remove_file(&probe);
    writable
}

/// Decides whether the application can download an update and replace itself: not on a phone, not
/// from a development build, not from the portable archive, and where the platform lets it:
/// Windows installs through its installer, a Linux AppImage needs its own folder writable, a macOS
/// `.app` needs the folder holding it writable.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::commands::{can_self_install, InstallEnvironment};
/// let environment = InstallEnvironment { os: "windows".into(), ..Default::default() };
/// assert!(can_self_install(&environment));
/// assert!(!can_self_install(&InstallEnvironment { portable: true, ..environment }));
/// ```
pub fn can_self_install(environment: &InstallEnvironment) -> bool {
    if environment.mobile || environment.debug_build || environment.portable {
        return false;
    }
    match environment.os.as_str() {
        "windows" => true,
        "linux" => environment
            .appimage
            .as_deref()
            .and_then(Path::parent)
            .is_some_and(folder_is_writable),
        "macos" => environment
            .executable
            .as_deref()
            .and_then(|exe| {
                exe.ancestors()
                    .find(|p| p.extension().is_some_and(|e| e == "app"))
            })
            .and_then(Path::parent)
            .is_some_and(folder_is_writable),
        _ => false,
    }
}

/// Tells whether the application can update itself (`plugin:template|updates_can_install`): the
/// About page then offers "Update and restart", otherwise "See the release".
///
/// # Returns
///
/// `true` when it can. It cannot fail.
#[tauri::command]
pub fn updates_can_install() -> bool {
    let environment = InstallEnvironment {
        mobile: cfg!(mobile),
        debug_build: cfg!(debug_assertions),
        portable: is_portable(),
        os: std::env::consts::OS.to_string(),
        appimage: std::env::var_os("APPIMAGE").map(std::path::PathBuf::from),
        executable: std::env::current_exe().ok(),
    };
    let can = can_self_install(&environment);
    log::debug!("Can the application update itself: {can}");
    can
}

#[cfg(test)]
mod tests {
    //! Tests of the portable marker, on temporary folders, and of the self-update decision.

    use super::{can_self_install, InstallEnvironment};

    #[test]
    fn self_update_depends_on_the_platform_and_the_form() {
        let base = InstallEnvironment {
            os: "windows".into(),
            ..Default::default()
        };
        assert!(can_self_install(&base));
        for blocked in [
            InstallEnvironment {
                mobile: true,
                ..base.clone()
            },
            InstallEnvironment {
                debug_build: true,
                ..base.clone()
            },
            InstallEnvironment {
                portable: true,
                ..base.clone()
            },
            InstallEnvironment {
                os: "android".into(),
                ..Default::default()
            },
        ] {
            assert!(!can_self_install(&blocked));
        }
        let dir = std::env::temp_dir().join(format!("gorfou-appimage-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let linux = InstallEnvironment {
            os: "linux".into(),
            appimage: Some(dir.join("app.AppImage")),
            ..Default::default()
        };
        assert!(can_self_install(&linux));
        assert!(!can_self_install(&InstallEnvironment {
            appimage: None,
            ..linux.clone()
        }));
        let mac = InstallEnvironment {
            os: "macos".into(),
            executable: Some(dir.join("My.app/Contents/MacOS/my")),
            ..Default::default()
        };
        assert!(can_self_install(&mac));
        assert!(!can_self_install(&InstallEnvironment {
            executable: Some("/nonexistent/My.app/Contents/MacOS/my".into()),
            ..mac
        }));
        let _ = std::fs::remove_dir_all(&dir);
    }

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

/// The largest file `file_read_text` reads, in bytes: an export is a few megabytes at most.
const MAX_FILE_BYTES: u64 = 64 * 1024 * 1024;

/// Replaces a whole collection (`plugin:template|collection_replace`), keeping the identifiers and
/// modification dates it holds.
///
/// # Errors
///
/// As [`storage_save`]; the former collection is kept.
#[tauri::command]
pub fn collection_replace<R: Runtime>(
    app: AppHandle<R>,
    name: String,
    collection: Collection,
) -> Result<(), String> {
    app_storage(&app)?
        .replace_collection(&name, &collection)
        .map_err(message)
}

/// Reads everything the application's database holds (`plugin:template|elements_export`), the
/// elements and the deletion records.
///
/// # Errors
///
/// A message when the application opened no database or it can't be read. The data is the user's: it
/// is not logged.
#[tauri::command]
pub fn elements_export<R: Runtime>(app: AppHandle<R>) -> Result<Snapshot, String> {
    log::debug!("Exporting the elements");
    let state = app
        .try_state::<DatabaseState>()
        .ok_or_else(|| "the application opened no database".to_string())?;
    let mut database = state
        .lock()
        .map_err(|_| "the database is locked by a failure".to_string())?;
    database.snapshot().map_err(|e| {
        log::error!("The elements could not be read: {e}");
        e.to_string()
    })
}

/// Replaces everything the database holds with a snapshot (`plugin:template|elements_import`),
/// after checking it against the application's structure.
///
/// # Arguments
///
/// * `snapshot` - the elements and deletion records to hold from now on.
/// * `dry_run` - only check them: nothing changes.
///
/// # Errors
///
/// A message naming the problem when an element doesn't match the structure, one is repeated, or
/// the database can't be written; the database keeps its former content.
#[tauri::command]
pub fn elements_import<R: Runtime>(
    app: AppHandle<R>,
    snapshot: Snapshot,
    dry_run: bool,
) -> Result<(), String> {
    log::debug!("Importing the elements (dry run: {dry_run})");
    let state = app
        .try_state::<DatabaseState>()
        .ok_or_else(|| "the application opened no database".to_string())?;
    let mut database = state
        .lock()
        .map_err(|_| "the database is locked by a failure".to_string())?;
    database.replace_all(snapshot, dry_run).map_err(|e| {
        log::error!("The elements could not be imported: {e}");
        e.to_string()
    })
}

/// Writes a text file the user chose with a save dialog (`plugin:template|file_write_text`).
///
/// # Arguments
///
/// * `path` - the file to write; it is replaced when it exists.
/// * `contents` - the text. It is the user's data: it is not logged.
///
/// # Errors
///
/// A message when the file can't be written.
#[tauri::command]
pub fn file_write_text(path: String, contents: String) -> Result<(), String> {
    log::info!("Writing an export file");
    std::fs::write(&path, contents).map_err(|e| {
        log::error!("The file could not be written: {e}");
        format!("the file could not be written: {e}")
    })
}

/// Reads a text file the user chose with an open dialog (`plugin:template|file_read_text`).
///
/// # Errors
///
/// A message when the file can't be read, isn't text, or is larger than 64 MiB.
#[tauri::command]
pub fn file_read_text(path: String) -> Result<String, String> {
    log::info!("Reading an import file");
    let size = std::fs::metadata(&path)
        .map_err(|e| format!("the file could not be read: {e}"))?
        .len();
    if size > MAX_FILE_BYTES {
        return Err("the file is too large to be an export".to_string());
    }
    std::fs::read_to_string(&path).map_err(|e| {
        log::error!("The file could not be read: {e}");
        format!("the file could not be read: {e}")
    })
}

#[cfg(test)]
mod file_tests {
    //! Tests of the file commands of the import and export.

    use super::*;

    /// `cargo test file_commands_round_trip_a_text`.
    #[test]
    fn file_commands_round_trip_a_text() {
        let path = std::env::temp_dir().join(format!("gorfou-file-{}.json", std::process::id()));
        let path_text = path.display().to_string();
        file_write_text(path_text.clone(), "{\"a\":1}".to_string()).expect("writes");
        assert_eq!(
            file_read_text(path_text.clone()).expect("reads"),
            "{\"a\":1}"
        );
        let _ = std::fs::remove_file(&path);
        assert!(file_read_text(path_text).is_err());
    }
}

/// Gets the protection the application's storage shares.
///
/// # Errors
///
/// A message when the application set up no storage.
fn security_of<R: Runtime>(
    app: &AppHandle<R>,
) -> Result<std::sync::Arc<crate::security::Security>, String> {
    Ok(app_storage(app)?.security())
}

/// The shortest password accepted.
const MIN_PASSWORD: usize = 8;

/// Checks a new password's length.
///
/// # Errors
///
/// A message for the user when it has fewer than 8 characters.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::commands::check_new_password;
/// assert!(check_new_password("short").is_err());
/// assert!(check_new_password("long enough").is_ok());
/// ```
pub fn check_new_password(password: &str) -> Result<(), String> {
    if password.chars().count() < MIN_PASSWORD {
        return Err(format!(
            "the password needs at least {MIN_PASSWORD} characters"
        ));
    }
    Ok(())
}

/// Rewrites every persisted item and the database as the protection now asks.
///
/// # Errors
///
/// A message when an item or the database can't be rewritten.
fn rewrite_everything<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    app_storage(app)?.rewrite_all().map_err(message)?;
    if let Some(state) = app.try_state::<DatabaseState>() {
        let mut database = state
            .lock()
            .map_err(|_| "the database is locked by a failure".to_string())?;
        database.rewrite().map_err(|e| {
            log::error!("The database could not be rewritten: {e}");
            e.to_string()
        })?;
    }
    Ok(())
}

/// Says whether a password is set and the data unlocked (`plugin:template|security_status`).
///
/// # Errors
///
/// A message when the application set up no storage.
#[tauri::command]
pub fn security_status<R: Runtime>(app: AppHandle<R>) -> Result<crate::security::Status, String> {
    Ok(security_of(&app)?.status())
}

/// Sets the password and encrypts everything persisted (`plugin:template|security_set_password`).
/// The password is never logged.
///
/// # Errors
///
/// A message when the password is too short or already set, or when the data can't be rewritten:
/// the data stays readable (the marker is written first), and setting the password again is refused,
/// so unlocking completes it.
#[tauri::command]
pub async fn security_set_password<R: Runtime>(
    app: AppHandle<R>,
    password: String,
) -> Result<(), String> {
    log::info!("The user asked to set a password");
    check_new_password(&password)?;
    security_of(&app)?
        .enable(&password)
        .map_err(|e| e.to_string())?;
    rewrite_everything(&app)
}

/// Changes the password (`plugin:template|security_change_password`): only the sealed key is
/// rewritten, so the data is untouched.
///
/// # Errors
///
/// A message when the current password is wrong or the new one too short; nothing changes.
#[tauri::command]
pub async fn security_change_password<R: Runtime>(
    app: AppHandle<R>,
    current: String,
    new: String,
) -> Result<(), String> {
    log::info!("The user asked to change the password");
    check_new_password(&new)?;
    security_of(&app)?
        .change(&current, &new)
        .map_err(|e| e.to_string())
}

/// Removes the password and decrypts everything (`plugin:template|security_remove_password`).
///
/// # Errors
///
/// A message when the password is wrong (nothing changes) or the data can't be rewritten (the
/// password stays set, and the data stays readable).
#[tauri::command]
pub async fn security_remove_password<R: Runtime>(
    app: AppHandle<R>,
    current: String,
) -> Result<(), String> {
    log::info!("The user asked to remove the password");
    let security = security_of(&app)?;
    security
        .begin_disable(&current)
        .map_err(|e| e.to_string())?;
    if let Err(error) = rewrite_everything(&app) {
        security.abort_disable();
        return Err(error);
    }
    security.finish_disable().map_err(|e| e.to_string())
}

/// Unlocks the data with the password (`plugin:template|security_unlock`).
///
/// # Errors
///
/// "wrong password" when it is not the right one; the user can try again.
#[tauri::command]
pub async fn security_unlock<R: Runtime>(
    app: AppHandle<R>,
    password: String,
) -> Result<(), String> {
    log::info!("The user tried to unlock the data");
    security_of(&app)?
        .unlock(&password)
        .map_err(|e| e.to_string())?;
    // Completes an interrupted encryption: items still in clear are sealed.
    if let Err(error) = rewrite_everything(&app) {
        log::warn!("The data could not be fully re-encrypted: {error}");
    }
    Ok(())
}

/// Seals a text with a password of its own, for an export (`plugin:template|text_seal`).
///
/// # Errors
///
/// A message when the password is empty.
#[tauri::command]
pub async fn text_seal(text: String, password: String) -> Result<String, String> {
    log::info!("Protecting a file with a password");
    crate::security::seal_with_password(&text, &password, crate::security::Cost::default())
        .map_err(|e| e.to_string())
}

/// Says whether a text was sealed by [`text_seal`] (`plugin:template|text_is_sealed`).
#[tauri::command]
pub fn text_is_sealed(text: String) -> bool {
    crate::security::is_password_sealed(&text)
}

/// Opens a text [`text_seal`] made (`plugin:template|text_open`).
///
/// # Errors
///
/// "wrong password", or a message saying the file is damaged or altered.
#[tauri::command]
pub async fn text_open(text: String, password: String) -> Result<String, String> {
    log::info!("Opening a protected file");
    crate::security::open_with_password(&text, &password).map_err(|e| e.to_string())
}

/// What the General settings show about the data folder.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DataFolderInfo {
    /// The folder in use.
    pub path: String,
    /// The former folder, kept after a move until the user deletes it.
    pub previous: Option<String>,
    /// Why the last requested move failed, shown once.
    pub error: Option<String>,
}

/// Gets the data folder the application's plugin manages.
///
/// # Errors
///
/// A message when the application managed none.
fn data_folder_state<R: Runtime>(
    app: &AppHandle<R>,
) -> Result<tauri::State<'_, crate::relocation::DataFolder>, String> {
    app.try_state::<crate::relocation::DataFolder>()
        .ok_or_else(|| "the application set up no data folder".to_string())
}

/// Gives the data folder in use (`plugin:template|data_folder`); a failed move's reason is given
/// once.
///
/// # Errors
///
/// A message when the application set up no data folder.
#[tauri::command]
pub fn data_folder<R: Runtime>(app: AppHandle<R>) -> Result<DataFolderInfo, String> {
    let folder = data_folder_state(&app)?;
    let mut state = folder
        .state
        .lock()
        .map_err(|_| "the data folder is locked by a failure".to_string())?;
    Ok(DataFolderInfo {
        path: state.dir.display().to_string(),
        previous: state.previous.as_ref().map(|p| p.display().to_string()),
        error: state.error.take(),
    })
}

/// Records the wish to move the data to a folder (`plugin:template|data_folder_request_move`);
/// [`app_restart`] then performs it.
///
/// # Errors
///
/// A message when the folder is not usable or the wish can't be saved.
#[tauri::command]
pub fn data_folder_request_move<R: Runtime>(app: AppHandle<R>, path: String) -> Result<(), String> {
    let folder = data_folder_state(&app)?;
    crate::relocation::request_move(&folder.default, std::path::Path::new(&path))
}

/// Deletes the former folder after a move (`plugin:template|data_folder_delete_previous`).
///
/// # Errors
///
/// A message when there is none or it can't be deleted.
#[tauri::command]
pub fn data_folder_delete_previous<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    let folder = data_folder_state(&app)?;
    let mut state = folder
        .state
        .lock()
        .map_err(|_| "the data folder is locked by a failure".to_string())?;
    crate::relocation::delete_previous(&folder.default, &mut state)
}

/// Opens the data folder in the file manager (`plugin:template|data_folder_open`).
///
/// # Errors
///
/// A message when it can't be opened.
#[tauri::command]
pub fn data_folder_open<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    let folder = data_folder_state(&app)?;
    let dir = folder
        .state
        .lock()
        .map_err(|_| "the data folder is locked by a failure".to_string())?
        .dir
        .clone();
    crate::relocation::open_folder(&dir)
}

/// Restarts the application (`plugin:template|app_restart`), for a move to take place.
#[tauri::command]
pub fn app_restart<R: Runtime>(app: AppHandle<R>) {
    // A move of the data waits for the running task to finish.
    if let Some(runner) = app.try_state::<crate::task_runner::TaskRunner>() {
        if !runner.0.wait_idle(std::time::Duration::from_secs(120)) {
            log::warn!("A background task is still running: restarting anyway");
        }
    }
    log::info!("Restarting the application");
    app.restart();
}

/// Gets the task runner the application's plugin manages.
///
/// # Errors
///
/// A message when the application started none.
fn runner_of<R: Runtime>(
    app: &AppHandle<R>,
) -> Result<std::sync::Arc<crate::task_runner::Core>, String> {
    app.try_state::<crate::task_runner::TaskRunner>()
        .map(|r| std::sync::Arc::clone(&r.0))
        .ok_or_else(|| "the application started no task runner".to_string())
}

/// Gives everything the tasks pages show (`plugin:template|tasks_state`): the tasks, the run in
/// progress, the queue, the history and the schedules.
///
/// # Errors
///
/// A message when the application started no task runner.
#[tauri::command]
pub fn tasks_state<R: Runtime>(app: AppHandle<R>) -> Result<crate::task_runner::Snapshot, String> {
    let core = runner_of(&app)?;
    core.ensure_loaded();
    Ok(core.snapshot())
}

/// Requests a run of a task (`plugin:template|task_run`): it starts at once, or waits for the
/// running one.
///
/// # Errors
///
/// A message when the task is unknown or the data is locked.
#[tauri::command]
pub fn task_run<R: Runtime>(app: AppHandle<R>, task: String) -> Result<(), String> {
    runner_of(&app)?.request_run(&task, "manual")
}

/// Adds or replaces a schedule (`plugin:template|task_schedule_put`).
///
/// # Arguments
///
/// * `id` - the schedule to replace, none to add one.
/// * `task` - the task's key.
/// * `frequency` - once at a date, or every N minutes, hours, days or weeks.
///
/// # Errors
///
/// A message when the task is unknown or the frequency invalid.
#[tauri::command]
pub fn task_schedule_put<R: Runtime>(
    app: AppHandle<R>,
    id: Option<String>,
    task: String,
    frequency: crate::task_runner::Frequency,
) -> Result<(), String> {
    runner_of(&app)?.put_schedule(id, &task, frequency, now_millis())
}

/// Removes a schedule (`plugin:template|task_schedule_remove`).
///
/// # Errors
///
/// A message when the data can't be written.
#[tauri::command]
pub fn task_schedule_remove<R: Runtime>(app: AppHandle<R>, id: String) -> Result<(), String> {
    runner_of(&app)?.remove_schedule(&id)
}

/// Sets how many days the history is kept (`plugin:template|tasks_retention_set`).
///
/// # Errors
///
/// A message when the number is not from 1 to 365.
#[tauri::command]
pub fn tasks_retention_set<R: Runtime>(app: AppHandle<R>, days: u32) -> Result<(), String> {
    runner_of(&app)?.set_retention(days)
}

/// Purges the history now (`plugin:template|tasks_purge`).
///
/// # Errors
///
/// A message when the data can't be written.
#[tauri::command]
pub fn tasks_purge<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    runner_of(&app)?.purge_all()
}

/// The current time in milliseconds since the Unix epoch.
fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

/// Searches the stored logs (`plugin:template|search_logs`).
///
/// # Arguments
///
/// * `pattern` - a case-insensitive regular expression on the message; none: every entry.
/// * `from`, `to` - the range, in milliseconds since the Unix epoch, both included.
///
/// # Returns
///
/// The matching entries, newest first.
///
/// # Errors
///
/// A message when the expression is invalid.
#[tauri::command]
pub fn search_logs(
    pattern: Option<String>,
    from: i64,
    to: i64,
) -> Result<Vec<crate::log_store::LogEntry>, String> {
    crate::log_store::global().search(pattern.as_deref(), from, to)
}

/// Clears stored logs (`plugin:template|clear_logs`): all, or the ones before a date.
///
/// # Returns
///
/// How many entries were removed.
#[tauri::command]
pub fn clear_logs(mode: crate::log_store::ClearMode) -> usize {
    log::info!("The user cleared the logs");
    crate::log_store::global().clear(mode)
}

/// Gives what the Sync page shows (`plugin:template|sync_state`).
///
/// # Errors
///
/// A message when the application offers no sync or the settings can't be read.
#[tauri::command]
pub fn sync_state() -> Result<crate::sync::service::Status, String> {
    crate::sync::service::global()?.status()
}

/// Saves the sync settings (`plugin:template|sync_settings_set`); the host keys the user confirmed
/// are kept as they are.
///
/// # Errors
///
/// A message when the destination is not offered or the data can't be written.
#[tauri::command]
pub fn sync_settings_set(settings: crate::sync::settings::SyncSettings) -> Result<(), String> {
    crate::sync::service::global()?.set_settings(settings)
}

/// Sets or forgets the sync secrets (`plugin:template|sync_secrets_set`): a field left out is kept, an
/// empty one is forgotten. No command gives a secret back.
///
/// # Errors
///
/// A message when the file's password is too short or the data can't be written.
#[tauri::command]
pub fn sync_secrets_set(
    password: Option<String>,
    key_passphrase: Option<String>,
    file_password: Option<String>,
) -> Result<(), String> {
    crate::sync::service::global()?.set_secrets(password, key_passphrase, file_password)
}

/// Tests the connection to the destination (`plugin:template|sync_test`).
///
/// # Errors
///
/// A message when the settings can't be read; a failed connection is the result's message.
#[tauri::command]
pub async fn sync_test() -> Result<crate::sync::service::TestResult, String> {
    let service = crate::sync::service::global()?;
    tauri::async_runtime::spawn_blocking(move || service.test())
        .await
        .map_err(|e| e.to_string())?
}

/// Confirms the host key of the SFTP server (`plugin:template|sync_trust_host`).
///
/// # Errors
///
/// A message when the data can't be written.
#[tauri::command]
pub fn sync_trust_host(fingerprint: String) -> Result<(), String> {
    crate::sync::service::global()?.trust_host(&fingerprint)
}

/// Syncs now (`plugin:template|sync_now`).
///
/// # Errors
///
/// The reason the sync failed; nothing is changed on either side then.
#[tauri::command]
pub async fn sync_now() -> Result<crate::sync::Outcome, String> {
    let service = crate::sync::service::global()?;
    tauri::async_runtime::spawn_blocking(move || service.run_now())
        .await
        .map_err(|e| e.to_string())?
}

/// Restores a version a merge set aside (`plugin:template|sync_restore`).
///
/// # Errors
///
/// A message when it is no longer there or can't be written.
#[tauri::command]
pub fn sync_restore(index: usize) -> Result<(), String> {
    crate::sync::service::global()?.restore(index)
}

/// Forgets a version a merge set aside (`plugin:template|sync_discard`).
///
/// # Errors
///
/// A message when it is no longer there or the list can't be written.
#[tauri::command]
pub fn sync_discard(index: usize) -> Result<(), String> {
    crate::sync::service::global()?.discard(index)
}

/// Starts the Google sign-in (`plugin:template|sync_google_sign_in`).
///
/// # Returns
///
/// The address to open in the browser; the access is saved when the user finishes there, and the
/// window learns it through the sync event.
///
/// # Errors
///
/// A message when no Google client is configured or the build has no Google Drive destination.
#[tauri::command]
pub fn sync_google_sign_in() -> Result<String, String> {
    #[cfg(feature = "drive")]
    {
        crate::sync::service::global()?.google_sign_in()
    }
    #[cfg(not(feature = "drive"))]
    {
        Err("this build has no Google Drive destination".to_string())
    }
}

/// Forgets the Google access (`plugin:template|sync_google_sign_out`).
///
/// # Errors
///
/// A message when the data can't be written.
#[tauri::command]
pub fn sync_google_sign_out() -> Result<(), String> {
    crate::sync::service::global()?.google_sign_out()
}
