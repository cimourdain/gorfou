//! The application's backend library, run by `main.rs` (and by the mobile entry point).
//!
//! It only starts the application: it registers the plugins, the template's (`gorfou/backend/plugin/`)
//! and the application folder's (its commands) included, then creates the window and runs. Neither
//! the template's commands nor the application's are listed here: their plugins register them. It also
//! registers the logger, at the level of the build flavor (`tauri_plugin_template::logging`).
//!
//! Exports [`run`].

use tauri::Runtime;
use tauri_plugin_template::logging;

/// Registers the plugins on a builder.
///
/// Grant the plugins' permissions in `capabilities/`. The application's commands are added to the
/// plugin of its application folder, not here.
///
/// # Arguments
///
/// * `builder` - the builder to complete: Tauri's default one, or the tests' mock one.
///
/// # Returns
///
/// The completed builder. It cannot fail.
///
/// # Examples
///
/// ```text
/// register(tauri::Builder::default()).run(context)
/// ```
fn register<R: Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_template::init())
        .plugin(tauri_plugin_application::init())
}

/// Titles the window, as `appWindowTitle` of `gorfou/frontend/src/appFlavor.ts` does.
///
/// # Arguments
///
/// * `emoji` - the identity's emoji, empty when it has none.
/// * `product_name` - the product name of the running configuration, the flavor's suffix included.
///
/// # Returns
///
/// The emoji and the product name, or the product name alone without an emoji. It cannot fail.
///
/// # Examples
///
/// ```text
/// window_title("🐧", "Gorfou - DEV") // "🐧 Gorfou - DEV"
/// ```
fn window_title(emoji: &str, product_name: &str) -> String {
    if emoji.is_empty() {
        product_name.to_owned()
    } else {
        format!("{emoji} {product_name}")
    }
}

/// Builds and runs the application, until it exits.
///
/// On desktop, it also registers the updater plugin, configured by `plugins > updater` in
/// `tauri.conf.json`. Registering it checks nothing and contacts no server.
///
/// # Panics
///
/// When Tauri cannot start the application, an invalid updater configuration included.
///
/// # Examples
///
/// ```no_run
/// app_lib::run();
/// ```
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    // The logger comes first, so that every later step is logged at the flavor's level.
    let logging = logging::settings_from(
        &context.config().plugins.0,
        std::env::var("LOG_LEVEL").ok().as_deref(),
    );
    register(tauri::Builder::default().plugin(logging::plugin(&logging)))
        .setup(move |app| {
            logging::log_startup(&logging);
            log::debug!("Setting the application up");
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;

            // The window is created here (`"create": false` in tauri.conf.json) so that its title
            // comes from `productName`, which is generated from app.identity.json, after the
            // identity's emoji, which build.rs passes as `APP_EMOJI`.
            let title = window_title(env!("APP_EMOJI"), &app.package_info().name);
            for config in &app.config().app.windows {
                tauri::WebviewWindowBuilder::from_config(app.handle(), config)?
                    .title(&title)
                    .build()?;
            }
            Ok(())
        })
        .build(context)
        .expect("error while building tauri application")
        .run(|_app, event| {
            // A sync at exit gets a few seconds: what it can't finish is left for the next start.
            if let tauri::RunEvent::Exit = event {
                tauri_plugin_template::sync::service::on_exit(std::time::Duration::from_secs(5));
            }
        });
}

#[cfg(test)]
mod tests {
    //! Tests of the registered plugins, of their commands and permissions, called through Tauri's
    //! IPC as the frontend calls them, and of the configuration the plugins read at startup.

    use super::{register, window_title};
    use std::error::Error;
    use tauri::ipc::{CallbackFn, InvokeBody};
    use tauri::test::{get_ipc_response, mock_builder, MockRuntime, INVOKE_KEY};
    use tauri::webview::InvokeRequest;
    use tauri::{App, WebviewWindow, WebviewWindowBuilder};
    use tauri_plugin_application::{IPC_EXAMPLES, PLUGIN_NAME};

    /// Builds the application on the mock runtime, with the real configuration and capabilities.
    ///
    /// Takes no argument. Returns the application, or Tauri's error when it can't be built.
    /// Example: `let app = mock_app()?;`.
    fn mock_app() -> tauri::Result<App<MockRuntime>> {
        // The tests never touch the user's data.
        std::env::set_var(
            tauri_plugin_application::DATA_DIR_VARIABLE,
            std::env::temp_dir().join(format!("gorfou-host-tests-{}", std::process::id())),
        );
        register(mock_builder()).build(tauri::generate_context!())
    }

