//! The merge of two copies of the same items, which Sync runs on every kind of data (the presets,
//! the custom themes, the application's elements).
//!
//! Every item has a stable `id`, a modification date and a content; a deleted one leaves a record
//! with its deletion date. The merge combines both sides item by item:
//!
//! - an item on one side only is kept (and added to the other);
//! - an item changed on both sides: **the newest change wins**, ties are broken by the content so
//!   that both computers choose the same; the version that lost is **set aside**, to be restored;
//! - an item against a deletion: the later of the two wins, so **a deletion against a later change
//!   keeps the item**; a deleted version is set aside too;
//! - a date later than a day from now is a clock gone wrong and is brought back to now; deletion
//!   records older than [`KEEP_DELETIONS_MS`] are forgotten.
//!
//! The merge is a pure function: merging its result with either side again changes nothing, and two
//! computers merging in turn end with the same content.
//!
//! Exports [`Item`], [`Deleted`], [`Side`], [`SetAside`], [`Merged`], [`merge`] and the constants.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// How long a deletion record is kept: 90 days.
pub const KEEP_DELETIONS_MS: i64 = 90 * 86_400_000;
/// How far in the future a date may be before it is taken for a wrong clock: one day.
pub const CLOCK_SKEW_MS: i64 = 86_400_000;

/// One item.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Item {
    /// Its stable identifier.
    pub id: String,
    /// When it was last modified, in milliseconds since the Unix epoch.
    pub modified: i64,
    /// Its content.
    pub data: Value,
}

/// The record of a deleted item.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Deleted {
    /// The identifier the item had.
    pub id: String,
    /// When it was deleted.
    pub deleted: i64,
}

/// What one side holds of one kind of data.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Side {
    /// The items.
    pub items: Vec<Item>,
    /// The deletion records.
    pub deletions: Vec<Deleted>,
}

/// A version the merge did not keep, which the user can restore.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetAside {
    /// The kind of data: "presets", "customThemes" or "data".
    pub kind: String,
    /// Which side it came from: "local" or "remote".
    pub side: String,
    /// Why it was set aside.
    pub reason: String,
    /// When the merge set it aside.
    pub when: i64,
    /// The version itself.
    pub item: Item,
}

/// The result of a merge.
#[derive(Debug, Clone, PartialEq)]
pub struct Merged {
    /// What both sides hold from now on.
    pub side: Side,
    /// The versions that were not kept.
    pub set_aside: Vec<SetAside>,
    /// The merged content differs from the local side.
    pub local_changed: bool,
    /// The merged content differs from the remote side.
    pub remote_changed: bool,
}

/// What one side knows of an identifier.
enum Known<'a> {
    Item(&'a Item),
    Gone(&'a Deleted),
}

/// Orders two versions of an item: the newest change, then the content, so that the choice doesn't
/// depend on which side is which.
fn newer(a: &Item, b: &Item) -> bool {
    (a.modified, a.data.to_string()) > (b.modified, b.data.to_string())
}

/// Indexes a side's items and deletion records by identifier; an item wins over an old record.
fn known_of(side: &Side) -> BTreeMap<String, Known<'_>> {
    let mut map = BTreeMap::new();
    for d in &side.deletions {
        map.insert(d.id.clone(), Known::Gone(d));
    }
    for i in &side.items {
        map.insert(i.id.clone(), Known::Item(i));
    }
    map
}

