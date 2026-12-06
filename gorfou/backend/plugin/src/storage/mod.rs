//! The template's storage components: the interface any database implements, the structure the
//! application declares, and the single layer ([`Database`]) every read and write goes through.
//!
//! The application folder chooses the database and gives the [`Structure`] and the mock elements;
//! no attribute name appears here. [`Database`] is the one place that validates content against the
//! structure, seeds an empty database, stamps modification dates and records deletions, so that
//! Story CPP can add encryption there for every implementation (see the architecture page).
//!
//! Exports [`Structure`], [`Attribute`], [`AttributeType`], [`Element`], [`Deletion`], [`Snapshot`],
//! [`Storage`], [`StorageError`], [`Database`], [`DatabaseState`] and the [`json`] module, with the optional `sqlite` and `postgres` ones.

use std::collections::BTreeMap;
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub mod encrypted;
pub mod json;
#[cfg(feature = "postgres")]
pub mod postgres;
#[cfg(feature = "sqlite")]
pub mod sqlite;

/// The type of an attribute's values.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AttributeType {
    /// A string.
    Text,
    /// A JSON number.
    Number,
    /// `true` or `false`.
    Boolean,
    /// A string holding a date, such as `2026-12-06`.
    Date,
    /// A list of image addresses (strings), shown by the List page as a carousel.
    Images,
}

/// One attribute of the application's elements.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Attribute {
    /// Its key in an element's values.
    pub key: String,
    /// Its label, as the pages show it.
    pub label: String,
    /// The type of its values.
    #[serde(rename = "type")]
    pub kind: AttributeType,
}

/// The data structure of the application, declared once in its folder and read by the frontend and
/// the backend: the elements' title and their other attributes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Structure {
    /// The label of the element's title.
    #[serde(rename = "titleLabel")]
    pub title_label: String,
    /// The attributes besides the identifier and the title.
    pub attributes: Vec<Attribute>,
}

/// An element of the list, as stored.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Element {
    /// Its stable identifier.
    pub id: String,
    /// Its title.
    pub title: String,
    /// Its attributes' values, by key; an attribute may be missing.
    #[serde(default)]
    pub values: BTreeMap<String, Value>,
    /// When it was last modified, in milliseconds since the Unix epoch, set by [`Database`].
    #[serde(default)]
    pub modified: i64,
}

/// The record of a deleted element, kept for Story SYN's merge.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Deletion {
    /// The identifier the element had.
    pub id: String,
    /// When it was deleted, in milliseconds since the Unix epoch.
    pub deleted: i64,
}

/// Everything a database holds.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Snapshot {
    /// The elements.
    #[serde(default)]
    pub elements: Vec<Element>,
    /// The deleted elements' records.
    #[serde(default)]
    pub deletions: Vec<Deletion>,
}

/// What can go wrong in the storage.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum StorageError {
    /// The database could not be read or written; nothing was changed.
    #[error("the database is not available: {0}")]
    Unavailable(String),
    /// The stored data, or an element, doesn't match the structure; nothing was changed.
    #[error("the data does not match the structure: {0}")]
    Mismatch(String),
    /// The data is encrypted and the password was not entered yet; nothing was changed.
    #[error("the data is locked: enter the password")]
    Locked,
}

/// The interface any database implements: it stores a [`Snapshot`] and knows nothing of the
/// structure, the dates or the encryption, which [`Database`] handles above it.
pub trait Storage: Send {
    /// Reads everything.
    ///
    /// # Errors
    ///
    /// [`StorageError::Unavailable`] when the database can't be read, [`StorageError::Mismatch`]
    /// when its content can't be understood; it is never changed then.
    fn read(&mut self) -> Result<Snapshot, StorageError>;

    /// Replaces everything with `snapshot`, all or nothing.
    ///
    /// # Errors
    ///
    /// [`StorageError::Unavailable`] when the database can't be written; it keeps its content.
    fn write(&mut self, snapshot: &Snapshot) -> Result<(), StorageError>;
}

