//! A destination that is a file on this computer (a shared folder, a mounted drive): the sync's
//! test destination, and a way to sync without a server.
//!
//! The file is replaced only once the new one is fully written (written beside it, then renamed),
//! and only if its version, its length and modification time, is still the one read. It is the one
//! component of the sync that writes a file outside the application's storage, which the file the
//! user chose is.
//!
//! Exports [`LocalFile`].

use std::path::PathBuf;

use super::{Destination, Remote};

/// A file on this computer: the destination of the tests, and of a shared folder.
pub struct LocalFile {
    path: PathBuf,
}

impl LocalFile {
    /// Creates the destination of a file, which need not exist.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::sync::local_file::LocalFile;
    /// let _destination = LocalFile::new(std::env::temp_dir().join("gorfou-sync-doc.json"));
    /// ```
    pub fn new(path: PathBuf) -> Self {
        Self { path }
    }

    /// The file's version: its length and modification time.
    fn version(&self) -> Option<String> {
        let meta = std::fs::metadata(&self.path).ok()?;
        let nanos = meta
            .modified()
            .ok()?
            .duration_since(std::time::UNIX_EPOCH)
            .ok()?
            .as_nanos();
        Some(format!("{}-{nanos}", meta.len()))
    }
}

impl Destination for LocalFile {
    fn test(&mut self) -> Result<(), String> {
        match self.path.parent() {
            Some(dir) if dir.is_dir() => Ok(()),
            _ => Err("the folder doesn't exist".to_string()),
        }
    }

    fn read(&mut self) -> Result<Option<Remote>, String> {
        match std::fs::read(&self.path) {
            Ok(bytes) => Ok(Some(Remote {
                bytes,
                version: self.version().unwrap_or_default(),
            })),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    fn write(&mut self, bytes: &[u8], expected: Option<&str>) -> Result<String, String> {
        if self.version().as_deref() != expected {
            return Err("the remote file changed during the sync".to_string());
        }
        let temporary = self.path.with_extension("part");
        std::fs::write(&temporary, bytes).map_err(|e| e.to_string())?;
        std::fs::rename(&temporary, &self.path).map_err(|e| e.to_string())?;
        self.version()
            .ok_or_else(|| "the file vanished".to_string())
    }
}
