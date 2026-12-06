//! The template's Tauri plugin, named `template`: the backend code the template shares with the
//! application.
//!
//! The application registers it with [`init`], and grants its commands with the `template:default`
//! permission in a capability. Its commands are in [`commands`]; the template's pages bring more.
//! The application's own commands are not here, but in its application folder.
//!
//! A command added here goes in the `commands` module, in `build.rs`, in `permissions/default.toml`
//! and in the `invoke_handler` of [`init`]; the frontend calls it as `plugin:template|<command>`.
//!
//! The logger of [`logging`], at the level of the build flavor, is registered by the application's
//! start, not by this plugin's setup. The plugin accepts the `plugins > template` configuration the
//! logger reads.
//!
//! Exports [`init`], [`PLUGIN_NAME`] and the [`commands`], [`app_storage`], [`log_store`], [`logging`], [`relocation`], [`security`], [`storage`], [`sync`], [`task_runner`] and [`tasks`] modules.

use tauri::plugin::{Builder, TauriPlugin};
use tauri::Runtime;

pub mod app_storage;
pub mod commands;
pub mod log_store;
pub mod logging;
pub mod relocation;
pub mod security;
pub mod storage;
pub mod sync;
pub mod task_runner;
pub mod tasks;

/// The plugin's name: the prefix of its permissions (`template:default`) and of its commands'
/// names on the frontend (`plugin:template|<command>`).
pub const PLUGIN_NAME: &str = "template";

/// Builds the plugin.
///
/// # Returns
///
/// The plugin, to give to `tauri::Builder::plugin`. It cannot fail.
///
/// # Examples
///
/// ```
/// fn register(builder: tauri::Builder<tauri::Wry>) -> tauri::Builder<tauri::Wry> {
///     builder.plugin(tauri_plugin_template::init())
/// }
/// ```
pub fn init<R: Runtime>() -> TauriPlugin<R, Option<logging::Config>> {
    log::debug!("Building the {PLUGIN_NAME} plugin");
    Builder::<R, Option<logging::Config>>::new(PLUGIN_NAME)
        .invoke_handler(tauri::generate_handler![
            commands::is_portable,
            commands::updates_can_install,
            commands::list_elements,
            commands::storage_load,
            commands::storage_save,
            commands::storage_delete,
            commands::collection_get,
            commands::collection_put,
            commands::collection_remove,
            commands::collection_replace,
            commands::elements_export,
            commands::elements_import,
            commands::file_write_text,
            commands::file_read_text,
            commands::security_status,
            commands::security_set_password,
            commands::security_change_password,
            commands::security_remove_password,
            commands::security_unlock,
            commands::text_seal,
            commands::text_is_sealed,
            commands::text_open,
            commands::data_folder,
            commands::data_folder_request_move,
            commands::data_folder_delete_previous,
            commands::data_folder_open,
            commands::app_restart,
            commands::tasks_state,
            commands::task_run,
            commands::task_schedule_put,
            commands::task_schedule_remove,
            commands::tasks_retention_set,
            commands::tasks_purge,
            commands::search_logs,
            commands::clear_logs,
            commands::sync_state,
            commands::sync_settings_set,
            commands::sync_secrets_set,
            commands::sync_test,
            commands::sync_trust_host,
            commands::sync_now,
            commands::sync_restore,
            commands::sync_discard,
            commands::sync_google_sign_in,
            commands::sync_google_sign_out
        ])
        .setup(|_app, _api| {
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
