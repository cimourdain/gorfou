//! The data folder's relocation: a pointer in the default folder says where the data lives now.
//!
//! The flow, as the Settings page drives it: the user picks a folder, [`request_move`] records the
//! wish in `move.json` (in the default folder, which never moves), and the application restarts.
//! At its start, [`resolve`] performs the move before anything is opened: it copies every file of
//! the current folder to the target, checks each copy byte for byte, then writes the pointer
//! `location.json`; a target that already holds this application's data is used as it is, without
//! copying nor overwriting anything. The former folder is kept until [`delete_previous`]. A
//! failure keeps the data where it was and is reported by [`Resolved::error`].
//!
//! Exports [`Resolved`], [`DataFolder`], [`resolve`], [`request_move`], [`delete_previous`] and
//! [`open_folder`].

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

/// The pointer to the folder in use, written in the default folder.
pub const POINTER_FILE: &str = "location.json";
/// The pending move, written in the default folder and removed once performed.
pub const MOVE_FILE: &str = "move.json";

/// The pointer's content.
#[derive(Debug, Serialize, Deserialize)]
struct Pointer {
    /// The folder in use.
    dir: PathBuf,
    /// The folder the data was moved from, kept until the user deletes it.
    #[serde(default)]
    previous: Option<PathBuf>,
}

/// The pending move's content.
#[derive(Debug, Serialize, Deserialize)]
struct Pending {
    /// The folder to move to.
    to: PathBuf,
}

/// Where the data lives at this start.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Resolved {
    /// The folder in use.
    pub dir: PathBuf,
    /// The folder the data was moved from, when it is still there.
    pub previous: Option<PathBuf>,
    /// Why a requested move failed, if it did: the data stayed where it was.
    pub error: Option<String>,
}

/// The data folder in the application's state, for the commands.
#[derive(Debug)]
pub struct DataFolder {
    /// The default folder, which holds the pointer.
    pub default: PathBuf,
    /// What [`resolve`] found, which a deletion of the former folder updates.
    pub state: Mutex<Resolved>,
}

/// The files of a data folder: its top-level files (the data has no sub-folders), the pointer and
/// the pending move excluded.
fn data_files(dir: &Path) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file())
        .filter(|p| {
            let name = p.file_name().map(|n| n.to_string_lossy().into_owned());
            !matches!(name.as_deref(), Some(POINTER_FILE | MOVE_FILE))
                && !name.as_deref().is_some_and(|n| n.ends_with(".tmp"))
        })
        .collect()
}

/// Reads a JSON file, `None` when absent or unreadable.
fn read_json<T: for<'a> Deserialize<'a>>(path: &Path) -> Option<T> {
    serde_json::from_str(&fs::read_to_string(path).ok()?).ok()
}

/// Writes a JSON file in the default folder.
fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let text = serde_json::to_string_pretty(value).map_err(|e| e.to_string())?;
    crate::app_storage::write_atomic(path, &text).map_err(|e| e.to_string())
}

/// Copies the data of one folder to another and checks every copy.
///
/// # Errors
///
/// A message naming the file when a copy fails or differs from its source; the files already
/// copied are removed.
fn copy_and_verify(from: &Path, to: &Path) -> Result<(), String> {
    fs::create_dir_all(to).map_err(|e| format!("the new folder can't be created: {e}"))?;
    let mut copied = Vec::new();
    for source in data_files(from) {
        let name = source.file_name().map(PathBuf::from).unwrap_or_default();
        let target = to.join(&name);
        let result = fs::copy(&source, &target)
            .map_err(|e| e.to_string())
            .and_then(|_| {
                let (a, b) = (fs::read(&source), fs::read(&target));
                match (a, b) {
                    (Ok(a), Ok(b)) if a == b => Ok(()),
                    _ => Err("the copy differs from the original".to_string()),
                }
            });
        copied.push(target.clone());
        if let Err(reason) = result {
            for file in copied {
                let _ = fs::remove_file(file);
            }
            return Err(format!("{}: {reason}", name.display()));
        }
    }
    Ok(())
}

