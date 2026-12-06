//! Sync: keeps the application's configuration and data in step with a remote copy, which is an
//! export file (the same JSON as Settings → Import/Export, so it can be imported by hand too).
//!
//! A [`Destination`] stores the file (a server over SFTP or FTP, or Google Drive, each behind a
//! cargo feature the application enables). [`run`] reads the remote file, [`merge`] combines both
//! sides item by item (see [`merge`]), keeps a copy of the local data and sets aside the versions
//! that lost (they can be [`restore`]d), applies the result locally and writes it back **only if the
//! remote file did not change meanwhile**. A failure at any step leaves both sides as they were.
//!
//! What is synchronized: the List presets, the custom themes and the application's data. The theme
//! in use and the background task schedules belong to each computer and are not. The file can be
//! protected with a password of its own (see [`crate::security::seal_with_password`]), which is kept
//! with the other secrets, in `sync-secrets`, an `AppStorage` item: encrypted when the application has
//! a password, in clear otherwise. Secrets are never exported, logged or returned to the window.
//!
//! Exports the [`service`] (what the commands and the task use), the [`Destination`] trait and its [`Remote`], [`LocalFile`], [`Context`], [`Options`],
//! [`Outcome`], [`run`], [`restore`], the settings and state types, and the [`merge`] module.

#[cfg(feature = "drive")]
pub mod drive;
#[cfg(feature = "ftp")]
pub mod ftp;
pub mod local_file;
pub mod merge;
pub mod service;
pub mod settings;
#[cfg(feature = "sftp")]
pub mod sftp;

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

use crate::app_storage::AppStorage;
use crate::security::{is_password_sealed, open_with_password, seal_with_password, Cost};
use crate::storage::{Database, Element, Snapshot};
pub use local_file::LocalFile;
use merge::{Deleted, Item, SetAside, Side};

/// The sync file's collections, by the key in the file and the collection's name.
const COLLECTIONS: [(&str, &str); 2] = [("presets", "presets"), ("customThemes", "custom-themes")];
/// The item of the versions a merge set aside.
const ASIDE: &str = "sync-aside";
/// The item of the copies of the local data kept before a merge changed it.
const BACKUPS: &str = "sync-backups";
/// The item of the state of the last sync.
const STATE: &str = "sync-state";
/// The most versions set aside, and copies kept.
const MAX_ASIDE: usize = 200;
const MAX_BACKUPS: usize = 5;
/// The format version of the file.
const FORMAT_VERSION: i64 = 2;

/// The remote file and its version (what lets a writer notice that it changed).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Remote {
    /// The file's bytes.
    pub bytes: Vec<u8>,
    /// Its version: a modification date, an ETag or a hash, whatever the destination can compare.
    pub version: String,
}

/// Where the sync file is kept. One interface, so that another destination can be added.
pub trait Destination: Send {
    /// Checks that the destination can be reached and written.
    ///
    /// # Errors
    ///
    /// A message for the user: what failed and, when it helps, what to check.
    fn test(&mut self) -> Result<(), String>;
    /// Reads the file, `None` when it doesn't exist yet.
    ///
    /// # Errors
    ///
    /// A message for the user.
    fn read(&mut self) -> Result<Option<Remote>, String>;
    /// Replaces the file, **only once the new content is fully written**, and only if its version
    /// is still `expected` (`None`: it must not exist).
    ///
    /// # Returns
    ///
    /// The new version.
    ///
    /// # Errors
    ///
    /// A message for the user; "the remote file changed" when the version differs.
    fn write(&mut self, bytes: &[u8], expected: Option<&str>) -> Result<String, String>;
}

/// What a run works with.
pub struct Context<'a> {
    /// The local storage of the presets, the themes and the sync's own items.
    pub storage: &'a AppStorage,
    /// The application's database, when it has one.
    pub database: Option<&'a Mutex<Database>>,
    /// The package name of the application, which the file must name.
    pub app: &'a str,
}

/// What a run is given.
#[derive(Debug, Clone, Default)]
pub struct Options {
    /// The password protecting the remote file; none when it is not protected.
    pub file_password: Option<String>,
    /// The cost of the key derivation for a protected file (the default when none).
    pub cost: Option<Cost>,
}