    /// Calls a command from a window, as its page's `invoke` would.
    ///
    /// Takes the window, the command's name and its JSON arguments. Returns the command's JSON
    /// result, or the error the IPC answered, such as a denied permission. Example:
    /// `invoke(&window, "plugin:application|greet", json!({ "name": "Ada" }))`.
    fn invoke(
        window: &WebviewWindow<MockRuntime>,
        cmd: &str,
        args: serde_json::Value,
    ) -> Result<serde_json::Value, serde_json::Value> {
        let url = if cfg!(any(windows, target_os = "android")) {
            "http://tauri.localhost"
        } else {
            "tauri://localhost"
        };
        let request = InvokeRequest {
            cmd: cmd.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: url.parse().map_err(|_| serde_json::json!("invalid URL"))?,
            body: InvokeBody::Json(args),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_string(),
        };
        get_ipc_response(window, request)?
            .deserialize::<serde_json::Value>()
            .map_err(|error| serde_json::json!(error.to_string()))
    }

    /// The window title is the emoji then the product name, or the name alone, in each flavor.
    ///
    /// Takes no argument and returns nothing; panics when a title differs. Example:
    /// `cargo test window_title_puts_the_emoji_before_the_name`.
    #[test]
    fn window_title_puts_the_emoji_before_the_name() {
        for name in ["My App", "My App - Local Build", "My App - DEV"] {
            assert_eq!(window_title("🦊", name), format!("🦊 {name}"));
            assert_eq!(window_title("", name), name);
        }
    }

    /// The template's plugin is registered: it has no command to call yet.
    ///
    /// Takes no argument and returns nothing. Errors when the app can't be built; panics when no
    /// plugin of that name was registered. Example: `cargo test template_plugin_is_registered`.
    #[test]
    fn template_plugin_is_registered() -> tauri::Result<()> {
        let app = mock_app()?;

        assert!(app
            .handle()
            .remove_plugin(tauri_plugin_template::PLUGIN_NAME));
        Ok(())
    }

    /// Each example call of the application's plugin gets its reply in the main window, which
    /// `application:default` allows.
    ///
    /// Takes no argument and returns nothing. Errors when the app, its window or an example's JSON
    /// can't be built; panics when a command is refused or answers something else. Example:
    /// `cargo test application_commands_are_allowed_in_the_main_window`.
    #[test]
    fn application_commands_are_allowed_in_the_main_window() -> Result<(), Box<dyn Error>> {
        let app = mock_app()?;
        let window = WebviewWindowBuilder::new(&app, "main", Default::default()).build()?;

        for example in IPC_EXAMPLES {
            let command = format!("plugin:{PLUGIN_NAME}|{}", example.command);
            let reply = invoke(&window, &command, serde_json::from_str(example.args)?);

            assert_eq!(reply, Ok(serde_json::from_str(example.reply)?), "{command}");
        }
        Ok(())
    }

    /// The same calls are refused to a window no capability names: the permissions are enforced.
    ///
    /// Takes no argument and returns nothing. Errors when the app, its window or an example's JSON
    /// can't be built; panics when a command answers. Example:
    /// `cargo test application_commands_are_refused_without_permission`.
    #[test]
    fn application_commands_are_refused_without_permission() -> Result<(), Box<dyn Error>> {
        let app = mock_app()?;
        let window = WebviewWindowBuilder::new(&app, "other", Default::default()).build()?;

        for example in IPC_EXAMPLES {
            let command = format!("plugin:{PLUGIN_NAME}|{}", example.command);
            let reply = invoke(&window, &command, serde_json::from_str(example.args)?);

            assert!(
                matches!(&reply, Err(error) if error.to_string().contains("not allowed")),
                "{command}: {reply:?}"
            );
        }
        Ok(())
    }

    /// The updater plugin can read its configuration, which it does when the app starts, and
    /// its endpoints are HTTPS addresses of the update manifest. The configuration is the one the
    /// app is built with: `tauri.conf.json` and the application folder's.
    ///
    /// Takes no argument and returns nothing. Errors when the app can't be built or the plugin
    /// rejects its section; panics when an assertion fails. Example:
    /// `cargo test updater_configuration_is_accepted`.
    #[cfg(desktop)]
    #[test]
    fn updater_configuration_is_accepted() -> Result<(), Box<dyn Error>> {
        let app = mock_app()?;
        let section = app.config().plugins.0.get("updater").cloned();
        let updater: tauri_plugin_updater::Config =
            serde_json::from_value(section.ok_or("no plugins > updater section")?)?;

        assert!(!updater.endpoints.is_empty());
        for endpoint in &updater.endpoints {
            assert_eq!(endpoint.scheme(), "https");
            assert!(endpoint.path().ends_with("/latest.json"));
        }
        Ok(())
    }
}