/// Finds where the data lives, performing a requested move first.
///
/// # Arguments
///
/// * `default` - the default data folder, where the pointer and the pending move are kept.
///
/// # Returns
///
/// The folder to use. A move that fails or is invalid leaves it unchanged and sets
/// [`Resolved::error`].
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::relocation::resolve;
/// let default = std::env::temp_dir().join("gorfou-doc-resolve");
/// assert_eq!(resolve(&default).dir, default);
/// ```
pub fn resolve(default: &Path) -> Resolved {
    let pointer: Option<Pointer> = read_json(&default.join(POINTER_FILE));
    let mut dir = pointer
        .as_ref()
        .map_or_else(|| default.to_path_buf(), |p| p.dir.clone());
    let mut previous = pointer.and_then(|p| p.previous).filter(|p| p.is_dir());
    let mut error = None;
    if let Some(pending) = read_json::<Pending>(&default.join(MOVE_FILE)) {
        log::info!("Performing the requested move of the data folder");
        let target = pending.to;
        let result = if target == dir {
            Err("the new folder is the current one".to_string())
        } else if target.starts_with(&dir) || dir.starts_with(&target) {
            Err("the new folder can't be inside the current one, nor the reverse".to_string())
        } else if !data_files(&target).is_empty() {
            // The target already holds data: use it as it is, copy and overwrite nothing.
            log::info!("The new folder already holds data: it is used as it is");
            Ok(())
        } else {
            copy_and_verify(&dir, &target)
        };
        match result {
            Ok(()) => {
                let moved = Pointer {
                    dir: target.clone(),
                    previous: Some(dir.clone()),
                };
                match write_json(&default.join(POINTER_FILE), &moved) {
                    Ok(()) => {
                        previous = Some(dir.clone());
                        dir = target;
                    }
                    Err(reason) => {
                        error = Some(format!("the new location can't be saved: {reason}"))
                    }
                }
            }
            Err(reason) => {
                log::error!("The data folder was not moved: {reason}");
                error = Some(reason);
            }
        }
        let _ = fs::remove_file(default.join(MOVE_FILE));
    }
    Resolved {
        dir,
        previous,
        error,
    }
}

/// Records the wish to move the data to a folder, which the next start performs.
///
/// # Errors
///
/// A message when the folder isn't a usable absolute path or the wish can't be saved.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::relocation::request_move;
/// let default = std::env::temp_dir().join("gorfou-doc-request");
/// assert!(request_move(&default, std::path::Path::new("relative")).is_err());
/// ```
pub fn request_move(default: &Path, target: &Path) -> Result<(), String> {
    if !target.is_absolute() {
        return Err("choose a folder by its full path".to_string());
    }
    if target.exists() && !target.is_dir() {
        return Err("the chosen path is a file, not a folder".to_string());
    }
    log::info!("Recording the wish to move the data folder");
    write_json(
        &default.join(MOVE_FILE),
        &Pending {
            to: target.to_path_buf(),
        },
    )
}

/// Deletes the folder the data was moved from, after the user confirmed.
///
/// Only the data files are deleted, then the folder if it is left empty: a folder holding anything
/// else is kept with it.
///
/// # Errors
///
/// A message when there is no former folder or a file can't be deleted.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::relocation::{delete_previous, Resolved};
/// let mut resolved = Resolved { dir: "/a".into(), previous: None, error: None };
/// assert!(delete_previous(&std::env::temp_dir(), &mut resolved).is_err());
/// ```
pub fn delete_previous(default: &Path, resolved: &mut Resolved) -> Result<(), String> {
    let previous = resolved
        .previous
        .clone()
        .ok_or_else(|| "there is no former folder".to_string())?;
    if previous == resolved.dir {
        return Err("the former folder is the one in use".to_string());
    }
    log::info!("Deleting the former data folder");
    for file in data_files(&previous) {
        fs::remove_file(&file).map_err(|e| format!("{}: {e}", file.display()))?;
    }
    let _ = fs::remove_dir(&previous);
    resolved.previous = None;
    write_json(
        &default.join(POINTER_FILE),
        &Pointer {
            dir: resolved.dir.clone(),
            previous: None,
        },
    )
}