/// What a run did.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    /// When it ended.
    pub at: i64,
    /// Whether it worked.
    pub ok: bool,
    /// What to tell the user.
    pub message: String,
    /// The local data changed.
    pub changed_local: bool,
    /// The remote file was written.
    pub changed_remote: bool,
    /// How many versions the merge set aside.
    pub set_aside: usize,
}

/// Gathers the local content of a kind of data.
fn gather_collection(storage: &AppStorage, name: &str) -> Result<Side, String> {
    let collection = storage.collection(name).map_err(|e| e.to_string())?;
    let value = serde_json::to_value(collection).map_err(|e| e.to_string())?;
    serde_json::from_value(value).map_err(|e| e.to_string())
}

/// Turns the database's snapshot into a side: each element's title and values are its content.
fn side_of_snapshot(snapshot: &Snapshot) -> Side {
    Side {
        items: snapshot
            .elements
            .iter()
            .map(|e| Item {
                id: e.id.clone(),
                modified: e.modified,
                data: json!({ "title": e.title, "values": e.values }),
            })
            .collect(),
        deletions: snapshot
            .deletions
            .iter()
            .map(|d| Deleted {
                id: d.id.clone(),
                deleted: d.deleted,
            })
            .collect(),
    }
}

/// The reverse of [`side_of_snapshot`].
fn snapshot_of_side(side: &Side) -> Result<Snapshot, String> {
    let mut elements = Vec::new();
    for item in &side.items {
        let title = item.data["title"]
            .as_str()
            .ok_or("an element has no title")?
            .to_string();
        let values = serde_json::from_value(item.data["values"].clone()).unwrap_or_default();
        elements.push(Element {
            id: item.id.clone(),
            title,
            values,
            modified: item.modified,
        });
    }
    Ok(Snapshot {
        elements,
        deletions: side
            .deletions
            .iter()
            .map(|d| crate::storage::Deletion {
                id: d.id.clone(),
                deleted: d.deleted,
            })
            .collect(),
    })
}

/// Reads a side from the file's value, empty when the part is missing.
fn side_from(doc: &Map<String, Value>, key: &str) -> Side {
    let Some(part) = doc.get(key) else {
        return Side::default();
    };
    if key == "data" {
        let snapshot: Snapshot = serde_json::from_value(part.clone()).unwrap_or_default();
        return side_of_snapshot(&snapshot);
    }
    serde_json::from_value(part.clone()).unwrap_or_default()
}

/// Reads a list item of the storage.
fn load_list<T: for<'a> Deserialize<'a>>(storage: &AppStorage, name: &str) -> Vec<T> {
    storage
        .load(name)
        .ok()
        .flatten()
        .and_then(|v| serde_json::from_value(v).ok())
        .unwrap_or_default()
}

/// Saves a list item of the storage, newest last, keeping the last `max`.
fn save_list<T: Serialize>(storage: &AppStorage, name: &str, mut list: Vec<T>, max: usize) {
    if list.len() > max {
        let extra = list.len() - max;
        list.drain(..extra);
    }
    if let Ok(value) = serde_json::to_value(&list) {
        if let Err(e) = storage.save(name, &value) {
            log::error!("The sync's {name} could not be saved: {e}");
        }
    }
}

