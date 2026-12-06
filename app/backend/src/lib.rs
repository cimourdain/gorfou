//! The application's Tauri plugin, named `application`: the backend code specific to this
//! application.
//!
//! The template's Tauri project (`gorfou/backend/host/`) registers it with [`init`], and the
//! folder's `backend/capabilities/` grant its commands with the `application:default`
//! permission in a capability. The frontend calls a command as `plugin:application|<command>`,
//! which the application's frontend package wraps. A new command is added here only: to
//! [`commands`], to `build.rs`, to `permissions/default.toml`, to [`init`] and to [`IPC_EXAMPLES`].
//!
//! Exports [`init`], [`PLUGIN_NAME`], [`DATA_DIR_VARIABLE`], [`IpcExample`], [`IPC_EXAMPLES`] and the [`commands`], [`data`] and [`tasks`] modules.

use std::sync::Mutex;
use tauri::plugin::{Builder, TauriPlugin};

use tauri::{Manager, Runtime};

pub mod commands;
pub mod data;
pub mod sync;
pub mod tasks;

/// The plugin's name: the prefix of its permissions (`application:default`) and of its commands'
/// names on the frontend (`plugin:application|greet`). Not "app", which is Tauri's own plugin.
pub const PLUGIN_NAME: &str = "application";

/// The environment variable that replaces the data folder, for the tests and for trying the
/// application on throwaway data.
pub const DATA_DIR_VARIABLE: &str = "GORFOU_DATA_DIR";

/// A call of one of the plugin's commands and the reply it must get.
///
/// The tests of the template's Tauri project send each one through Tauri's IPC with the real capabilities, which
/// checks the command's registration and permission without naming it there.
pub struct IpcExample {
    /// The command's name, without the plugin's prefix.
    pub command: &'static str,
    /// Its arguments, as a JSON object.
    pub args: &'static str,
    /// The reply, as JSON.
    pub reply: &'static str,
}

/// The example calls, one at least per command that can be called without side effects.
pub const IPC_EXAMPLES: &[IpcExample] = &[IpcExample {
    command: "greet",
    args: r#"{ "name": "Ada" }"#,
    reply: r#""Hello, Ada! You've been greeted from Rust!""#,
}];

/// Builds the plugin, with the application's commands.
///
/// # Returns
///
/// The plugin, to give to `tauri::Builder::plugin`. It cannot fail.
///
/// # Examples
///
/// ```
/// fn register(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
///     builder.plugin(tauri_plugin_application::init())
/// }
/// ```
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    log::debug!("Building the {PLUGIN_NAME} plugin");
    Builder::new(PLUGIN_NAME)
        .invoke_handler(tauri::generate_handler![commands::greet])
        .setup(|app, _api| {
            // Fails the start, naming the key, when the declared tasks can't be accepted.
            tauri_plugin_template::tasks::validate(tasks::TASKS)?;
            // The database the template's commands read; a failure stops the start, naming it.
            let default_dir = match std::env::var_os(DATA_DIR_VARIABLE) {
                Some(dir) => std::path::PathBuf::from(dir),
                None => app.path().app_data_dir()?,
            };
            // A move requested before the restart is performed here, before anything is opened.
            let resolved = tauri_plugin_template::relocation::resolve(&default_dir);
            let data_dir = resolved.dir.clone();
            app.manage(tauri_plugin_template::relocation::DataFolder {
                default: default_dir,
                state: Mutex::new(resolved),
            });
            let storage = tauri_plugin_template::app_storage::AppStorage::new(data_dir.clone())
                .with_external(data::DATABASE_FILE);
            let database = data::open(&data_dir, storage.security())?;
            app.manage(Mutex::new(database));
            tauri_plugin_template::task_runner::start(app, tasks::TASKS, storage.clone());
            tauri_plugin_template::log_store::bind(storage.clone());
            tauri_plugin_template::sync::service::start(
                app.app_handle(),
                sync::SYNC,
                storage.clone(),
            );
            app.manage(storage);
            log::info!("The {PLUGIN_NAME} plugin is ready");
            Ok(())
        })
        .build()
}

#[cfg(test)]
mod tests {
    //! Tests of the plugin's declaration.

    use super::PLUGIN_NAME;

    /// Tauri derives the permissions' prefix from the crate's name: it must be the plugin's.
    ///
    /// Takes no argument, returns nothing and panics when the assertion fails. Example:
    /// `cargo test plugin_name_matches_the_crate`.
    #[test]
    fn plugin_name_matches_the_crate() {
        assert_eq!(
            env!("CARGO_PKG_NAME"),
            format!("tauri-plugin-{PLUGIN_NAME}")
        );
    }
}