/// The single layer over a [`Storage`]: validates against the [`Structure`], seeds, stamps dates and
/// records deletions.
pub struct Database {
    structure: Structure,
    storage: Box<dyn Storage>,
    /// The mocks still to seed when opening waited for the password; `None` once opened.
    pending: Option<Vec<Element>>,
}

/// The database in the application's state, which the commands read.
pub type DatabaseState = Mutex<Database>;

/// Checks one element against the structure.
///
/// # Errors
///
/// [`StorageError::Mismatch`] naming the element and the attribute at fault.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::storage::{validate_element, Element, Structure};
/// let structure: Structure =
///     serde_json::from_str(r#"{"titleLabel":"Name","attributes":[]}"#).unwrap();
/// let element = Element { id: "a".into(), title: "A".into(), values: Default::default(), modified: 0 };
/// assert!(validate_element(&structure, &element).is_ok());
/// ```
pub fn validate_element(structure: &Structure, element: &Element) -> Result<(), StorageError> {
    if element.id.trim().is_empty() || element.title.trim().is_empty() {
        return Err(StorageError::Mismatch(format!(
            "element \"{}\" needs an id and a title",
            element.id
        )));
    }
    for (key, value) in &element.values {
        let Some(attribute) = structure.attributes.iter().find(|a| &a.key == key) else {
            return Err(StorageError::Mismatch(format!(
                "element \"{}\" has the unknown attribute \"{key}\"",
                element.id
            )));
        };
        let fits = match attribute.kind {
            AttributeType::Text | AttributeType::Date => value.is_string(),
            AttributeType::Number => value.is_number(),
            AttributeType::Images => value
                .as_array()
                .is_some_and(|items| items.iter().all(Value::is_string)),
            AttributeType::Boolean => value.is_boolean(),
        };
        if !(fits || value.is_null()) {
            return Err(StorageError::Mismatch(format!(
                "attribute \"{key}\" of element \"{}\" is not of type {:?}",
                element.id, attribute.kind
            )));
        }
    }
    Ok(())
}

/// The current time in milliseconds since the Unix epoch.
fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| i64::try_from(d.as_millis()).unwrap_or(i64::MAX))
        .unwrap_or(0)
}

impl Database {
    /// Opens the database: reads it, checks every element against the structure, and writes the
    /// mock elements when it is empty (existing data is never overwritten).
    ///
    /// # Arguments
    ///
    /// * `structure` - the application's structure.
    /// * `storage` - the implementation it chose.
    /// * `mocks` - the elements to seed an empty database with.
    ///
    /// # Errors
    ///
    /// [`StorageError::Mismatch`] when stored data or a mock doesn't match the structure (the
    /// database is left as it was), [`StorageError::Unavailable`] when it can't be read or written.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::storage::{json::JsonStorage, Database, Structure};
    /// let structure: Structure =
    ///     serde_json::from_str(r#"{"titleLabel":"Name","attributes":[]}"#).unwrap();
    /// let path = std::env::temp_dir().join("gorfou-doc-open.json");
    /// # let _ = std::fs::remove_file(&path);
    /// let mut database = Database::open(structure, Box::new(JsonStorage::new(path.clone())), vec![]).unwrap();
    /// assert!(database.list().unwrap().is_empty());
    /// # let _ = std::fs::remove_file(&path);
    /// ```
    pub fn open(
        structure: Structure,
        storage: Box<dyn Storage>,
        mocks: Vec<Element>,
    ) -> Result<Self, StorageError> {
        log::debug!("Opening the database");
        let mut database = Self {
            structure,
            storage,
            pending: Some(mocks),
        };
        match database.ensure_open() {
            // Encrypted and not unlocked yet: the first use after the unlock opens it.
            Ok(()) | Err(StorageError::Locked) => Ok(database),
            Err(e) => Err(e),
        }
    }