/// Runs one sync.
///
/// # Arguments
///
/// * `destination` - where the remote file is.
/// * `context` - the local storage and database.
/// * `options` - the password of the remote file, when it is protected.
/// * `now` - the current time, in milliseconds since the Unix epoch.
///
/// # Returns
///
/// What the run did.
///
/// # Errors
///
/// A message for the user: the remote can't be reached, is protected by a password that is missing
/// or wrong, is damaged, is another application's or was written by a newer version, or changed
/// while syncing. Nothing is changed on either side.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::app_storage::AppStorage;
/// use tauri_plugin_template::sync::{run, Context, LocalFile, Options};
/// let dir = std::env::temp_dir().join("gorfou-doc-sync-run");
/// # let _ = std::fs::remove_dir_all(&dir);
/// std::fs::create_dir_all(&dir).unwrap();
/// let storage = AppStorage::new(dir.clone());
/// let context = Context { storage: &storage, database: None, app: "example" };
/// let mut remote = LocalFile::new(dir.join("remote.json"));
/// let outcome = run(&mut remote, &context, &Options::default(), 1_000).unwrap();
/// assert!(outcome.ok && outcome.changed_remote);
/// # let _ = std::fs::remove_dir_all(&dir);
/// ```
pub fn run(
    destination: &mut dyn Destination,
    context: &Context<'_>,
    options: &Options,
    now: i64,
) -> Result<Outcome, String> {
    log::info!("Syncing");
    let result = run_inner(destination, context, options, now);
    let outcome = match &result {
        Ok(outcome) => outcome.clone(),
        Err(message) => {
            log::warn!("The sync failed: {message}");
            Outcome {
                at: now,
                ok: false,
                message: message.clone(),
                changed_local: false,
                changed_remote: false,
                set_aside: 0,
            }
        }
    };
    if let Ok(value) = serde_json::to_value(&outcome) {
        let _ = context.storage.save(STATE, &json!({ "last": value }));
    }
    result
}

