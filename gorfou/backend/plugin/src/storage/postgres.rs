//! The PostgreSQL implementation of [`Storage`], behind the `postgres` feature: the same two
//! tables as SQLite's, on a server, over TLS.
//!
//! The server's password is never read from a file of the repository or the build: the caller gives
//! it to [`PostgresStorage::connect`], typically from an environment variable or, once Story CPP
//! provides it, the encrypted store. It is never logged ([`PostgresConfig`] has no password, and its
//! `Debug` is the whole of its content). Connections use TLS unless the configuration explicitly
//! allows plain connections for a local server. Every query is parameterized.
//!
//! Exports [`PostgresConfig`], [`PostgresStorage`].

use std::sync::Arc;

use postgres::config::SslMode;
use postgres::{Client, NoTls};
use tokio_postgres_rustls::MakeRustlsConnect;

use super::{Deletion, Element, Snapshot, Storage, StorageError};

/// Where the server is and how to reach it; the password is not part of it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PostgresConfig {
    /// The server's host name.
    pub host: String,
    /// Its port, usually 5432.
    pub port: u16,
    /// The database's name.
    pub database: String,
    /// The user.
    pub user: String,
    /// Allows an unencrypted connection, for a server on this machine only. Refused for any other
    /// host.
    pub allow_plain_for_local: bool,
}

/// Stores a [`Snapshot`] on a PostgreSQL server; a write is one transaction.
pub struct PostgresStorage {
    client: Client,
}

/// Turns a PostgreSQL error into the storage's, without the password (the driver never includes it).
fn unavailable(error: postgres::Error) -> StorageError {
    StorageError::Unavailable(error.to_string())
}

/// Tells whether a host is this machine.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::storage::postgres::is_local;
/// assert!(is_local("localhost") && is_local("127.0.0.1"));
/// assert!(!is_local("db.example.com"));
/// ```
pub fn is_local(host: &str) -> bool {
    matches!(host, "localhost" | "127.0.0.1" | "::1")
}

impl PostgresStorage {
    /// Connects, over TLS unless the configuration allows a plain local connection, and creates the
    /// tables when missing.
    ///
    /// # Arguments
    ///
    /// * `config` - where the server is.
    /// * `password` - the server's password, kept out of every log.
    ///
    /// # Errors
    ///
    /// [`StorageError::Unavailable`] when the server can't be reached, refuses the password or the
    /// TLS handshake, or when a plain connection is asked for a non-local host. Nothing is changed.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::storage::postgres::{PostgresConfig, PostgresStorage};
    /// let config = PostgresConfig { host: "db.example.com".into(), port: 5432,
    ///     database: "app".into(), user: "app".into(), allow_plain_for_local: true };
    /// // A plain connection is refused for a remote host, before any connection is made.
    /// assert!(PostgresStorage::connect(&config, "secret").is_err());
    /// ```
    pub fn connect(config: &PostgresConfig, password: &str) -> Result<Self, StorageError> {
        log::debug!(
            "Connecting to the PostgreSQL server {}:{}",
            config.host,
            config.port
        );
        let mut settings = postgres::Config::new();
        settings
            .host(&config.host)
            .port(config.port)
            .dbname(&config.database)
            .user(&config.user)
            .password(password)
            .connect_timeout(std::time::Duration::from_secs(10));
        let plain = config.allow_plain_for_local && is_local(&config.host);
        if config.allow_plain_for_local && !is_local(&config.host) {
            return Err(StorageError::Unavailable(format!(
                "a plain connection is only allowed for a local server, not {}",
                config.host
            )));
        }
        let client = if plain {
            log::warn!("Connecting to the local server without TLS");
            settings.ssl_mode(SslMode::Disable);
            settings.connect(NoTls)
        } else {
            settings.ssl_mode(SslMode::Require);
            // The ring provider is the one without a C++ build step; its post-quantum note is
            // about key exchange groups the server side decides.
            #[allow(deprecated)]
            let provider = rustls::crypto::ring::default_provider();
            let mut roots = rustls::RootCertStore::empty();
            roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
            let tls = rustls::ClientConfig::builder_with_provider(Arc::new(provider))
                .with_safe_default_protocol_versions()
                .map_err(|e| StorageError::Unavailable(e.to_string()))?
                .with_root_certificates(roots)
                .with_no_client_auth();
            settings.connect(MakeRustlsConnect::new(tls))
        }
        .map_err(unavailable)?;
        let mut storage = Self { client };
        storage
            .client
            .batch_execute(
                "CREATE TABLE IF NOT EXISTS elements (
                     id TEXT PRIMARY KEY, title TEXT NOT NULL,
                     content TEXT NOT NULL, modified BIGINT NOT NULL, position SERIAL);
                 CREATE TABLE IF NOT EXISTS deletions (
                     id TEXT PRIMARY KEY, deleted BIGINT NOT NULL);",
            )
            .map_err(unavailable)?;
        log::info!("Connected to the PostgreSQL server");
        Ok(storage)
    }
}

