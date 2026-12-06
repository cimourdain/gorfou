//! The stored logs: every record of the backend's logger is kept as a [`LogEntry`] so that the
//! Settings → Logs page can search it and clear it.
//!
//! The logger (see [`crate::logging`]) calls [`sink`], whose records are pushed to the store in
//! memory at once; once [`bind`] gave the store the application's `AppStorage`, a thread saves them
//! every two seconds in the `logs` item, so that they are **encrypted with the password** like
//! everything else and survive a restart. While the data is locked the entries wait in memory and
//! are merged after the unlock. At most [`MAX_ENTRIES`] are kept, the oldest are dropped first.
//! The only access from the window is [`search`] and [`clear`] (the `search_logs` and `clear_logs`
//! commands): it never reads the file.
//!
//! Exports [`LogEntry`], [`ClearMode`], [`LogStore`], [`global`], [`sink`], [`bind`], [`search`] and
//! [`clear`].

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::Duration;

use regex::RegexBuilder;
use serde::{Deserialize, Serialize};

use crate::app_storage::AppStorage;

/// The item the logs are saved in.
const ITEM: &str = "logs";
/// The most entries kept.
pub const MAX_ENTRIES: usize = 20_000;

/// One log record.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LogEntry {
    /// When it was logged, in milliseconds since the Unix epoch.
    pub timestamp: i64,
    /// Its level: "ERROR", "WARN", "INFO", "DEBUG" or "TRACE".
    pub level: String,
    /// The module that logged it.
    pub target: String,
    /// What it says.
    pub message: String,
}

/// What to clear.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ClearMode {
    /// Every entry.
    All,
    /// The entries older than a date (milliseconds since the Unix epoch).
    Before {
        /// The limit.
        at: i64,
    },
}

/// What the store holds.
#[derive(Default)]
struct Inner {
    entries: Vec<LogEntry>,
    loaded: bool,
    dirty: bool,
    storage: Option<AppStorage>,
}

/// The store of the logs.
#[derive(Default)]
pub struct LogStore {
    inner: Mutex<Inner>,
    flusher: AtomicBool,
}

/// The current time in milliseconds since the Unix epoch.
fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

/// The store of the process, which the logger feeds.
///
/// # Examples
///
/// ```
/// let _entries = tauri_plugin_template::log_store::global().search(None, 0, i64::MAX);
/// ```
pub fn global() -> &'static LogStore {
    static STORE: OnceLock<LogStore> = OnceLock::new();
    STORE.get_or_init(LogStore::default)
}

impl LogStore {
    /// Locks the content, surviving a panic of another thread.
    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Keeps a record, unless it comes from the storage's own machinery (which would log about
    /// saving the logs, forever).
    pub fn push(&self, record: &log::Record) {
        let target = record.target();
        if target.starts_with("tauri_plugin_template::app_storage")
            || target.starts_with("tauri_plugin_template::log_store")
        {
            return;
        }
        self.add(LogEntry {
            timestamp: now_millis(),
            level: record.level().to_string(),
            target: target.to_string(),
            message: record.args().to_string(),
        });
    }

    /// Adds an entry, dropping the oldest ones past [`MAX_ENTRIES`].
    pub fn add(&self, entry: LogEntry) {
        let mut inner = self.lock();
        inner.entries.push(entry);
        if inner.entries.len() > MAX_ENTRIES {
            let extra = inner.entries.len() - MAX_ENTRIES;
            inner.entries.drain(..extra);
        }
        inner.dirty = true;
    }