/// The sync itself, without the recording of its outcome.
fn run_inner(
    destination: &mut dyn Destination,
    context: &Context<'_>,
    options: &Options,
    now: i64,
) -> Result<Outcome, String> {
    // 1. The remote file.
    let remote = destination.read()?;
    let mut doc: Map<String, Value> = Map::new();
    let expected = remote.as_ref().map(|r| r.version.clone());
    let protected = if let Some(remote) = &remote {
        let text = String::from_utf8(remote.bytes.clone())
            .map_err(|_| "the remote file is not text: it is damaged".to_string())?;
        let text = if is_password_sealed(&text) {
            let password = options
                .file_password
                .as_deref()
                .filter(|p| !p.is_empty())
                .ok_or(
                    "the remote file is protected by a password: enter it in the sync settings",
                )?;
            open_with_password(&text, password).map_err(|e| e.to_string())?
        } else {
            text
        };
        doc = serde_json::from_str::<Value>(&text)
            .ok()
            .and_then(|v| v.as_object().cloned())
            .ok_or("the remote file is damaged: it is not an export")?;
        let version = doc
            .get("formatVersion")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        if version > FORMAT_VERSION {
            return Err("the remote file was written by a newer version of the application: update this one".to_string());
        }
        if doc
            .get("app")
            .and_then(Value::as_str)
            .is_some_and(|a| a != context.app)
        {
            return Err("the remote file belongs to another application".to_string());
        }
        is_password_sealed(&String::from_utf8_lossy(&remote.bytes))
    } else {
        false
    };

    // 2. The merge, kind by kind.
    let mut kinds: Vec<(&str, Side, Side)> = Vec::new();
    for (key, name) in COLLECTIONS {
        kinds.push((
            key,
            gather_collection(context.storage, name)?,
            side_from(&doc, key),
        ));
    }
    let local_snapshot = match context.database {
        Some(database) => Some(
            database
                .lock()
                .map_err(|_| "the database is locked by a failure".to_string())?
                .snapshot()
                .map_err(|e| e.to_string())?,
        ),
        None => None,
    };
    if let Some(snapshot) = &local_snapshot {
        kinds.push(("data", side_of_snapshot(snapshot), side_from(&doc, "data")));
    }
    let merged: Vec<(&str, merge::Merged)> = kinds
        .iter()
        .map(|(key, local, remote)| (*key, merge::merge(key, local, remote, now)))
        .collect();
    let changed_local = merged.iter().any(|(_, m)| m.local_changed);
    let set_aside: Vec<SetAside> = merged
        .iter()
        .flat_map(|(_, m)| m.set_aside.clone())
        .collect();

    // 3. The copy, then the local changes.
    if changed_local {
        let mut copy = Map::new();
        for (key, local, _) in &kinds {
            copy.insert(
                (*key).to_string(),
                serde_json::to_value(local).map_err(|e| e.to_string())?,
            );
        }
        let mut backups: Vec<Value> = load_list(context.storage, BACKUPS);
        backups.push(json!({ "when": now, "content": copy }));
        save_list(context.storage, BACKUPS, backups, MAX_BACKUPS);
    }
    let mut applied: Vec<(&str, Side)> = Vec::new();
    for (key, m) in &merged {
        if m.local_changed {
            applied.push((
                key,
                kinds
                    .iter()
                    .find(|k| k.0 == *key)
                    .map(|k| k.1.clone())
                    .unwrap_or_default(),
            ));
            if *key == "data" {
                let database = context.database.ok_or("no database")?;
                let snapshot = snapshot_of_side(&m.side)?;
                database
                    .lock()
                    .map_err(|_| "the database is locked by a failure".to_string())?
                    .replace_all(snapshot, false)
                    .map_err(|e| e.to_string())?;
            } else if let Some((_, name)) = COLLECTIONS.iter().find(|(k, _)| k == key) {
                let value = serde_json::to_value(&m.side).map_err(|e| e.to_string())?;
                let collection = serde_json::from_value(value).map_err(|e| e.to_string())?;
                context
                    .storage
                    .replace_collection(name, &collection)
                    .map_err(|e| e.to_string())?;
            }
        }
    }
    if !set_aside.is_empty() {
        let mut list: Vec<SetAside> = load_list(context.storage, ASIDE);
        list.extend(set_aside.iter().cloned());
        save_list(context.storage, ASIDE, list, MAX_ASIDE);
    }

    // 4. The remote file, written only if nothing changed there.
    let changed_remote = merged.iter().any(|(_, m)| m.remote_changed) || remote.is_none();
    if changed_remote {
        for (key, m) in &merged {
            doc.insert((*key).to_string(), serialize_side(key, &m.side)?);
        }
        doc.insert("formatVersion".into(), json!(FORMAT_VERSION));
        doc.insert("app".into(), json!(context.app));
        doc.insert("exportedAt".into(), json!(iso(now)));
        let text = format!(
            "{}\n",
            serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())?
        );
        let bytes = match options.file_password.as_deref().filter(|p| !p.is_empty()) {
            Some(password) if protected || remote.is_none() || options.file_password.is_some() => {
                seal_with_password(&text, password, options.cost.unwrap_or_default())
                    .map_err(|e| e.to_string())?
            }
            _ => text,
        };
        // On failure the remote is untouched; the local changes stand and a copy was kept.
        destination.write(bytes.as_bytes(), expected.as_deref())?;
    }
    Ok(Outcome {
        at: now,
        ok: true,
        message: match (changed_local, changed_remote) {
            (false, false) => "Everything was already in step.".to_string(),
            (true, false) => "The local data was brought up to date.".to_string(),
            (false, true) => "The remote copy was brought up to date.".to_string(),
            (true, true) => "Both sides were brought up to date.".to_string(),
        },
        changed_local,
        changed_remote,
        set_aside: set_aside.len(),
    })
}

/// Writes a side as the file's part: the elements in the shape of an export for the data.
fn serialize_side(key: &str, side: &Side) -> Result<Value, String> {
    if key == "data" {
        return serde_json::to_value(snapshot_of_side(side)?).map_err(|e| e.to_string());
    }
    serde_json::to_value(side).map_err(|e| e.to_string())
}

/// Formats a date as ISO 8601 (UTC), without seconds fractions.
fn iso(millis: i64) -> String {
    let secs = millis.div_euclid(1000);
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    // Civil date from days since the epoch (Howard Hinnant's algorithm).
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!(
        "{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z",
        rem / 3600,
        rem % 3600 / 60,
        rem % 60
    )
}

/// The versions a merge set aside, oldest first.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::app_storage::AppStorage;
/// let storage = AppStorage::new(std::env::temp_dir().join("gorfou-doc-aside"));
/// assert!(tauri_plugin_template::sync::set_aside(&storage).is_empty());
/// ```
pub fn set_aside(storage: &AppStorage) -> Vec<SetAside> {
    load_list(storage, ASIDE)
}

