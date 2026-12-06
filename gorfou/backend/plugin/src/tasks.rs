//! The type of a background task and the check of a list of them. The template defines what a task
//! is; the application declares its own tasks, in Rust, in its application folder's backend, so
//! that they don't depend on the window. The runner of [`crate::task_runner`] runs them one at a time.
//!
//! Exports [`BackgroundTask`], [`Report`], [`TaskError`] and [`validate`].

use std::error::Error;
use std::fmt;

/// What a running task calls to report a step in words for the user, such as "Step 1 of 3…".
pub type Report<'a> = dyn Fn(&str) + Send + Sync + 'a;

/// A background task the application declares.
#[derive(Debug, Clone, Copy)]
pub struct BackgroundTask {
    /// Its identifier, unique among the application's tasks: lowercase letters, digits and dashes.
    pub key: &'static str,
    /// What the tasks page shows as its name.
    pub label: &'static str,
    /// What the tasks page shows to describe it.
    pub description: &'static str,
    /// What it runs, once. It returns a message for the user when it fails.
    pub run: fn(&Report) -> Result<(), String>,
}

/// A list of tasks the template can't accept.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TaskError {
    /// A task has an empty or invalid key.
    InvalidKey(String),
    /// Two tasks have the same key.
    DuplicateKey(String),
}

impl fmt::Display for TaskError {
    /// Says what to fix, naming the key.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::tasks::TaskError;
    ///
    /// assert_eq!(
    ///     TaskError::DuplicateKey("sync".into()).to_string(),
    ///     "Two background tasks have the key \"sync\": give each task its own key."
    /// );
    /// ```
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidKey(key) => write!(
                f,
                "The background task key {key:?} is invalid: use lowercase letters, digits and \
                 dashes, starting with a letter."
            ),
            Self::DuplicateKey(key) => write!(
                f,
                "Two background tasks have the key \"{key}\": give each task its own key."
            ),
        }
    }
}

impl Error for TaskError {}

/// Tells whether a key is valid: lowercase letters, digits and dashes, starting with a letter.
fn valid_key(key: &str) -> bool {
    let mut chars = key.chars();
    chars.next().is_some_and(|first| first.is_ascii_lowercase())
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// Checks a list of background tasks.
///
/// # Arguments
///
/// * `tasks` - the application's tasks.
///
/// # Returns
///
/// Nothing when every key is valid and unique.
///
/// # Errors
///
/// [`TaskError::InvalidKey`] for the first invalid key, [`TaskError::DuplicateKey`] for the first
/// key used twice.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::tasks::{validate, BackgroundTask};
///
/// fn run(_report: &tauri_plugin_template::tasks::Report) -> Result<(), String> { Ok(()) }
/// let task = |key| BackgroundTask { key, label: "Task", description: "A task.", run };
///
/// assert!(validate(&[task("one"), task("two")]).is_ok());
/// assert!(validate(&[task("one"), task("one")]).is_err());
/// ```
pub fn validate(tasks: &[BackgroundTask]) -> Result<(), TaskError> {
    log::debug!("Checking {} background task(s)", tasks.len());
    for (index, task) in tasks.iter().enumerate() {
        if !valid_key(task.key) {
            return Err(TaskError::InvalidKey(task.key.to_owned()));
        }
        if tasks[..index].iter().any(|other| other.key == task.key) {
            return Err(TaskError::DuplicateKey(task.key.to_owned()));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    //! Tests of the check of a list of tasks.

    use super::{validate, BackgroundTask, TaskError};

    /// Does nothing, successfully: what the tests' tasks run.
    ///
    /// Takes no argument and returns `Ok`. Example: `run()`.
    fn run(_: &super::Report) -> Result<(), String> {
        Ok(())
    }

    /// Makes a task with a key.
    ///
    /// Takes the key and returns the task. Example: `task("sync")`.
    fn task(key: &'static str) -> BackgroundTask {
        BackgroundTask {
            key,
            label: "Task",
            description: "A task.",
            run,
        }
    }

    /// A list with distinct valid keys, or none at all, is accepted.
    ///
    /// Takes no argument, returns nothing and panics when an assertion fails. Example:
    /// `cargo test accepts_distinct_valid_keys`.
    #[test]
    fn accepts_distinct_valid_keys() {
        assert_eq!(validate(&[]), Ok(()));
        assert_eq!(validate(&[task("quick"), task("long-2")]), Ok(()));
    }

    /// The first repeated key is reported, wherever the copies are.
    ///
    /// Takes no argument, returns nothing and panics when an assertion fails. Example:
    /// `cargo test rejects_a_duplicate_key`.
    #[test]
    fn rejects_a_duplicate_key() {
        assert_eq!(
            validate(&[task("a"), task("b"), task("a")]),
            Err(TaskError::DuplicateKey("a".into()))
        );
    }

    /// Empty keys, capitals, spaces and a leading digit are refused.
    ///
    /// Takes no argument, returns nothing and panics when an assertion fails. Example:
    /// `cargo test rejects_an_invalid_key`.
    #[test]
    fn rejects_an_invalid_key() {
        for key in ["", "Sync", "two words", "1st", "under_score"] {
            assert_eq!(
                validate(&[task(key)]),
                Err(TaskError::InvalidKey(key.into())),
                "{key:?}"
            );
        }
    }
}