/// Merges two copies of one kind of data.
///
/// # Arguments
///
/// * `kind` - the kind of data, named in what is set aside.
/// * `local`, `remote` - the two copies.
/// * `now` - the current time, in milliseconds since the Unix epoch.
///
/// # Returns
///
/// The merged content, the versions set aside and whether each side must change.
///
/// # Examples
///
/// ```
/// use tauri_plugin_template::sync::merge::{merge, Item, Side};
/// let item = |modified| Item { id: "a".into(), modified, data: serde_json::json!(modified) };
/// let local = Side { items: vec![item(1)], deletions: vec![] };
/// let remote = Side { items: vec![item(2)], deletions: vec![] };
/// let merged = merge("presets", &local, &remote, 10);
/// assert_eq!(merged.side.items[0].modified, 2); // the newest change wins
/// assert_eq!(merged.set_aside.len(), 1); // and the other version is kept aside
/// ```
pub fn merge(kind: &str, local: &Side, remote: &Side, now: i64) -> Merged {
    let clamp = |t: i64| t.min(now + CLOCK_SKEW_MS);
    let fix = |side: &Side| Side {
        items: side
            .items
            .iter()
            .map(|i| Item {
                modified: clamp(i.modified),
                ..i.clone()
            })
            .collect(),
        deletions: side
            .deletions
            .iter()
            .map(|d| Deleted {
                deleted: clamp(d.deleted),
                ..d.clone()
            })
            .collect(),
    };
    let (local_fixed, remote_fixed) = (fix(local), fix(remote));
    let (l, r) = (known_of(&local_fixed), known_of(&remote_fixed));
    // The order: the local items first, then what only the remote has.
    let mut order: Vec<&String> = local_fixed.items.iter().map(|i| &i.id).collect();
    order.extend(local_fixed.deletions.iter().map(|d| &d.id));
    order.extend(remote_fixed.items.iter().map(|i| &i.id));
    order.extend(remote_fixed.deletions.iter().map(|d| &d.id));
    let mut seen = std::collections::BTreeSet::new();

    let mut out = Side::default();
    let mut set_aside = Vec::new();
    let aside = |side: &str, reason: &str, item: &Item| SetAside {
        kind: kind.to_string(),
        side: side.to_string(),
        reason: reason.to_string(),
        when: now,
        item: item.clone(),
    };
    for id in order {
        if !seen.insert(id.clone()) {
            continue;
        }
        match (l.get(id), r.get(id)) {
            (Some(Known::Item(a)), Some(Known::Item(b))) => {
                if a.data == b.data {
                    out.items.push(Item {
                        modified: a.modified.max(b.modified),
                        ..(*a).clone()
                    });
                } else if newer(b, a) {
                    set_aside.push(aside(
                        "local",
                        "replaced by a newer change from the other side",
                        a,
                    ));
                    out.items.push((*b).clone());
                } else {
                    set_aside.push(aside("remote", "older than the change made here", b));
                    out.items.push((*a).clone());
                }
            }
            (Some(Known::Item(a)), Some(Known::Gone(d))) => {
                if a.modified > d.deleted {
                    out.items.push((*a).clone());
                } else {
                    set_aside.push(aside("local", "deleted on the other side", a));
                    out.deletions.push((*d).clone());
                }
            }
            (Some(Known::Gone(d)), Some(Known::Item(b))) => {
                if b.modified > d.deleted {
                    out.items.push((*b).clone());
                } else {
                    set_aside.push(aside("remote", "deleted on this side", b));
                    out.deletions.push((*d).clone());
                }
            }
            (Some(Known::Gone(a)), Some(Known::Gone(b))) => {
                out.deletions.push(if a.deleted >= b.deleted {
                    (*a).clone()
                } else {
                    (*b).clone()
                });
            }
            (Some(Known::Item(a)), None) | (None, Some(Known::Item(a))) => {
                out.items.push((*a).clone())
            }
            (Some(Known::Gone(d)), None) | (None, Some(Known::Gone(d))) => {
                out.deletions.push((*d).clone())
            }
            (None, None) => {}
        }
    }
    out.deletions
        .retain(|d| d.deleted >= now - KEEP_DELETIONS_MS);

    let same = |a: &Side, b: &Side| {
        let sorted = |s: &Side| {
            let mut items = s.items.clone();
            items.sort_by(|x, y| x.id.cmp(&y.id));
            let mut deletions = s.deletions.clone();
            deletions.sort_by(|x, y| x.id.cmp(&y.id));
            (items, deletions)
        };
        sorted(a) == sorted(b)
    };
    Merged {
        local_changed: !same(&out, local),
        remote_changed: !same(&out, remote),
        side: out,
        set_aside,
    }
}

#[cfg(test)]
mod tests {
    //! Tests of the merge, from two simulated computers.

    use super::*;
    use serde_json::json;

    fn item(id: &str, modified: i64, value: &str) -> Item {
        Item {
            id: id.into(),
            modified,
            data: json!(value),
        }
    }
    fn gone(id: &str, deleted: i64) -> Deleted {
        Deleted {
            id: id.into(),
            deleted,
        }
    }
    fn side(items: Vec<Item>, deletions: Vec<Deleted>) -> Side {
        Side { items, deletions }
    }

