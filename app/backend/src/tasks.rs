//! The application's background tasks, declared in one place: [`TASKS`]. Their type is the
//! template's (`tauri_plugin_template::tasks`); what they run is Rust code, so that they don't depend
//! on the window. The template's runner runs them one at a time (Settings → Background Tasks). These two
//! are **placeholders** to replace with your own: a quick task (about two seconds, two steps) and a
//! long one (about ten seconds, five steps).
//!
//! The `sync` task is the template's sync run (see `sync.rs`): the application has it, so sync runs
//! at start, at exit and on a schedule, and shows in Background Tasks.
//!
//! Exports [`TASKS`].

use std::thread::sleep;
use std::time::Duration;
use tauri_plugin_template::tasks::{BackgroundTask, Report};

/// The application's background tasks. Keys are unique: [`crate::init`] checks them at startup and
/// stops the application, with a message naming the key, when two are the same.
pub const TASKS: &[BackgroundTask] = &[
    BackgroundTask {
        key: crate::sync::TASK,
        label: "Sync",
        description: "Brings the data in step with the remote copy (Settings → Sync).",
        run: tauri_plugin_template::sync::service::run_task,
    },
    BackgroundTask {
        key: "quick-task",
        label: "Quick task",
        description: "A placeholder that finishes after a couple of seconds.",
        run: quick,
    },
    BackgroundTask {
        key: "long-task",
        label: "Long task",
        description: "A placeholder that takes about ten seconds, in five steps.",
        run: long,
    },
];

/// The quick task: two steps of a second, successfully.
///
/// # Arguments
///
/// * `report` - called with each step's text.
///
/// # Returns
///
/// `Ok`; it cannot fail.
///
/// # Examples
///
/// ```text
/// (TASKS[0].run)(&|step| println!("{step}")) // "Step 1 of 2…", "Step 2 of 2…", then Ok(())
/// ```
fn quick(report: &Report) -> Result<(), String> {
    log::debug!("Running the quick task");
    steps(report, 2, Duration::from_secs(1));
    Ok(())
}

/// The long task: five steps of two seconds, successfully.
///
/// # Arguments
///
/// * `report` - called with each step's text.
///
/// # Returns
///
/// `Ok` once the time has passed; it cannot fail.
///
/// # Examples
///
/// ```text
/// (TASKS[1].run)(&|step| println!("{step}")) // five steps over ten seconds, then Ok(())
/// ```
fn long(report: &Report) -> Result<(), String> {
    log::debug!("Running the long task");
    steps(report, 5, Duration::from_secs(2));
    Ok(())
}

/// Reports `count` steps ("Step 1 of 3…"), waiting `each` after every one.
fn steps(report: &Report, count: u32, each: Duration) {
    for n in 1..=count {
        report(&format!("Step {n} of {count}…"));
        sleep(each);
    }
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
            ["sync", "quick-task", "long-task"]
        );
    }

    /// The quick task runs to success.
    ///
    /// Takes no argument, returns nothing and panics when the assertion fails. Example:
    /// `cargo test quick_task_succeeds`.
    #[test]
    fn steps_are_reported_in_order() {
        let seen = std::sync::Mutex::new(Vec::new());
        super::steps(
            &|s| seen.lock().unwrap().push(s.to_string()),
            3,
            std::time::Duration::ZERO,
        );
        assert_eq!(
            *seen.lock().unwrap(),
            ["Step 1 of 3…", "Step 2 of 3…", "Step 3 of 3…"]
        );
    }

    #[test]
    fn quick_task_succeeds() {
        assert_eq!((TASKS[1].run)(&|_| {}), Ok(()));
    }
}