    /// Searches the entries.
    ///
    /// # Arguments
    ///
    /// * `pattern` - a case-insensitive regular expression on the message; none means every entry.
    /// * `from`, `to` - the range, in milliseconds since the Unix epoch, both included.
    ///
    /// # Returns
    ///
    /// The matching entries, newest first.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::log_store::{LogEntry, LogStore};
    /// let store = LogStore::default();
    /// store.add(LogEntry { timestamp: 5, level: "INFO".into(), target: "t".into(), message: "Hello".into() });
    /// assert_eq!(store.search(Some("hel+o"), 0, 10).unwrap().len(), 1);
    /// assert!(store.search(Some("("), 0, 10).is_err());
    /// ```
    ///
    /// # Errors
    ///
    /// A message when the expression is invalid.
    pub fn search(
        &self,
        pattern: Option<&str>,
        from: i64,
        to: i64,
    ) -> Result<Vec<LogEntry>, String> {
        let regex = match pattern.filter(|p| !p.is_empty()) {
            Some(p) => Some(
                RegexBuilder::new(p)
                    .case_insensitive(true)
                    .build()
                    .map_err(|e| format!("invalid search expression: {e}"))?,
            ),
            None => None,
        };
        let inner = self.lock();
        let mut found: Vec<LogEntry> = inner
            .entries
            .iter()
            .filter(|e| e.timestamp >= from && e.timestamp <= to)
            .filter(|e| regex.as_ref().is_none_or(|r| r.is_match(&e.message)))
            .cloned()
            .collect();
        found.sort_by_key(|e| std::cmp::Reverse(e.timestamp));
        Ok(found)
    }

    /// Clears entries. A record written meanwhile is not lost: the removal happens under the same
    /// lock that adding takes.
    ///
    /// # Returns
    ///
    /// How many entries were removed.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::log_store::{ClearMode, LogStore};
    /// assert_eq!(LogStore::default().clear(ClearMode::All), 0);
    /// ```
    pub fn clear(&self, mode: ClearMode) -> usize {
        let mut inner = self.lock();
        let before = inner.entries.len();
        match mode {
            ClearMode::All => inner.entries.clear(),
            ClearMode::Before { at } => inner.entries.retain(|e| e.timestamp >= at),
        }
        inner.dirty = true;
        before - inner.entries.len()
    }

    /// Gives the store the application's storage and starts saving the entries.
    pub fn bind(&'static self, storage: AppStorage) {
        self.lock().storage = Some(storage);
        if !self.flusher.swap(true, Ordering::SeqCst) {
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_secs(2));
                self.flush();
            });
        }
    }

    /// Saves the entries when they changed; once the data can be read (not locked), the saved ones
    /// are merged with those logged since the start.
    pub fn flush(&self) {
        let storage = match self.lock().storage.clone() {
            Some(storage) => storage,
            None => return,
        };
        let loaded = self.lock().loaded;
        if !loaded {
            // Read outside the lock: reading logs too, which the store ignores.
            let saved: Vec<LogEntry> = match storage.load(ITEM) {
                Ok(Some(value)) => {
                    serde_json::from_value(value["entries"].clone()).unwrap_or_default()
                }
                Ok(None) => Vec::new(),
                Err(_) => return,
            };
            let mut inner = self.lock();
            let mut merged = saved;
            merged.append(&mut inner.entries);
            merged.sort_by_key(|e| e.timestamp);
            if merged.len() > MAX_ENTRIES {
                let extra = merged.len() - MAX_ENTRIES;
                merged.drain(..extra);
            }
            inner.entries = merged;
            inner.loaded = true;
            inner.dirty = true;
        }
        let snapshot = {
            let mut inner = self.lock();
            if !inner.dirty {
                return;
            }
            inner.dirty = false;
            inner.entries.clone()
        };
        let value = serde_json::json!({ "entries": snapshot });
        if storage.save(ITEM, &value).is_err() {
            self.lock().dirty = true;
        }
    }
}

/// The logger's sink: a `fern` dispatch that feeds the store of the process.
///
/// # Examples
///
/// ```
/// let _dispatch = tauri_plugin_template::log_store::sink();
/// ```
pub fn sink() -> tauri_plugin_log::fern::Dispatch {
    tauri_plugin_log::fern::Dispatch::new().chain(tauri_plugin_log::fern::Output::call(|record| {
        global().push(record)
    }))
}

