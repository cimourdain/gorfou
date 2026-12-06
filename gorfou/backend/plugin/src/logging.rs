//! The application's logger: one for the backend and the frontend, whose level depends on the build
//! flavor.
//!
//! The flavor comes from the template's plugin configuration (`plugins > template > flavor` of the
//! Tauri configuration), which `gorfou/scripts/tauri.mjs` sets from its `--flavor`, the single
//! source of the flavor: `dev`, `local` or `release`. Without it, as under `cargo test`, the flavor
//! is `release`. The levels, from the least to the most detailed, are `error`, `warn`, `info`,
//! `debug` and `verbose` (`trace` in the `log` crate); the default is `verbose` in `dev`, `debug` in
//! `local` and `info` in `release`.
//!
//! Exports [`Config`], [`Flavor`], [`LevelSource`], [`ActiveLevel`] and [`Settings`], and
//! [`settings_from`], [`plugin`] and [`log_startup`], which the application's start (the host) calls.

use log::LevelFilter;
use serde::Deserialize;
use std::collections::HashMap;
use tauri::plugin::TauriPlugin;
use tauri::Runtime;

/// The template plugin's configuration, `plugins > template` of the Tauri configuration.
#[derive(Debug, Default, Clone, Deserialize)]
pub struct Config {
    /// The build flavor's name: `dev`, `local` or `release` (the default).
    #[serde(default)]
    pub flavor: Option<String>,
}

/// The build flavors, as `AppFlavor` of `gorfou/frontend/src/appFlavor.ts` names them.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Flavor {
    /// Built by CI.
    Release,
    /// Built on a developer's machine.
    Local,
    /// A development run.
    Dev,
}

impl Flavor {
    /// Reads a flavor's name.
    ///
    /// # Arguments
    ///
    /// * `name` - `release`, `local` or `dev`.
    ///
    /// # Returns
    ///
    /// The flavor, or `None` for any other name.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::logging::Flavor;
    ///
    /// assert_eq!(Flavor::from_name("dev"), Some(Flavor::Dev));
    /// assert_eq!(Flavor::from_name("prod"), None);
    /// ```
    pub fn from_name(name: &str) -> Option<Self> {
        match name {
            "release" => Some(Self::Release),
            "local" => Some(Self::Local),
            "dev" => Some(Self::Dev),
            _ => None,
        }
    }

    /// The flavor's name.
    ///
    /// # Returns
    ///
    /// `release`, `local` or `dev`.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::logging::Flavor;
    ///
    /// assert_eq!(Flavor::Local.name(), "local");
    /// ```
    pub fn name(self) -> &'static str {
        match self {
            Self::Release => "release",
            Self::Local => "local",
            Self::Dev => "dev",
        }
    }

    /// The level the flavor logs from by default.
    ///
    /// # Returns
    ///
    /// `Trace` (verbose) for dev, `Debug` for local and `Info` for release.
    ///
    /// # Examples
    ///
    /// ```
    /// use log::LevelFilter;
    /// use tauri_plugin_template::logging::Flavor;
    ///
    /// assert_eq!(Flavor::Dev.default_level(), LevelFilter::Trace);
    /// assert_eq!(Flavor::Release.default_level(), LevelFilter::Info);
    /// ```
    pub fn default_level(self) -> LevelFilter {
        match self {
            Self::Dev => LevelFilter::Trace,
            Self::Local => LevelFilter::Debug,
            Self::Release => LevelFilter::Info,
        }
    }
}

/// Where the active level comes from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LevelSource {
    /// The default of the build flavor.
    FlavorDefault,
}

/// The level the logger runs at, and where it comes from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ActiveLevel {
    /// The level: entries below it are not written.
    pub level: LevelFilter,
    /// Where it comes from.
    pub source: LevelSource,
}

/// Reads the flavor of a configuration.
///
/// # Arguments
///
/// * `config` - the template plugin's configuration.
///
/// # Returns
///
/// Its flavor, `release` when it has none or names an unknown one (logged as a warning).
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::logging::{flavor_of, Config, Flavor};
///
/// assert_eq!(flavor_of(&Config { flavor: Some("local".into()) }), Flavor::Local);
/// assert_eq!(flavor_of(&Config::default()), Flavor::Release);
/// ```
pub fn flavor_of(config: &Config) -> Flavor {
    match config.flavor.as_deref() {
        None => Flavor::Release,
        Some(name) => Flavor::from_name(name).unwrap_or_else(|| {
            eprintln!("Unknown flavor {name:?}: using release");
            Flavor::Release
        }),
    }
}

/// Decides the level the logger runs at.
///
/// # Arguments
///
/// * `flavor` - the build flavor.
///
/// # Returns
///
/// The flavor's default level and its source.
///
/// # Examples
///
/// ```
/// use log::LevelFilter;
/// use tauri_plugin_template::logging::{active_level, Flavor};
///
/// assert_eq!(active_level(Flavor::Local).level, LevelFilter::Debug);
/// ```
pub fn active_level(flavor: Flavor) -> ActiveLevel {
    ActiveLevel {
        level: flavor.default_level(),
        source: LevelSource::FlavorDefault,
    }
}

/// What the logger runs with: the flavor and the level it decides.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Settings {
    /// The build flavor.
    pub flavor: Flavor,
    /// The active level and its source.
    pub active: ActiveLevel,
}

