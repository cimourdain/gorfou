//! The application's background tasks, declared in one place: [`TASKS`]. Their type is the
//! template's (`tauri_plugin_template::tasks`); what they run is Rust code, so that they don't depend
//! on the window. Nothing runs them yet: the runner and the tasks page come with the template's
//! Story BGT. These two are placeholders, a quick task and a long one.
//!
//! Exports [`TASKS`].

use std::thread::sleep;
use std::time::Duration;
use tauri_plugin_template::tasks::BackgroundTask;

/// The application's background tasks. Keys are unique: [`crate::init`] checks them at startup and
/// stops the application, with a message naming the key, when two are the same.
pub const TASKS: &[BackgroundTask] = &[
    BackgroundTask {
        key: "quick-task",
        label: "Quick task",
        description: "A placeholder that finishes at once.",
        run: quick,
    },
    BackgroundTask {
        key: "long-task",
        label: "Long task",
        description: "A placeholder that takes a few seconds.",
        run: long,
    },
];

/// The quick task: does nothing, successfully.
///
/// # Returns
///
/// `Ok`; it cannot fail.
///
/// # Examples
///
/// ```
/// use tauri_plugin_application::tasks::TASKS;
///
/// assert_eq!((TASKS[0].run)(), Ok(()));
/// ```
fn quick() -> Result<(), String> {
    log::debug!("Running the quick task");
    Ok(())
}

/// The long task: waits for two seconds, successfully.
///
/// # Returns
///
/// `Ok` once the time has passed; it cannot fail.
///
/// # Examples
///
/// ```text
/// (TASKS[1].run)() // returns Ok(()) after two seconds
/// ```
fn long() -> Result<(), String> {
    log::debug!("Running the long task");
    sleep(Duration::from_secs(2));
    Ok(())
}

#[cfg(test)]
mod tests {
    //! Tests of the application's task declarations.

    use super::TASKS;
    use tauri_plugin_template::tasks::validate;

    /// The declared tasks have valid, unique keys.
    ///
    /// Takes no argument, returns nothing and panics when the assertion fails. Example:
    /// `cargo test declared_tasks_are_valid`.
    #[test]
    fn declared_tasks_are_valid() {
        assert_eq!(validate(TASKS), Ok(()));
        assert_eq!(
            TASKS.iter().map(|task| task.key).collect::<Vec<_>>(),
            ["quick-task", "long-task"]
        );
    }

    /// The quick task runs to success.
    ///
    /// Takes no argument, returns nothing and panics when the assertion fails. Example:
    /// `cargo test quick_task_succeeds`.
    #[test]
    fn quick_task_succeeds() {
        assert_eq!((TASKS[0].run)(), Ok(()));
    }
}