/// Opens a folder in the system's file manager.
///
/// # Errors
///
/// A message when the file manager can't be started.
pub fn open_folder(dir: &Path) -> Result<(), String> {
    log::info!("Opening the data folder");
    let program = if cfg!(target_os = "windows") {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    std::process::Command::new(program)
        .arg(dir)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("the folder can't be opened: {e}"))
}

#[cfg(test)]
mod tests {
    //! Tests of the relocation flow.

    use super::*;

    /// A folder of its own for a test.
    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("gorfou-reloc-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn a_move_copies_verifies_switches_and_keeps_the_old_folder() {
        let root = folder("move");
        let default = root.join("default");
        let target = root.join("target");
        fs::create_dir_all(&default).unwrap();
        fs::write(default.join("presets.json"), "{\"a\":1}").unwrap();
        request_move(&default, &target).unwrap();
        let resolved = resolve(&default);
        assert_eq!(resolved.dir, target);
        assert_eq!(resolved.previous.as_deref(), Some(default.as_path()));
        assert_eq!(
            fs::read_to_string(target.join("presets.json")).unwrap(),
            "{\"a\":1}"
        );
        assert!(
            default.join("presets.json").exists(),
            "the old folder is kept"
        );
        assert!(!default.join(MOVE_FILE).exists());
        // The next start finds the data where it was moved to.
        let mut again = resolve(&default);
        assert_eq!(again.dir, target);
        delete_previous(&default, &mut again).unwrap();
        assert!(!default.join("presets.json").exists());
        assert_eq!(resolve(&default).previous, None);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_folder_holding_data_is_used_as_it_is() {
        let root = folder("existing");
        let default = root.join("default");
        let target = root.join("target");
        fs::create_dir_all(&default).unwrap();
        fs::create_dir_all(&target).unwrap();
        fs::write(default.join("presets.json"), "current").unwrap();
        fs::write(target.join("presets.json"), "theirs").unwrap();
        request_move(&default, &target).unwrap();
        assert_eq!(resolve(&default).dir, target);
        assert_eq!(
            fs::read_to_string(target.join("presets.json")).unwrap(),
            "theirs"
        );
        assert_eq!(
            fs::read_to_string(default.join("presets.json")).unwrap(),
            "current"
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_failed_move_keeps_the_data_where_it_was() {
        let root = folder("failed");
        let default = root.join("default");
        fs::create_dir_all(&default).unwrap();
        fs::write(default.join("presets.json"), "x").unwrap();
        // A file where the folder should be: it can't be created.
        let blocker = root.join("blocker");
        fs::write(&blocker, "file").unwrap();
        write_json(
            &default.join(MOVE_FILE),
            &Pending {
                to: blocker.join("inside"),
            },
        )
        .unwrap();
        let resolved = resolve(&default);
        assert_eq!(resolved.dir, default);
        assert!(resolved.error.is_some());
        assert!(!default.join(MOVE_FILE).exists() && !default.join(POINTER_FILE).exists());
        assert!(request_move(&default, Path::new("relative")).is_err());
        assert!(request_move(&default, &blocker).is_err());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_folder_inside_the_current_one_is_refused() {
        let root = folder("inside");
        let default = root.join("default");
        fs::create_dir_all(&default).unwrap();
        request_move(&default, &default.join("sub")).unwrap();
        assert!(resolve(&default).error.is_some());
        let _ = fs::remove_dir_all(&root);
    }
}