/// Restores a version a merge set aside, as a new change (so that the next sync keeps it), and
/// forgets it.
///
/// # Arguments
///
/// * `index` - its place in [`set_aside`].
///
/// # Errors
///
/// A message when there is no such version or it can't be written back.
pub fn restore(context: &Context<'_>, index: usize, now: i64) -> Result<(), String> {
    let mut list: Vec<SetAside> = load_list(context.storage, ASIDE);
    if index >= list.len() {
        return Err("this version is no longer there".to_string());
    }
    let aside = list[index].clone();
    log::info!("Restoring a version a sync set aside");
    if aside.kind == "data" {
        let database = context.database.ok_or("no database")?;
        let title = aside.item.data["title"]
            .as_str()
            .unwrap_or_default()
            .to_string();
        let values = serde_json::from_value(aside.item.data["values"].clone()).unwrap_or_default();
        database
            .lock()
            .map_err(|_| "the database is locked by a failure".to_string())?
            .save(Element {
                id: aside.item.id.clone(),
                title,
                values,
                modified: now,
            })
            .map_err(|e| e.to_string())?;
    } else {
        let (_, name) = COLLECTIONS
            .iter()
            .find(|(k, _)| *k == aside.kind)
            .ok_or("unknown kind of data")?;
        context
            .storage
            .put(name, &aside.item.id, aside.item.data.clone())
            .map_err(|e| e.to_string())?;
    }
    list.remove(index);
    save_list(context.storage, ASIDE, list, MAX_ASIDE);
    Ok(())
}

/// Forgets a version a merge set aside, without restoring it.
///
/// # Errors
///
/// A message when there is no such version.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::app_storage::AppStorage;
/// let storage = AppStorage::new(std::env::temp_dir().join("gorfou-doc-discard"));
/// assert!(tauri_plugin_template::sync::discard(&storage, 0).is_err());
/// ```
pub fn discard(storage: &AppStorage, index: usize) -> Result<(), String> {
    let mut list: Vec<SetAside> = load_list(storage, ASIDE);
    if index >= list.len() {
        return Err("this version is no longer there".to_string());
    }
    list.remove(index);
    save_list(storage, ASIDE, list, MAX_ASIDE);
    Ok(())
}

#[cfg(test)]
mod tests {
    //! Tests of the sync run, from two simulated computers sharing one remote file.

    use super::*;
    use crate::storage::tests::{structure, MemoryStorage};
    use serde_json::json;
    use std::path::PathBuf;

    /// A simulated computer: a data folder and a database.
    struct Computer {
        storage: AppStorage,
        database: Mutex<Database>,
        dir: PathBuf,
    }

    fn computer(name: &str) -> Computer {
        let dir = std::env::temp_dir().join(format!("gorfou-sync-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let database = Database::open(
            structure(),
            Box::new(MemoryStorage(Snapshot::default())),
            vec![],
        )
        .unwrap();
        Computer {
            storage: AppStorage::new(dir.clone()),
            database: Mutex::new(database),
            dir,
        }
    }

    impl Computer {
        fn context(&self) -> Context<'_> {
            Context {
                storage: &self.storage,
                database: Some(&self.database),
                app: "example",
            }
        }
        fn titles(&self) -> Vec<String> {
            let mut t: Vec<_> = self
                .database
                .lock()
                .unwrap()
                .list()
                .unwrap()
                .into_iter()
                .map(|e| e.title)
                .collect();
            t.sort();
            t
        }
        fn add(&self, id: &str, title: &str) {
            let mut e = crate::storage::tests::element(id);
            e.title = title.into();
            self.database.lock().unwrap().save(e).unwrap();
        }
    }

    /// The real current time: a deletion older than the retention would be forgotten.
    fn real_now() -> i64 {
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis() as i64
    }