    /// Finishes opening: reads, checks every element and seeds an empty database. It does nothing
    /// once done, and fails with [`StorageError::Locked`] while the password is not entered.
    fn ensure_open(&mut self) -> Result<(), StorageError> {
        let Some(mocks) = self.pending.take() else {
            return Ok(());
        };
        let result = self.seed(&mocks);
        if result.is_err() {
            self.pending = Some(mocks);
        }
        result
    }

    /// Reads, checks and seeds: the work of opening.
    fn seed(&mut self, mocks: &[Element]) -> Result<(), StorageError> {
        let snapshot = self.storage.read()?;
        for element in &snapshot.elements {
            validate_element(&self.structure, element)?;
        }
        if snapshot.elements.is_empty() && snapshot.deletions.is_empty() {
            for mock in mocks {
                validate_element(&self.structure, mock)?;
            }
            log::info!("Seeding the empty database with {} element(s)", mocks.len());
            let stamp = now_millis();
            let elements = mocks
                .iter()
                .cloned()
                .map(|e| Element {
                    modified: stamp,
                    ..e
                })
                .collect();
            self.storage.write(&Snapshot {
                elements,
                deletions: vec![],
            })?;
        } else {
            log::debug!("The database holds {} element(s)", snapshot.elements.len());
        }
        Ok(())
    }

    /// Rewrites everything as the protection now asks (sealed or in clear), reading it first.
    ///
    /// # Errors
    ///
    /// [`StorageError::Locked`] or those of the storage; nothing changes on failure.
    pub fn rewrite(&mut self) -> Result<(), StorageError> {
        self.ensure_open()?;
        let snapshot = self.storage.read()?;
        self.storage.write(&snapshot)
    }

    /// Lists every element.
    ///
    /// # Errors
    ///
    /// Those of [`Storage::read`].
    ///
    /// # Examples
    ///
    /// See [`Database::open`].
    pub fn list(&mut self) -> Result<Vec<Element>, StorageError> {
        self.ensure_open()?;
        log::debug!("Listing the elements");
        Ok(self.storage.read()?.elements)
    }

    /// Adds or replaces an element, stamping its modification date.
    ///
    /// # Errors
    ///
    /// [`StorageError::Mismatch`] when it doesn't match the structure, or those of the storage.
    ///
    /// # Examples
    ///
    /// ```
    /// use tauri_plugin_template::storage::{json::JsonStorage, Database, Element, Structure};
    /// let structure: Structure =
    ///     serde_json::from_str(r#"{"titleLabel":"Name","attributes":[]}"#).unwrap();
    /// let path = std::env::temp_dir().join("gorfou-doc-save.json");
    /// # let _ = std::fs::remove_file(&path);
    /// let mut database = Database::open(structure, Box::new(JsonStorage::new(path.clone())), vec![]).unwrap();
    /// database.save(Element { id: "a".into(), title: "A".into(), values: Default::default(), modified: 0 }).unwrap();
    /// assert_eq!(database.list().unwrap().len(), 1);
    /// # let _ = std::fs::remove_file(&path);
    /// ```
    pub fn save(&mut self, element: Element) -> Result<(), StorageError> {
        self.ensure_open()?;
        validate_element(&self.structure, &element)?;
        log::debug!("Saving an element");
        let mut snapshot = self.storage.read()?;
        let element = Element {
            modified: now_millis(),
            ..element
        };
        snapshot.deletions.retain(|d| d.id != element.id);
        match snapshot.elements.iter_mut().find(|e| e.id == element.id) {
            Some(existing) => *existing = element,
            None => snapshot.elements.push(element),
        }
        self.storage.write(&snapshot)
    }

