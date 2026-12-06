//! What the application declares of its sync (Settings → Sync): which destinations it offers, its
//! Google client and the sync task. The template provides the rest: the page, the merge, the
//! destinations and the run itself (`tauri_plugin_template::sync`).
//!
//! This application offers all three destinations: SFTP, FTP/FTPS and Google Drive. The Drive one
//! needs a Google client, given when building through the `GORFOU_GOOGLE_CLIENT_ID` and
//! `GORFOU_GOOGLE_CLIENT_SECRET` environment variables (see "Sync" in the Gorfou documentation);
//! without it Google Drive is not offered. Neither is stored in the repository.
//!
//! Exports [`SYNC`] and [`TASK`].

use tauri_plugin_template::sync::service::SyncConfig;

/// The key of the sync task, declared in `tasks.rs`.
pub const TASK: &str = "sync";

/// Reads a build-time variable, empty when it is not set.
const fn built(value: Option<&'static str>) -> &'static str {
    match value {
        Some(value) => value,
        None => "",
    }
}

/// The application's sync.
pub const SYNC: SyncConfig = SyncConfig {
    app: env!("APP_PACKAGE_NAME"),
    file_name: concat!(env!("APP_PACKAGE_NAME"), "-sync.json"),
    destinations: &["sftp", "ftp", "drive"],
    google: (
        built(option_env!("GORFOU_GOOGLE_CLIENT_ID")),
        built(option_env!("GORFOU_GOOGLE_CLIENT_SECRET")),
    ),
    task: TASK,
};

#[cfg(test)]
mod tests {
    //! Tests of the declaration.

    use super::*;

    #[test]
    fn the_sync_file_is_named_after_the_package_and_the_task_exists() {
        assert_eq!(SYNC.file_name, format!("{}-sync.json", SYNC.app));
        assert!(crate::tasks::TASKS.iter().any(|t| t.key == SYNC.task));
    }
}