/// Reads the logger's settings from the `plugins` of the Tauri configuration.
///
/// # Arguments
///
/// * `plugins` - the configuration's `plugins` entries, by plugin name.
///
/// # Returns
///
/// The settings of the flavor named by `template.flavor`: `release` when there is none, or when
/// the entry can't be read (a warning is printed, since no logger exists yet).
///
/// # Examples
///
/// ```
/// use std::collections::HashMap;
/// use log::LevelFilter;
/// use tauri_plugin_template::logging::settings_from;
///
/// let mut plugins = HashMap::new();
/// plugins.insert("template".to_owned(), serde_json::json!({ "flavor": "dev" }));
/// assert_eq!(settings_from(&plugins).active.level, LevelFilter::Trace);
/// assert_eq!(settings_from(&HashMap::new()).active.level, LevelFilter::Info);
/// ```
pub fn settings_from(plugins: &HashMap<String, serde_json::Value>) -> Settings {
    let config = match plugins.get("template") {
        None => Config::default(),
        Some(value) => serde_json::from_value(value.clone()).unwrap_or_else(|error| {
            eprintln!("Unreadable plugins.template configuration, using the defaults: {error}");
            Config::default()
        }),
    };
    let flavor = flavor_of(&config);
    Settings {
        flavor,
        active: active_level(flavor),
    }
}

/// Builds the logger plugin.
///
/// Entries of the backend and of the frontend go through `tauri-plugin-log`: a timestamp, a source
/// (its target), a level and a message, written to the standard output and to the log file of the
/// application. An entry below the active level is not written.
///
/// Register it with `tauri::Builder::plugin`, not from another plugin's setup: Tauri holds the
/// plugins' lock then, and the application never starts.
///
/// # Arguments
///
/// * `settings` - the logger's settings.
///
/// # Returns
///
/// The plugin. It cannot fail itself: registering it fails when a logger is already set.
///
/// # Examples
///
/// ```text
/// tauri::Builder::default().plugin(logging::plugin(&settings))
/// ```
pub fn plugin<R: Runtime>(settings: &Settings) -> TauriPlugin<R> {
    tauri_plugin_log::Builder::new()
        .level(settings.active.level)
        .build()
}

/// Logs the level the logger runs at, and where it comes from. Call it once the logger is
/// registered.
///
/// # Arguments
///
/// * `settings` - the logger's settings.
///
/// # Returns
///
/// Nothing.
///
/// # Examples
///
/// ```text
/// logging::log_startup(&settings);
/// ```
pub fn log_startup(settings: &Settings) {
    let source = match settings.active.source {
        LevelSource::FlavorDefault => {
            format!("the default of the {} flavor", settings.flavor.name())
        }
    };
    log::info!("Logging at the {} level, {source}", settings.active.level);
}

#[cfg(test)]
mod tests {
    //! Tests of the flavors and their default levels.

    use super::{active_level, flavor_of, settings_from, Config, Flavor, LevelSource};
    use log::LevelFilter;
    use std::collections::HashMap;

    /// Each flavor logs from its own level: verbose in dev, debug in local, info in release.
    ///
    /// Takes no argument, returns nothing and panics when an assertion fails. Example:
    /// `cargo test default_levels_follow_the_flavor`.
    #[test]
    fn default_levels_follow_the_flavor() {
        assert_eq!(active_level(Flavor::Dev).level, LevelFilter::Trace);
        assert_eq!(active_level(Flavor::Local).level, LevelFilter::Debug);
        assert_eq!(active_level(Flavor::Release).level, LevelFilter::Info);
        assert_eq!(active_level(Flavor::Dev).source, LevelSource::FlavorDefault);
    }

    /// The configuration names the flavor; a missing or unknown one is the release.
    ///
    /// Takes no argument, returns nothing and panics when an assertion fails. Example:
    /// `cargo test config_names_the_flavor`.
    #[test]
    fn config_names_the_flavor() {
        for flavor in [Flavor::Dev, Flavor::Local, Flavor::Release] {
            let config = Config {
                flavor: Some(flavor.name().to_owned()),
            };
            assert_eq!(flavor_of(&config), flavor);
        }
        assert_eq!(flavor_of(&Config::default()), Flavor::Release);
        assert_eq!(
            flavor_of(&Config {
                flavor: Some("prod".into())
            }),
            Flavor::Release
        );
    }

    /// The settings come from the `plugins` entries: the named flavor, else the release; an
    /// unreadable entry is the release too.
    ///
    /// Takes no argument, returns nothing and panics when an assertion fails. Example:
    /// `cargo test settings_come_from_the_plugins_entries`.
    #[test]
    fn settings_come_from_the_plugins_entries() {
        let from = |value: serde_json::Value| {
            let mut plugins = HashMap::new();
            plugins.insert("template".to_owned(), value);
            settings_from(&plugins)
        };
        assert_eq!(
            from(serde_json::json!({ "flavor": "local" })).flavor,
            Flavor::Local
        );
        assert_eq!(
            from(serde_json::json!({ "flavor": 3 })).flavor,
            Flavor::Release
        );
        assert_eq!(from(serde_json::json!(null)).flavor, Flavor::Release);
        assert_eq!(settings_from(&HashMap::new()).flavor, Flavor::Release);
    }

    /// The configuration reads from the JSON Tauri gives it, a missing field included.
    ///
    /// Takes no argument, returns nothing and panics when an assertion fails. Example:
    /// `cargo test config_deserializes`.
    #[test]
    fn config_deserializes() {
        let config: Config = serde_json::from_str(r#"{ "flavor": "dev" }"#).expect("config");
        assert_eq!(config.flavor.as_deref(), Some("dev"));
        let empty: Config = serde_json::from_str("{}").expect("config");
        assert_eq!(empty.flavor, None);
    }
}