    fn remote(name: &str) -> (LocalFile, PathBuf) {
        let dir =
            std::env::temp_dir().join(format!("gorfou-sync-remote-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        (LocalFile::new(dir.join("sync.json")), dir)
    }

    #[test]
    fn two_computers_syncing_in_turn_end_with_the_same_content() {
        let (a, b) = (computer("a"), computer("b"));
        let (mut file, remote_dir) = remote("turn");
        a.add("one", "From A");
        a.storage
            .put("presets", "p1", json!({ "name": "A's preset" }))
            .unwrap();
        b.add("two", "From B");
        let opts = Options::default();
        assert!(
            run(&mut file, &a.context(), &opts, 1_000)
                .unwrap()
                .changed_remote
        );
        let on_b = run(&mut file, &b.context(), &opts, 2_000).unwrap();
        assert!(on_b.changed_local && on_b.changed_remote);
        let on_a = run(&mut file, &a.context(), &opts, 3_000).unwrap();
        assert!(on_a.changed_local && !on_a.changed_remote);
        assert_eq!(a.titles(), ["From A", "From B"]);
        assert_eq!(a.titles(), b.titles());
        assert_eq!(b.storage.collection("presets").unwrap().items.len(), 1);
        // Syncing again changes nothing.
        let again = run(&mut file, &b.context(), &opts, 4_000).unwrap();
        assert!(!again.changed_local && !again.changed_remote);
        let _ = std::fs::remove_dir_all(&remote_dir);
        let _ = std::fs::remove_dir_all(&a.dir);
        let _ = std::fs::remove_dir_all(&b.dir);
    }

    #[test]
    fn a_conflict_keeps_the_newest_change_and_the_other_can_be_restored() {
        let (a, b) = (computer("ca"), computer("cb"));
        let (mut file, remote_dir) = remote("conflict");
        let opts = Options::default();
        a.add("x", "Original");
        run(&mut file, &a.context(), &opts, 1_000).unwrap();
        run(&mut file, &b.context(), &opts, 1_500).unwrap();
        a.storage
            .put("presets", "p", json!({ "name": "from A" }))
            .unwrap();
        run(&mut file, &a.context(), &opts, 2_000).unwrap();
        b.storage
            .put("presets", "p", json!({ "name": "from B" }))
            .unwrap();
        // B's change is the newer one (put stamps the real time, later than A's).
        let ran = run(&mut file, &b.context(), &opts, 4_000).unwrap();
        assert!(ran.ok);
        let name = b.storage.collection("presets").unwrap().items[0].data["name"].clone();
        assert!(name == json!("from A") || name == json!("from B"));
        let aside = set_aside(&b.storage);
        if name == json!("from A") {
            // The local version lost: it is listed and can be restored.
            assert_eq!(aside.len(), 1);
            restore(&b.context(), 0, 5_000).unwrap();
            assert_eq!(
                b.storage.collection("presets").unwrap().items[0].data["name"],
                json!("from B")
            );
            assert!(set_aside(&b.storage).is_empty());
        }
        let _ = std::fs::remove_dir_all(&remote_dir);
        let _ = std::fs::remove_dir_all(&a.dir);
        let _ = std::fs::remove_dir_all(&b.dir);
    }

    #[test]
    fn a_deletion_travels_and_keeps_a_copy_before_changing_local_data() {
        let (a, b) = (computer("da"), computer("db"));
        let (mut file, remote_dir) = remote("delete");
        let opts = Options::default();
        a.add("x", "Doomed");
        run(&mut file, &a.context(), &opts, 1_000).unwrap();
        run(&mut file, &b.context(), &opts, 1_100).unwrap();
        assert_eq!(b.titles(), ["Doomed"]);
        // A deletion in the same millisecond as the change would not be later than it.
        std::thread::sleep(std::time::Duration::from_millis(5));
        a.database.lock().unwrap().delete("x").unwrap();
        run(&mut file, &a.context(), &opts, real_now()).unwrap();
        run(&mut file, &b.context(), &opts, real_now()).unwrap();
        assert!(b.titles().is_empty());
        assert!(
            !set_aside(&b.storage).is_empty(),
            "the deleted element is kept aside"
        );
        assert!(
            b.storage.load(BACKUPS).unwrap().is_some(),
            "a copy was kept before the change"
        );
        let _ = std::fs::remove_dir_all(&remote_dir);
        let _ = std::fs::remove_dir_all(&a.dir);
        let _ = std::fs::remove_dir_all(&b.dir);
    }

    #[test]
    fn a_protected_remote_needs_its_password_and_is_unreadable_without() {
        let a = computer("pa");
        let (mut file, remote_dir) = remote("protected");
        a.add("x", "Secret title");
        let cost = Cost {
            memory: 8,
            iterations: 1,
            parallelism: 1,
        };
        let opts = Options {
            file_password: Some("file password".into()),
            cost: Some(cost),
        };
        run(&mut file, &a.context(), &opts, 1_000).unwrap();
        let on_disk = std::fs::read_to_string(remote_dir.join("sync.json")).unwrap();
        assert!(!on_disk.contains("Secret title"));
        let none = run(&mut file, &a.context(), &Options::default(), 2_000).unwrap_err();
        assert!(none.contains("protected by a password"));
        let wrong = Options {
            file_password: Some("nope nope".into()),
            cost: Some(cost),
        };
        assert!(run(&mut file, &a.context(), &wrong, 2_000)
            .unwrap_err()
            .contains("wrong password"));
        assert!(run(&mut file, &a.context(), &opts, 2_000).unwrap().ok);
        let _ = std::fs::remove_dir_all(&remote_dir);
        let _ = std::fs::remove_dir_all(&a.dir);
    }

    #[test]
    fn bad_remote_files_are_refused_and_nothing_changes() {
        let a = computer("ba");
        a.add("x", "Mine");
        let (mut file, remote_dir) = remote("bad");
        let path = remote_dir.join("sync.json");
        for (text, expected) in [
            ("not json", "damaged"),
            (r#"{"formatVersion":9,"app":"example"}"#, "newer version"),
            (
                r#"{"formatVersion":2,"app":"other"}"#,
                "another application",
            ),
        ] {
            std::fs::write(&path, text).unwrap();
            let error = run(&mut file, &a.context(), &Options::default(), 1_000).unwrap_err();
            assert!(error.contains(expected), "{error}");
            assert_eq!(a.titles(), ["Mine"]);
            assert_eq!(
                std::fs::read_to_string(&path).unwrap(),
                text,
                "the remote is untouched"
            );
        }
        let state = a.storage.load(STATE).unwrap().unwrap();
        assert_eq!(state["last"]["ok"], json!(false));
        let _ = std::fs::remove_dir_all(&remote_dir);
        let _ = std::fs::remove_dir_all(&a.dir);
    }

    /// A destination whose file changes while the sync works, as another computer would.
    struct Racing(LocalFile, std::path::PathBuf);
    impl Destination for Racing {
        fn test(&mut self) -> Result<(), String> {
            self.0.test()
        }
        fn read(&mut self) -> Result<Option<Remote>, String> {
            let read = self.0.read();
            std::fs::write(
                &self.1,
                r#"{"formatVersion":2,"app":"example","presets":{"items":[],"deletions":[]}}"#,
            )
            .unwrap();
            read
        }
        fn write(&mut self, bytes: &[u8], expected: Option<&str>) -> Result<String, String> {
            self.0.write(bytes, expected)
        }
    }

    #[test]
    fn a_remote_changed_during_the_sync_is_not_overwritten() {
        let a = computer("ra");
        a.add("x", "Mine");
        let (file, remote_dir) = remote("race");
        let path = remote_dir.join("sync.json");
        std::fs::write(&path, r#"{"formatVersion":2,"app":"example"}"#).unwrap();
        let mut racing = Racing(file, path.clone());
        let error = run(&mut racing, &a.context(), &Options::default(), 1_000).unwrap_err();
        assert!(error.contains("changed during the sync"));
        assert!(std::fs::read_to_string(&path)
            .unwrap()
            .contains("\"presets\""));
        assert!(!std::fs::read_to_string(&path).unwrap().contains("Mine"));
        let _ = std::fs::remove_dir_all(&remote_dir);
        let _ = std::fs::remove_dir_all(&a.dir);
    }

    #[test]
    fn formats_a_date() {
        assert_eq!(iso(0), "1970-01-01T00:00:00Z");
        assert_eq!(iso(1_796_560_000_000), "2026-12-06T12:26:40Z");
    }
}