/// Gives the process's store the application's storage (call it once from the plugin's setup).
///
/// # Examples
///
/// ```text
/// log_store::bind(storage.clone());
/// ```
pub fn bind(storage: AppStorage) {
    global().bind(storage);
}

#[cfg(test)]
mod tests {
    //! Tests of the stored logs: search, clear, bounds and persistence.

    use super::*;

    fn entry(timestamp: i64, message: &str) -> LogEntry {
        LogEntry {
            timestamp,
            level: "INFO".into(),
            target: "t".into(),
            message: message.into(),
        }
    }

    #[test]
    fn searches_a_range_by_regex_newest_first() {
        let store = LogStore::default();
        for (t, m) in [
            (10, "Task started"),
            (20, "Disk full"),
            (30, "task finished"),
        ] {
            store.add(entry(t, m));
        }
        let all = store.search(None, 0, 100).unwrap();
        assert_eq!(
            all.iter().map(|e| e.timestamp).collect::<Vec<_>>(),
            [30, 20, 10]
        );
        assert_eq!(
            store.search(Some("TASK"), 0, 100).unwrap().len(),
            2,
            "case-insensitive"
        );
        assert_eq!(
            store.search(Some(""), 15, 25).unwrap().len(),
            1,
            "an empty pattern matches all in range"
        );
        assert_eq!(
            store.search(Some("^disk"), 0, 100).unwrap()[0].message,
            "Disk full"
        );
        assert!(store.search(Some("no match"), 0, 100).unwrap().is_empty());
        assert!(store.search(Some("("), 0, 100).is_err());
    }

    #[test]
    fn clears_everything_or_what_is_older() {
        let store = LogStore::default();
        for t in [10, 20, 30] {
            store.add(entry(t, "x"));
        }
        assert_eq!(store.clear(ClearMode::Before { at: 20 }), 1);
        assert_eq!(store.search(None, 0, 100).unwrap().len(), 2);
        assert_eq!(store.clear(ClearMode::All), 2);
        assert!(store.search(None, 0, 100).unwrap().is_empty());
    }

    #[test]
    fn keeps_at_most_the_bound() {
        let store = LogStore::default();
        for t in 0..i64::try_from(MAX_ENTRIES).unwrap() + 5 {
            store.add(entry(t, "x"));
        }
        let all = store.search(None, 0, i64::MAX).unwrap();
        assert_eq!(all.len(), MAX_ENTRIES);
        assert_eq!(all.last().unwrap().timestamp, 5, "the oldest were dropped");
    }

    #[test]
    fn saves_encrypted_and_merges_after_the_unlock() {
        use crate::security::{Cost, Security};
        use std::sync::Arc;
        let dir = std::env::temp_dir().join(format!("gorfou-logs-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let cost = Cost {
            memory: 8,
            iterations: 1,
            parallelism: 1,
        };
        let security = Arc::new(Security::with_cost(&dir, cost));
        security.enable("a long password").unwrap();
        let first = LogStore::default();
        first.lock().storage = Some(AppStorage::with_security(
            dir.clone(),
            Arc::clone(&security),
        ));
        first.add(entry(5, "a secret message"));
        first.flush();
        let text = std::fs::read_to_string(dir.join("logs.json")).unwrap();
        assert!(!text.contains("secret"), "the logs are encrypted");

        // A new run, locked: entries wait, then merge with the saved ones.
        let locked = Arc::new(Security::with_cost(&dir, cost));
        let second = LogStore::default();
        second.lock().storage = Some(AppStorage::with_security(dir.clone(), Arc::clone(&locked)));
        second.add(entry(9, "after the restart"));
        second.flush();
        assert_eq!(
            second.search(None, 0, 100).unwrap().len(),
            1,
            "waiting for the password"
        );
        locked.unlock("a long password").unwrap();
        second.flush();
        let all = second.search(None, 0, 100).unwrap();
        assert_eq!(all.iter().map(|e| e.timestamp).collect::<Vec<_>>(), [9, 5]);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