    /// Deletes an element and records the deletion. Deleting an unknown id changes nothing.
    ///
    /// # Errors
    ///
    /// Those of the storage.
    ///
    /// # Examples
    ///
    /// See the tests of this module.
    pub fn delete(&mut self, id: &str) -> Result<(), StorageError> {
        self.ensure_open()?;
        log::debug!("Deleting an element");
        let mut snapshot = self.storage.read()?;
        let before = snapshot.elements.len();
        snapshot.elements.retain(|e| e.id != id);
        if snapshot.elements.len() == before {
            return Ok(());
        }
        snapshot.deletions.push(Deletion {
            id: id.to_string(),
            deleted: now_millis(),
        });
        self.storage.write(&snapshot)
    }

    /// Reads everything the database holds: the elements and the records of deleted elements, with
    /// their identifiers and modification dates, as an export carries them.
    ///
    /// # Errors
    ///
    /// Those of [`Storage::read`].
    ///
    /// # Examples
    ///
    /// See the tests of this module.
    pub fn snapshot(&mut self) -> Result<Snapshot, StorageError> {
        self.ensure_open()?;
        log::debug!("Reading the whole database");
        self.storage.read()
    }

    /// Replaces everything with a snapshot, keeping each element's identifier and modification date
    /// (which a merge needs). Every element is checked against the structure first: the database is
    /// left as it was when one doesn't match, an identifier is used twice, or `dry_run` is set.
    ///
    /// # Arguments
    ///
    /// * `snapshot` - the elements and deletion records to hold from now on.
    /// * `dry_run` - only check the snapshot.
    ///
    /// # Errors
    ///
    /// [`StorageError::Mismatch`] when the snapshot is invalid, or those of [`Storage::write`].
    ///
    /// # Examples
    ///
    /// See the tests of this module.
    pub fn replace_all(&mut self, snapshot: Snapshot, dry_run: bool) -> Result<(), StorageError> {
        self.ensure_open()?;
        let mut seen = std::collections::BTreeSet::new();
        for element in &snapshot.elements {
            validate_element(&self.structure, element)?;
            if !seen.insert(element.id.as_str()) {
                return Err(StorageError::Mismatch(format!(
                    "the element {} appears twice",
                    element.id
                )));
            }
        }
        if dry_run {
            log::debug!("The snapshot is valid");
            return Ok(());
        }
        log::info!(
            "Replacing the database with {} element(s)",
            snapshot.elements.len()
        );
        self.storage.write(&snapshot)
    }

    /// Lists the records of deleted elements.
    ///
    /// # Errors
    ///
    /// Those of [`Storage::read`].
    ///
    /// # Examples
    ///
    /// See the tests of this module.
    pub fn deletions(&mut self) -> Result<Vec<Deletion>, StorageError> {
        self.ensure_open()?;
        Ok(self.storage.read()?.deletions)
    }
}

#[cfg(test)]
pub(crate) mod tests {
    //! Tests of the layer over the JSON implementation and over a second, in-memory one.

    use super::*;

    /// A second implementation, in memory, to run the same tests over.
    pub struct MemoryStorage(pub Snapshot);

    impl Storage for MemoryStorage {
        fn read(&mut self) -> Result<Snapshot, StorageError> {
            Ok(self.0.clone())
        }
        fn write(&mut self, snapshot: &Snapshot) -> Result<(), StorageError> {
            self.0 = snapshot.clone();
            Ok(())
        }
    }