impl Storage for PostgresStorage {
    /// Reads both tables; a row whose content isn't JSON is a mismatch.
    fn read(&mut self) -> Result<Snapshot, StorageError> {
        log::debug!("Reading the PostgreSQL database");
        let mut elements = Vec::new();
        for row in self
            .client
            .query(
                "SELECT id, title, content, modified FROM elements ORDER BY position",
                &[],
            )
            .map_err(unavailable)?
        {
            let id: String = row.get(0);
            let content: String = row.get(2);
            let values = serde_json::from_str(&content)
                .map_err(|e| StorageError::Mismatch(format!("element \"{id}\": {e}")))?;
            elements.push(Element {
                id,
                title: row.get(1),
                values,
                modified: row.get(3),
            });
        }
        let deletions = self
            .client
            .query("SELECT id, deleted FROM deletions ORDER BY id", &[])
            .map_err(unavailable)?
            .iter()
            .map(|row| Deletion {
                id: row.get(0),
                deleted: row.get(1),
            })
            .collect();
        Ok(Snapshot {
            elements,
            deletions,
        })
    }

    /// Replaces both tables in one transaction.
    fn write(&mut self, snapshot: &Snapshot) -> Result<(), StorageError> {
        log::debug!("Writing the PostgreSQL database");
        let mut transaction = self.client.transaction().map_err(unavailable)?;
        transaction
            .execute("DELETE FROM elements", &[])
            .map_err(unavailable)?;
        transaction
            .execute("DELETE FROM deletions", &[])
            .map_err(unavailable)?;
        for element in &snapshot.elements {
            let content = serde_json::to_string(&element.values)
                .map_err(|e| StorageError::Unavailable(e.to_string()))?;
            transaction
                .execute(
                    "INSERT INTO elements (id, title, content, modified) VALUES ($1, $2, $3, $4)",
                    &[&element.id, &element.title, &content, &element.modified],
                )
                .map_err(unavailable)?;
        }
        for deletion in &snapshot.deletions {
            transaction
                .execute(
                    "INSERT INTO deletions (id, deleted) VALUES ($1, $2)",
                    &[&deletion.id, &deletion.deleted],
                )
                .map_err(unavailable)?;
        }
        transaction.commit().map_err(unavailable)
    }
}

#[cfg(test)]
mod tests {
    //! The PostgreSQL implementation passes the same contract as the others, against a disposable
    //! server named by `GORFOU_TEST_POSTGRES` (`host:port:database:user:password`); without it the
    //! test is skipped with a message.

    use super::*;
    use crate::storage::tests::contract;

    /// The connection of the test server, if any.
    fn server() -> Option<(PostgresConfig, String)> {
        let spec = std::env::var("GORFOU_TEST_POSTGRES").ok()?;
        let parts: Vec<&str> = spec.splitn(5, ':').collect();
        let [host, port, database, user, password] = parts.as_slice() else {
            return None;
        };
        let config = PostgresConfig {
            host: host.to_string(),
            port: port.parse().ok()?,
            database: database.to_string(),
            user: user.to_string(),
            allow_plain_for_local: true,
        };
        Some((config, password.to_string()))
    }

    /// The contract holds over a real server.
    #[test]
    fn postgres_storage_honours_the_contract() {
        let Some((config, password)) = server() else {
            eprintln!("SKIPPED: GORFOU_TEST_POSTGRES is not set, no PostgreSQL server to test");
            return;
        };
        contract(|snapshot| {
            let mut storage = PostgresStorage::connect(&config, &password).expect("connects");
            storage.write(&snapshot).expect("writes");
            Box::new(storage)
        });
    }

    /// The password protection hides titles and values on the server and restores them.
    #[test]
    fn postgres_storage_is_protected_by_the_password() {
        let Some((config, password)) = server() else {
            eprintln!("SKIPPED: GORFOU_TEST_POSTGRES is not set, no PostgreSQL server to test");
            return;
        };
        let dir = std::env::temp_dir().join(format!("gorfou-postgres-enc-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        crate::storage::encrypted::protection_holds(
            || Box::new(PostgresStorage::connect(&config, &password).expect("connects")),
            &dir,
        );
        let _ = std::fs::remove_dir_all(dir);
    }

    /// An unreachable server is an error, not a panic or a loss.
    #[test]
    fn unreachable_server_is_an_error() {
        let config = PostgresConfig {
            host: "127.0.0.1".into(),
            port: 1,
            database: "none".into(),
            user: "none".into(),
            allow_plain_for_local: true,
        };
        assert!(matches!(
            PostgresStorage::connect(&config, "x"),
            Err(StorageError::Unavailable(_))
        ));
    }

    /// A plain connection is refused for a remote host, before any connection is made.
    #[test]
    fn plain_connection_is_refused_for_a_remote_host() {
        let config = PostgresConfig {
            host: "db.example.com".into(),
            port: 5432,
            database: "a".into(),
            user: "a".into(),
            allow_plain_for_local: true,
        };
        let error = PostgresStorage::connect(&config, "x")
            .err()
            .expect("refused");
        assert!(error.to_string().contains("local"));
    }
}