    #[test]
    fn additions_from_both_sides_are_combined() {
        let m = merge(
            "data",
            &side(vec![item("a", 1, "x")], vec![]),
            &side(vec![item("b", 2, "y")], vec![]),
            100,
        );
        let mut ids: Vec<_> = m.side.items.iter().map(|i| i.id.as_str()).collect();
        ids.sort();
        assert_eq!(ids, ["a", "b"]);
        assert!(m.local_changed && m.remote_changed && m.set_aside.is_empty());
    }

    #[test]
    fn the_newest_change_wins_and_the_other_version_is_kept() {
        let local = side(vec![item("a", 5, "mine")], vec![]);
        let remote = side(vec![item("a", 9, "theirs")], vec![]);
        let m = merge("presets", &local, &remote, 100);
        assert_eq!(m.side.items[0].data, json!("theirs"));
        assert_eq!(
            (
                m.set_aside[0].side.as_str(),
                m.set_aside[0].item.data.clone()
            ),
            ("local", json!("mine"))
        );
        assert!(m.local_changed && !m.remote_changed);
        // The other way round: the local change is newer.
        let m = merge("presets", &remote, &local, 100);
        assert_eq!(m.side.items[0].data, json!("theirs"));
        assert_eq!(m.set_aside[0].side, "remote");
    }

    #[test]
    fn a_deletion_against_a_later_change_keeps_the_item() {
        let m = merge(
            "data",
            &side(vec![item("a", 9, "edited")], vec![]),
            &side(vec![], vec![gone("a", 5)]),
            100,
        );
        assert_eq!(m.side.items.len(), 1);
        assert!(m.side.deletions.is_empty());
        assert!(m.remote_changed && !m.local_changed);
    }

    #[test]
    fn a_later_deletion_removes_the_item_and_sets_it_aside() {
        let m = merge(
            "data",
            &side(vec![item("a", 5, "old")], vec![]),
            &side(vec![], vec![gone("a", 9)]),
            100,
        );
        assert!(m.side.items.is_empty());
        assert_eq!(m.side.deletions, vec![gone("a", 9)]);
        assert_eq!(m.set_aside[0].reason, "deleted on the other side");
        assert!(m.local_changed);
    }

    #[test]
    fn a_tie_is_broken_the_same_way_on_both_computers() {
        let a = side(vec![item("a", 5, "one")], vec![]);
        let b = side(vec![item("a", 5, "two")], vec![]);
        assert_eq!(merge("x", &a, &b, 100).side, merge("x", &b, &a, 100).side);
    }

    #[test]
    fn merging_twice_changes_nothing_and_two_computers_converge() {
        let one = side(
            vec![item("a", 5, "1"), item("b", 3, "b1")],
            vec![gone("c", 4)],
        );
        let two = side(
            vec![item("a", 7, "2"), item("c", 6, "c2")],
            vec![gone("b", 8)],
        );
        let first = merge("x", &one, &two, 100);
        let again = merge("x", &first.side, &two, 100);
        assert_eq!(again.side, first.side);
        assert!(!again.local_changed);
        let from_two = merge("x", &two, &one, 100);
        let key = |s: &Side| {
            let mut v: Vec<_> = s.items.iter().map(|i| (i.id.clone(), i.modified)).collect();
            v.sort();
            let mut d: Vec<_> = s
                .deletions
                .iter()
                .map(|d| (d.id.clone(), d.deleted))
                .collect();
            d.sort();
            (v, d)
        };
        assert_eq!(key(&first.side), key(&from_two.side));
    }

    #[test]
    fn a_wrong_clock_is_brought_back_and_old_deletions_are_forgotten() {
        let now = 1_000_000_000_000;
        let future = side(vec![item("a", now + 10 * CLOCK_SKEW_MS, "x")], vec![]);
        let m = merge("x", &future, &Side::default(), now);
        assert_eq!(m.side.items[0].modified, now + CLOCK_SKEW_MS);
        let old = side(
            vec![],
            vec![gone("z", now - KEEP_DELETIONS_MS - 1), gone("y", now - 1)],
        );
        let m = merge("x", &old, &Side::default(), now);
        assert_eq!(m.side.deletions, vec![gone("y", now - 1)]);
    }
}