    /// A structure with one text and one number attribute.
    pub fn structure() -> Structure {
        serde_json::from_str(
            r#"{"titleLabel":"Name","attributes":[
                {"key":"owner","label":"Owner","type":"text"},
                {"key":"size","label":"Size","type":"number"}]}"#,
        )
        .expect("a valid structure")
    }

    /// An element with the given id and an owner.
    pub fn element(id: &str) -> Element {
        let mut values = BTreeMap::new();
        values.insert("owner".to_string(), Value::from("Ada"));
        Element {
            id: id.into(),
            title: format!("Title {id}"),
            values,
            modified: 0,
        }
    }

    /// Runs the whole contract over one implementation.
    pub fn contract(make: impl Fn(Snapshot) -> Box<dyn Storage>) {
        // Seeding fills an empty database once.
        let mut db = Database::open(
            structure(),
            make(Snapshot::default()),
            vec![element("a"), element("b")],
        )
        .expect("opens");
        assert_eq!(db.list().expect("lists").len(), 2);
        assert!(db.list().expect("lists").iter().all(|e| e.modified > 0));

        // Existing data is never overwritten by the mocks.
        let existing = Snapshot {
            elements: vec![element("z")],
            deletions: vec![],
        };
        let mut db =
            Database::open(structure(), make(existing), vec![element("a")]).expect("opens");
        assert_eq!(db.list().expect("lists")[0].id, "z");

        // A mismatch fails without touching the data.
        let mut bad = element("bad");
        bad.values.insert("size".into(), Value::from("big"));
        let stored = Snapshot {
            elements: vec![bad],
            deletions: vec![],
        };
        let error = Database::open(structure(), make(stored), vec![])
            .err()
            .expect("fails");
        assert!(matches!(error, StorageError::Mismatch(_)));

        // Saving stamps the date, deleting records the deletion.
        let mut db = Database::open(structure(), make(Snapshot::default()), vec![]).expect("opens");
        db.save(element("a")).expect("saves");
        db.save(element("a")).expect("replaces");
        assert_eq!(db.list().expect("lists").len(), 1);
        db.delete("a").expect("deletes");
        assert!(db.list().expect("lists").is_empty());
        assert_eq!(db.deletions().expect("reads")[0].id, "a");
        db.save(element("a")).expect("saves again");
        assert!(db.deletions().expect("reads").is_empty());

        // A snapshot replaces everything, keeping dates; an invalid one changes nothing.
        let mut kept = element("k");
        kept.modified = 42;
        let wanted = Snapshot {
            elements: vec![kept.clone()],
            deletions: vec![Deletion {
                id: "gone".into(),
                deleted: 7,
            }],
        };
        db.replace_all(wanted.clone(), true).expect("checks");
        assert_eq!(db.list().expect("lists")[0].id, "a");
        db.replace_all(wanted.clone(), false).expect("replaces");
        assert_eq!(db.snapshot().expect("reads"), wanted);
        let mut wrong = element("w");
        wrong.values.insert("size".into(), Value::from("big"));
        let twice = Snapshot {
            elements: vec![element("t"), element("t")],
            deletions: vec![],
        };
        for invalid in [
            Snapshot {
                elements: vec![wrong],
                deletions: vec![],
            },
            twice,
        ] {
            assert!(matches!(
                db.replace_all(invalid, false),
                Err(StorageError::Mismatch(_))
            ));
            assert_eq!(db.snapshot().expect("reads"), wanted);
        }
    }

    /// The contract holds over the in-memory implementation.
    #[test]
    fn memory_storage_honours_the_contract() {
        contract(|snapshot| Box::new(MemoryStorage(snapshot)));
    }

    /// An images attribute holds a list of strings.
    #[test]
    fn images_must_be_a_list_of_strings() {
        let structure: Structure = serde_json::from_str(
            r#"{"titleLabel":"Name","attributes":[{"key":"pics","label":"Pictures","type":"images"}]}"#,
        )
        .expect("valid");
        let mut e = element("a");
        e.values.clear();
        e.values
            .insert("pics".into(), serde_json::json!(["a.png", "b.png"]));
        assert!(validate_element(&structure, &e).is_ok());
        e.values
            .insert("pics".into(), serde_json::json!(["a.png", 3]));
        assert!(validate_element(&structure, &e).is_err());
        e.values.insert("pics".into(), Value::from("a.png"));
        assert!(validate_element(&structure, &e).is_err());
    }

    /// An unknown attribute is refused.
    #[test]
    fn unknown_attribute_is_a_mismatch() {
        let mut e = element("a");
        e.values.insert("nope".into(), Value::from(1));
        assert!(matches!(
            validate_element(&structure(), &e),
            Err(StorageError::Mismatch(_))
        ));
    }
}
